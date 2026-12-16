package com.borderpass.config;

import com.borderpass.RateLimiter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;

/**
 * Runs before ImageProcessingController's /api/remove-background and serves
 * GET /api/rate-limit directly without incrementing counters.
 *
 * Enforces two-layered daily rate limiting via RateLimiter:
 * - Layer 1: per-caller quota keyed by (IP + clientToken), where clientToken prefers
 *   a server-issued, HMAC-SHA256-signed HttpOnly cookie and falls back to X-Client-Fp.
 * - Layer 2: per-IP hard ceiling keyed by IP alone.
 *
 * IP comes from X-Forwarded-For first (Render sits behind a proxy, so
 * request.getRemoteAddr() alone would return the proxy's IP, not the client's).
 * Falls back to getRemoteAddr() when the header is absent (e.g. local dev).
 */
@Component
@Order(1)
public class RateLimitFilter extends HttpFilter {

    private static final String COOKIE_NAME = "bp_client_id";
    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final Duration COOKIE_MAX_AGE = Duration.ofDays(365);

    private final RateLimiter rateLimiter = new RateLimiter();
    private final SecureRandom secureRandom = new SecureRandom();
    private final byte[] signingSecret = initSigningSecret();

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
            String clientToken = resolveClientToken(cookieToken, request);
            RateLimiter.Result status = rateLimiter.status(ip, clientToken);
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
        String clientToken = resolveClientToken(cookieToken, request);
        RateLimiter.Result result = rateLimiter.checkAndConsume(ip, clientToken);
        setRateLimitHeaders(response, result);

        if (!result.allowed()) {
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

    private String resolveClientToken(String cookieToken, HttpServletRequest request) {
        if (cookieToken != null && !cookieToken.isBlank()) {
            return cookieToken;
        }
        String fingerprint = request.getHeader("X-Client-Fp");
        if (fingerprint != null && !fingerprint.isBlank()) {
            return fingerprint.trim();
        }
        return "unknown";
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
            return envSecret.getBytes(StandardCharsets.UTF_8);
        }
        byte[] key = new byte[32];
        secureRandom.nextBytes(key);
        return key;
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
