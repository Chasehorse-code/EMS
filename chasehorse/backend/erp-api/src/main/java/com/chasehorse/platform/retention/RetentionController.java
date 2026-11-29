package com.chasehorse.platform.retention;

import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/retention")
public class RetentionController {
    private final RetentionService retention;

    public RetentionController(RetentionService retention) {
        this.retention = retention;
    }

    @GetMapping
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN')")
    public List<RetentionService.Policy> list() {
        return retention.list();
    }

    @PutMapping("/{recordType}")
    @PreAuthorize("@roleAuthorization.hasAny(authentication, 'ADMIN')")
    public RetentionService.Policy update(@PathVariable String recordType, @RequestBody RetentionService.Update body,
                                         @AuthenticationPrincipal Jwt jwt) {
        return retention.update(UUID.fromString(jwt.getSubject()), recordType, body);
    }
}
