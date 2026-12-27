package com.borderpass.service;

import com.borderpass.config.CloudAiProperties;
import com.borderpass.service.CloudAiException.CloudAiConfigException;
import com.borderpass.service.CloudAiException.CloudAiRateLimitException;
import com.borderpass.service.CloudAiException.CloudAiUpstreamException;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import reactor.core.publisher.Mono;
import reactor.netty.http.client.HttpClient;
import java.time.Duration;
import java.util.concurrent.TimeoutException;

/**
 * Thin proxy around Clipdrop's /remove-background/v1 endpoint. The frontend never sees
 * this API key: it only ever talks to our own /api/remove-background.
 */
@Service
public class ClipdropService {

    private static final Logger log = LoggerFactory.getLogger(ClipdropService.class);

    private final WebClient webClient;
    private final CloudAiProperties properties;

    // Default WebClient in-memory buffer is 256KB, which is too small for a returned
    // PNG cutout (transparent background PNGs routinely exceed that). Raise it to a
    // bounded production value sized for images rather than rejecting valid responses.
    private static final int MAX_IN_MEMORY_SIZE = 25 * 1024 * 1024; // 25MB

    // Clipdrop can occasionally hang; without a timeout a stuck upstream call
    // would hold the request (and a rate-limit slot) open indefinitely.
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);
    private static final Duration RESPONSE_TIMEOUT = Duration.ofSeconds(90);

    public ClipdropService(CloudAiProperties properties) {
        this.properties = properties;
        HttpClient httpClient = HttpClient.create()
                .option(io.netty.channel.ChannelOption.CONNECT_TIMEOUT_MILLIS, (int) CONNECT_TIMEOUT.toMillis())
                .responseTimeout(RESPONSE_TIMEOUT);
        this.webClient = WebClient.builder()
                .baseUrl(properties.getClipdrop().getBaseUrl())
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .codecs(configurer -> configurer.defaultCodecs().maxInMemorySize(MAX_IN_MEMORY_SIZE))
                .build();
    }

    /**
     * @param imageBytes    raw image bytes (jpeg/png) as uploaded by the client
     * @param filename      original filename, forwarded for content-type sniffing on Clipdrop's side
     * @return the resulting PNG (with alpha) bytes on success
     */
    public byte[] removeBackground(byte[] imageBytes, String filename) {
        String apiKey = properties.getClipdrop().getApiKey();
        
        if (apiKey == null || apiKey.isBlank()) {
            throw new CloudAiConfigException("Clipdrop API key is not configured (cloud-ai.clipdrop.api-key / CLOUD_AI_CLIPDROP_APIKEY).");
        }

        MultipartBodyBuilder bodyBuilder = new MultipartBodyBuilder();
        bodyBuilder.part("image_file", new ByteArrayResource(imageBytes) {
            @Override
            public String getFilename() { return filename != null ? filename : "upload.jpg"; }
        }).contentType(isPng(imageBytes, filename) ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG);

        log.debug("Clipdrop: sending request, imageBytes={}", imageBytes.length);
        try {
            // exchangeToMono gives us the raw response so we decide success/failure
            // ourselves based on the actual status code — retrieve()'s default error
            // handling was occasionally surfacing genuine 200 OK responses as failures
            // further up the call chain, which is what caused the "Clipdrop request
            // failed: 200 OK" bug. This path guarantees a real 2xx response with a
            // non-empty body is returned as-is, and only maps true error statuses.
            byte[] result = webClient.post()
                    .uri("/remove-background/v1")
                    .header("x-api-key", apiKey)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(BodyInserters.fromMultipartData(bodyBuilder.build()))
                    .exchangeToMono(response -> {
                        log.debug("Clipdrop: response status={}, contentType={}",
                                response.statusCode(), response.headers().contentType().orElse(null));
                        if (response.statusCode().is2xxSuccessful()) {
                            return response.bodyToMono(byte[].class);
                        }
                        if (response.statusCode().value() == 429) {
                            return response.releaseBody().then(Mono.error(
                                    new CloudAiRateLimitException("Clipdrop rate limit reached.")));
                        }
                        int status = response.statusCode().value();
                        return response.bodyToMono(String.class)
                                .defaultIfEmpty("")
                                .onErrorReturn("")
                                .flatMap(body -> {
                                    String detail = body.replace(apiKey, "***").replaceAll("\\s+", " ");
                                    log.warn("Clipdrop returned HTTP {} - {}", status,
                                            detail.substring(0, Math.min(300, detail.length())));
                                    return Mono.error(toException(status));
                                });
                    })
                    .timeout(RESPONSE_TIMEOUT)
                    .block();
            log.debug("Clipdrop: success, responseBytes={}", result != null ? result.length : 0);
            return result;
        } catch (CloudAiRateLimitException | CloudAiUpstreamException | IllegalArgumentException e) {
            log.warn("Clipdrop: request failed at exchange stage: {}", e.getClass().getSimpleName());
            throw e;
        } catch (Exception e) {
            Throwable root = reactor.core.Exceptions.unwrap(e);
            if (root instanceof TimeoutException || root instanceof io.netty.handler.timeout.ReadTimeoutException) {
                log.warn("Clipdrop: request timed out after {}s", RESPONSE_TIMEOUT.toSeconds());
                throw new CloudAiUpstreamException("Clipdrop did not respond in time. Please try again.", e);
            }
            log.warn("Clipdrop: request failed with exception type={}", root.getClass().getSimpleName());
            throw new CloudAiUpstreamException("Clipdrop request failed: " + root.getClass().getSimpleName(), e);
        }
    }

    private static boolean isPng(byte[] bytes, String filename) {
        if (bytes.length > 3 && bytes[0] == (byte) 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G') {
            return true;
        }
        return filename != null && filename.toLowerCase(java.util.Locale.ROOT).endsWith(".png");
    }

    private static RuntimeException toException(int status) {
        return switch (status) {
            case 401, 403 -> new CloudAiUpstreamException("Clipdrop API key was rejected or expired.");
            case 402 -> new CloudAiUpstreamException("Clipdrop API credits exhausted.");
            case 400, 422 -> new IllegalArgumentException("Clipdrop rejected the uploaded image format or dimensions.");
            default -> new CloudAiUpstreamException(status >= 500
                    ? "Clipdrop service is temporarily unavailable."
                    : "Clipdrop request failed (HTTP " + status + ").");
        };
    }
}
