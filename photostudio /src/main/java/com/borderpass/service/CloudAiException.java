package com.borderpass.service;

/**
 * Shared exception types for Cloud AI (Clipdrop) calls. Previously each of
 * ClipdropService declared its own identical
 * copies of these three classes; consolidated here since both services live
 * in the same package and the exceptions carry no service-specific state.
 */
public class CloudAiException {

    private CloudAiException() { }

    public static class CloudAiConfigException extends RuntimeException {
        public CloudAiConfigException(String message) { super(message); }
    }

    public static class CloudAiRateLimitException extends RuntimeException {
        public CloudAiRateLimitException(String message) { super(message); }
    }

    public static class CloudAiUpstreamException extends RuntimeException {
        public CloudAiUpstreamException(String message) { super(message); }
        public CloudAiUpstreamException(String message, Throwable cause) { super(message, cause); }
    }
}
