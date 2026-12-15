package com.borderpass;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Serves the existing frontend entry page without requiring it to be named
 * index.html in Spring Boot's static resource directory.
 */
@Controller
public class FrontendController {

    @GetMapping("/")
    public String serveFrontend() {
        return "forward:/photostudio.html";
    }
}
