package com.chasehorse.market;

import java.util.concurrent.TimeUnit;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public, read-only market data for the website (no login). Served from the in-memory snapshot. */
@RestController
@RequestMapping("/api/v1/public/market")
public class PublicMarketController {
    private final FuelPriceService fuel;

    public PublicMarketController(FuelPriceService fuel) {
        this.fuel = fuel;
    }

    @GetMapping("/fuel")
    public ResponseEntity<FuelPriceService.FuelSnapshot> fuel() {
        return ResponseEntity.ok()
            .cacheControl(CacheControl.maxAge(30, TimeUnit.SECONDS).cachePublic())
            .body(fuel.snapshot());
    }
}
