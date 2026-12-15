package com.borderpass.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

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
 * Falls back to "*" only if the env var isn't set, so nothing breaks
 * before you configure it on Render.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final String allowedOriginPatterns =
            System.getenv().getOrDefault("FRONTEND_ORIGIN_PATTERNS", "*");

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns(allowedOriginPatterns.split(","))
                .allowedMethods("GET", "POST", "OPTIONS")
                .allowedHeaders("*")
                .exposedHeaders("X-RateLimit-Limit", "X-RateLimit-Remaining")
                .allowCredentials(false)
                .maxAge(3600);
    }
}
