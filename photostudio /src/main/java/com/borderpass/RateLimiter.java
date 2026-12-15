package com.borderpass;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Two-layered in-memory daily rate limiter (no DB, no accounts):
 * - Layer 1 (per-caller): SHA-256(ip + "|" + clientToken), max 4 requests per UTC day.
 * - Layer 2 (per-IP hard ceiling): SHA-256(ip), max 10 requests per UTC day regardless
 *   of cookies, X-Client-Fp spoofing, or Incognito mode.
 *
 * Both counters automatically reset when the UTC epoch day changes.
 */
public class RateLimiter {

    private static final int DAILY_LIMIT = 4;
    private static final int IP_DAILY_LIMIT = 10;

    public record Result(boolean allowed, int remaining, int limit) {}

    // value[0] = count so far today, value[1] = UTC epoch day number of that count
    private final ConcurrentHashMap<String, int[]> callerCounters = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, int[]> ipCounters = new ConcurrentHashMap<>();

    /**
     * Non-incrementing quota check for a caller + IP pair.
     */
    public Result status(String ip, String clientToken) {
        String safeIp = (ip == null || ip.isBlank()) ? "unknown" : ip.trim();
        String safeToken = (clientToken == null || clientToken.isBlank()) ? "unknown" : clientToken.trim();

        String callerKey = hash(safeIp + "|" + safeToken);
        String ipKey = hash(safeIp);
        int today = (int) LocalDate.now(ZoneOffset.UTC).toEpochDay();

        synchronized (this) {
            int[] callerEntry = callerCounters.get(callerKey);
            int callerCount = (callerEntry != null && callerEntry[1] == today) ? callerEntry[0] : 0;

            int[] ipEntry = ipCounters.get(ipKey);
            int ipCount = (ipEntry != null && ipEntry[1] == today) ? ipEntry[0] : 0;

            int remaining = Math.max(0, Math.min(DAILY_LIMIT - callerCount, IP_DAILY_LIMIT - ipCount));
            return new Result(remaining > 0, remaining, DAILY_LIMIT);
        }
    }

    /**
     * Checks both Layer 1 (per-caller) and Layer 2 (per-IP) daily limits atomically,
     * consuming one slot if allowed, and returns { allowed, remaining, limit }.
     * Rejected requests do not increment either counter.
     */
    public Result checkAndConsume(String ip, String clientToken) {
        String safeIp = (ip == null || ip.isBlank()) ? "unknown" : ip.trim();
        String safeToken = (clientToken == null || clientToken.isBlank()) ? "unknown" : clientToken.trim();

        String callerKey = hash(safeIp + "|" + safeToken);
        String ipKey = hash(safeIp);
        int today = (int) LocalDate.now(ZoneOffset.UTC).toEpochDay();

        synchronized (this) {
            int[] callerEntry = callerCounters.get(callerKey);
            int callerCount = (callerEntry != null && callerEntry[1] == today) ? callerEntry[0] : 0;

            int[] ipEntry = ipCounters.get(ipKey);
            int ipCount = (ipEntry != null && ipEntry[1] == today) ? ipEntry[0] : 0;

            if (callerCount >= DAILY_LIMIT || ipCount >= IP_DAILY_LIMIT) {
                return new Result(false, 0, DAILY_LIMIT);
            }

            int nextCallerCount = callerCount + 1;
            int nextIpCount = ipCount + 1;
            callerCounters.put(callerKey, new int[] { nextCallerCount, today });
            ipCounters.put(ipKey, new int[] { nextIpCount, today });

            int remaining = Math.max(0, Math.min(DAILY_LIMIT - nextCallerCount, IP_DAILY_LIMIT - nextIpCount));
            return new Result(true, remaining, DAILY_LIMIT);
        }
    }

    /**
     * @return true if the request is allowed (and is now counted against both layers),
     *         false if either daily limit has already been reached.
     */
    public boolean allow(String ip, String clientToken) {
        return checkAndConsume(ip, clientToken).allowed();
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
