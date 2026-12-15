package com.borderpass;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

/**
 * Simple health endpoint for Render's health check / keep-alive ping.
 * Separate path from "/", so it does not touch FrontendController's
 * existing forward:/photostudio.html behavior at all.
 */
@RestController
public class HealthController {

    @GetMapping("/healthz")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }
}
