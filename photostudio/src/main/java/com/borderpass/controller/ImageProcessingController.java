package com.borderpass.controller;

import com.borderpass.service.ClipdropService;
import com.borderpass.service.CloudAiException.CloudAiConfigException;
import com.borderpass.service.CloudAiException.CloudAiRateLimitException;
import com.borderpass.service.CloudAiException.CloudAiUpstreamException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

/**
 * All cloud-AI traffic goes through here — the frontend never calls Clipdrop
 * directly, and no API key is ever sent to the browser. Local AI (BiRefNet-lite,
 * MediaPipe) stays entirely client-side and does not use this controller at all.
 *
 * Background removal (preset application and custom sizing) reaches Clipdrop via
 * /api/remove-background, which is the only cloud-AI endpoint.
 */
@RestController
@RequestMapping("/api")
public class ImageProcessingController {

    private final ClipdropService clipdropService;

    public ImageProcessingController(ClipdropService clipdropService) {
        this.clipdropService = clipdropService;
    }

    /**
     * Cloud background removal backed by Clipdrop. Returns the cutout PNG bytes
     * with a transparent background; the frontend composites its own background
     * color on top using a canvas — exactly the same compositing used for the
     * local BiRefNet fallback path.
     *
     * Used by: preset selection and custom sizing (both share this single endpoint
     * via the shared applyClipdropOrLocalBgRemoval() helper on the frontend).
     */
    @PostMapping(value = "/remove-background", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> removeBackground(@RequestParam("image") MultipartFile image) {
        if (image == null || image.isEmpty()) {
            return badRequest("No image file was provided.");
        }
        try {
            byte[] result = clipdropService.removeBackground(image.getBytes(), image.getOriginalFilename());
            if (result == null || result.length == 0) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("error", "Received empty response from Clipdrop."));
            }
            return ResponseEntity.ok()
                    .contentType(MediaType.IMAGE_PNG)
                    .body(result);
        } catch (CloudAiConfigException e) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("error", e.getMessage()));
        } catch (CloudAiRateLimitException e) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", e.getMessage()));
        } catch (CloudAiUpstreamException e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("error", e.getMessage()));
        } catch (IOException e) {
            return badRequest("Could not read the uploaded image: " + e.getMessage());
        }
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, String>> handleMaxUploadSizeExceeded(MaxUploadSizeExceededException e) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(Map.of("error", "Uploaded image exceeds the 20MB size limit."));
    }

    private ResponseEntity<?> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", message));
    }
}
