package com.borderpass;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory daily rate limiter (no DB, no accounts): 4 requests per UTC day.
 * Up to three independent counters are kept, each keyed by a SHA-256 hash:
 * - "ip:" + ip            always (same quota in Incognito and other browsers on one network)
 * - "c:"  + cookie token  when a valid signed cookie is present (follows a browser across networks)
 * - "fp:" + fingerprint   when known (follows a device across networks and cleared cookies)
 * The highest of the active counts is the used quota. Counters reset when the UTC day changes.
 */
public class RateLimiter {

    private static final int DAILY_LIMIT = 4;

    public record Result(boolean allowed, int remaining, int limit) {}

    // value = count for currentDay
    private final ConcurrentHashMap<String, Integer> counters = new ConcurrentHashMap<>();
    private long currentDay;

    /** Non-incrementing quota check. cookieToken and fingerprint may be null. */
    public synchronized Result status(String ip, String cookieToken, String fingerprint) {
        int remaining = Math.max(0, DAILY_LIMIT - used(keys(ip, cookieToken, fingerprint)));
        return new Result(remaining > 0, remaining, DAILY_LIMIT);
    }

    /** Atomically consumes one slot from every active counter. Rejected requests are not counted. */
    public synchronized Result checkAndConsume(String ip, String cookieToken, String fingerprint) {
        List<String> keys = keys(ip, cookieToken, fingerprint);
        int used = used(keys);
        if (used >= DAILY_LIMIT) {
            return new Result(false, 0, DAILY_LIMIT);
        }
        for (String key : keys) {
            counters.merge(key, 1, Integer::sum);
        }
        return new Result(true, DAILY_LIMIT - used - 1, DAILY_LIMIT);
    }

    private List<String> keys(String ip, String cookieToken, String fingerprint) {
        List<String> keys = new ArrayList<>(3);
        keys.add(hash("ip:" + (ip == null || ip.isBlank() ? "unknown" : ip.trim())));
        if (cookieToken != null && !cookieToken.isBlank()) {
            keys.add(hash("c:" + cookieToken.trim()));
        }
        // never pool everyone whose fingerprint script was blocked
        if (fingerprint != null && !fingerprint.isBlank() && !"unknown".equalsIgnoreCase(fingerprint.trim())) {
            keys.add(hash("fp:" + fingerprint.trim()));
        }
        return keys;
    }

    private int used(List<String> keys) {
        long today = LocalDate.now(ZoneOffset.UTC).toEpochDay();
        if (today != currentDay) {
            counters.clear();
            currentDay = today;
        }
        int used = 0;
        for (String key : keys) {
            used = Math.max(used, counters.getOrDefault(key, 0));
        }
        return used;
    }

    private String hash(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] bytes = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : bytes) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            // SHA-256 is always available on the JVM; this is unreachable in practice.
            return input;
        }
    }
}
