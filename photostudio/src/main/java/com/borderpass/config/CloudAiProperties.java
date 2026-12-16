package com.borderpass.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Binds to the "cloud-ai.*" prefix in application.properties (or the matching
 * CLOUD_AI_* environment variables, e.g. CLOUD_AI_CLIPDROP_APIKEY). Keys are
 * only ever read here on the backend and are never sent to the frontend.
 *
 * All AI image processing is handled exclusively through the Clipdrop API.
 */
@Component
@ConfigurationProperties(prefix = "cloud-ai")
public class CloudAiProperties {

    private final Clipdrop clipdrop = new Clipdrop();

    public Clipdrop getClipdrop() { return clipdrop; }

    public static class Clipdrop {
        private String apiKey;
        private String baseUrl = "https://clipdrop-api.co";

        public String getApiKey() { return apiKey; }
        public void setApiKey(String apiKey) { this.apiKey = apiKey; }
        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }
    }
}
