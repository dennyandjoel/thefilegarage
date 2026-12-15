package com.borderpass;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Serves the static frontend (src/main/resources/static) and exposes the
 * /api/* endpoints used for cloud AI processing. Local AI (BiRefNet-lite,
 * MediaPipe Face Detection/Mesh) stays entirely client-side and never
 * touches these endpoints.
 */
@SpringBootApplication
public class BorderpassPrepApplication {
    public static void main(String[] args) {
        SpringApplication.run(BorderpassPrepApplication.class, args);
    }
}
