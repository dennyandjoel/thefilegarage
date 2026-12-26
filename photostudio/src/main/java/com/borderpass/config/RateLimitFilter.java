package com.borderpass.config;

import com.borderpass.RateLimiter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.NoSuchAlgorithmException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.regex.Pattern;

/**
 * Runs before ImageProcessingController's /api/remove-background and serves
 * GET /api/rate-limit directly without incrementing counters.
 *
 * Enforces a daily quota via RateLimiter, tracked separately by client IP,
 * signed HttpOnly cookie and X-Client-Fp header.
 *
 * Render puts Cloudflare and its own proxies in front of the app. They APPEND to
 * X-Forwarded-For: "<anything the client sent>, <client>, <cloudflare>, <render>".
 * So neither end of that list is reliable there. Cloudflare overwrites
 * CF-Connecting-IP, so it is used when running on Render (RENDER env var).
 * Elsewhere: the entry TRUSTED_PROXY_HOPS from the right, else the socket address.
 */
@Component
@Order(1)
public class RateLimitFilter extends HttpFilter {

    private static final String COOKIE_NAME = "bp_client_id";
    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final Duration COOKIE_MAX_AGE = Duration.ofDays(365);

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);
    private static final Pattern IP_PATTERN = Pattern.compile("(\\d{1,3}(\\.\\d{1,3}){3})|([0-9a-fA-F]*:[0-9a-fA-F:.]+)");

    private final boolean onRender = "true".equalsIgnoreCase(System.getenv("RENDER"));
    private final int trustedHops;
    private final RateLimiter rateLimiter = new RateLimiter();
    private final SecureRandom secureRandom = new SecureRandom();
    private final byte[] signingSecret = initSigningSecret();

    public RateLimitFilter(@Value("${rate-limit.trusted-proxy-hops:1}") int trustedHops) {
        this.trustedHops = trustedHops;
    }

    @Override
    protected void doFilter(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {

        String path = request.getRequestURI();
        String method = request.getMethod();
        boolean isRateLimitStatus = "/api/rate-limit".equals(path) && "GET".equalsIgnoreCase(method);
        boolean isRemoveBg = "/api/remove-background".equals(path) && !"OPTIONS".equalsIgnoreCase(method);

        String cookieToken = extractValidCookieToken(request);
        if (cookieToken == null && (isRemoveBg || isRateLimitStatus || "/".equals(path) || "/photostudio.html".equals(path))) {
            issueClientCookie(request, response);
        }

        if (isRateLimitStatus) {
            String ip = extractClientIp(request);
            RateLimiter.Result status = rateLimiter.status(ip, cookieToken, request.getHeader("X-Client-Fp"));
            addCorsHeaders(request, response);
            setRateLimitHeaders(response, status);
            response.setStatus(200);
            response.setContentType("application/json");
            response.setHeader("Cache-Control", "no-store");
            response.getWriter().write("{\"limit\":" + status.limit() + ",\"remaining\":" + status.remaining() + "}");
            return;
        }

        if (!isRemoveBg) {
            chain.doFilter(request, response);
            return;
        }

        String ip = extractClientIp(request);
        RateLimiter.Result result = rateLimiter.checkAndConsume(ip, cookieToken, request.getHeader("X-Client-Fp"));
        setRateLimitHeaders(response, result);

        if (!result.allowed()) {
            addCorsHeaders(request, response);
            response.setStatus(429);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\":\"limit exceeded, try again tomorrow\"}");
            return;
        }

        chain.doFilter(request, response);
    }

    private void setRateLimitHeaders(HttpServletResponse response, RateLimiter.Result result) {
        response.setHeader("X-RateLimit-Limit", String.valueOf(result.limit()));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(result.remaining()));
    }

    // responses written here never reach Spring MVC, so cross-origin callers need the headers added
    private void addCorsHeaders(HttpServletRequest request, HttpServletResponse response) {
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        String allowed = origin == null ? null : WebConfig.corsRules().checkOrigin(origin);
        if (allowed != null) {
            response.setHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, allowed);
            response.setHeader(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "X-RateLimit-Limit, X-RateLimit-Remaining");
            response.addHeader(HttpHeaders.VARY, HttpHeaders.ORIGIN);
        }
    }

    private String extractValidCookieToken(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (!COOKIE_NAME.equals(cookie.getName())) {
                continue;
            }
            String value = cookie.getValue();
            if (value == null || value.isBlank()) {
                return null;
            }
            int dot = value.indexOf('.');
            if (dot <= 0 || dot >= value.length() - 1 || value.indexOf('.', dot + 1) != -1) {
                return null;
            }
            String tokenId = value.substring(0, dot);
            String providedSig = value.substring(dot + 1);
            String expectedSig = sign(tokenId);
            if (MessageDigest.isEqual(
                    expectedSig.getBytes(StandardCharsets.UTF_8),
                    providedSig.getBytes(StandardCharsets.UTF_8))) {
                return tokenId;
            }
            return null;
        }
        return null;
    }

    private void issueClientCookie(HttpServletRequest request, HttpServletResponse response) {
        byte[] randomBytes = new byte[16];
        secureRandom.nextBytes(randomBytes);
        String tokenId = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        String signedValue = tokenId + "." + sign(tokenId);

        ResponseCookie cookie = ResponseCookie.from(COOKIE_NAME, signedValue)
                .httpOnly(true)
                .secure(isSecureRequest(request))
                .path("/")
                .sameSite("Lax")
                .maxAge(COOKIE_MAX_AGE)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private boolean isSecureRequest(HttpServletRequest request) {
        String forwardedProto = request.getHeader("X-Forwarded-Proto");
        if (forwardedProto != null && !forwardedProto.isBlank()) {
            return "https".equalsIgnoreCase(forwardedProto.split(",")[0].trim());
        }
        return request.isSecure();
    }

    private String sign(String tokenId) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(signingSecret, HMAC_ALGORITHM));
            byte[] sigBytes = mac.doFinal(tokenId.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(sigBytes);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 is unavailable on this JVM.", e);
        }
    }

    private byte[] initSigningSecret() {
        String envSecret = System.getenv("RATE_LIMIT_COOKIE_SECRET");
        if (envSecret != null && !envSecret.isBlank()) {
            try {
                return MessageDigest.getInstance("SHA-256")
                        .digest(envSecret.trim().getBytes(StandardCharsets.UTF_8));
            } catch (NoSuchAlgorithmException e) {
                throw new IllegalStateException("SHA-256 is unavailable on this JVM.", e);
            }
        }
        log.warn("RATE_LIMIT_COOKIE_SECRET is not set: using a random key, so cookies reset on every restart.");
        byte[] key = new byte[32];
        secureRandom.nextBytes(key);
        return key;
    }

    private String extractClientIp(HttpServletRequest request) {
        if (onRender) {
            String edgeIp = validIp(request.getHeader("CF-Connecting-IP"));
            if (edgeIp != null) {
                return edgeIp;
            }
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (trustedHops > 0 && forwarded != null && !forwarded.isBlank()) {
            String[] parts = forwarded.split(",");
            String hop = validIp(parts[Math.max(0, parts.length - trustedHops)]);
            if (hop != null) {
                return hop;
            }
        }
        return request.getRemoteAddr();
    }

    private static String validIp(String value) {
        if (value == null) {
            return null;
        }
        String ip = value.trim();
        return ip.length() <= 45 && IP_PATTERN.matcher(ip).matches() ? ip : null;
    }
}
