package com.borderpass.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Arrays;

/**
 * CORS setup for split-host deployment: frontend on Vercel, backend on Render.
 * Only /api/** is opened up — static resources and / stay same-origin only,
 * so nothing about local same-origin usage changes.
 *
 * Uses allowedOriginPatterns (not allowedOrigins) so a single pattern can
 * cover every Vercel preview URL, which changes on each deploy
 * (e.g. yourapp-git-branch-xyz.vercel.app), plus the fixed production domain.
 *
 * Configure via env var FRONTEND_ORIGIN_PATTERNS, comma-separated, e.g.:
 *   https://yourapp.vercel.app,https://*.vercel.app
 * If unset, only localhost and the Render site are allowed (never "*"),
 * so a Vercel frontend requires this variable.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private static final Logger log = LoggerFactory.getLogger(WebConfig.class);
    private static final String DEFAULT_PATTERNS =
            "http://localhost:[*],http://127.0.0.1:[*],https://thefilegarage.onrender.com";

    public WebConfig() {
        String configured = System.getenv("FRONTEND_ORIGIN_PATTERNS");
        if (configured == null || configured.isBlank()) {
            log.warn("FRONTEND_ORIGIN_PATTERNS is not set: allowing only {}", DEFAULT_PATTERNS);
        }
    }

    private static String[] originPatterns() {
        String configured = System.getenv("FRONTEND_ORIGIN_PATTERNS");
        String raw = configured == null || configured.isBlank() ? DEFAULT_PATTERNS : configured;
        return Arrays.stream(raw.split(",")).map(String::trim).filter(p -> !p.isEmpty()).toArray(String[]::new);
    }

    static CorsConfiguration corsRules() {
        CorsConfiguration rules = new CorsConfiguration();
        rules.setAllowedOriginPatterns(Arrays.asList(originPatterns()));
        return rules;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns(originPatterns())
                .allowedMethods("GET", "POST", "OPTIONS")
                .allowedHeaders("*")
                .exposedHeaders("X-RateLimit-Limit", "X-RateLimit-Remaining")
                .allowCredentials(false)
                .maxAge(3600);
    }
}
