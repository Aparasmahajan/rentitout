package io.radius.booking.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Turns a stored object key into something a client can show. listing-service
 * hands out the upload URLs; this service only ever keeps the key, so moving
 * the bucket behind a CDN is configuration and not a migration.
 */
@Component
public class PhotoUrls {

    private final String base;

    public PhotoUrls(@Value("${radius.s3.public-endpoint}") String publicEndpoint,
                     @Value("${radius.s3.bucket}") String bucket) {
        this.base = publicEndpoint.replaceAll("/+$", "") + "/" + bucket + "/";
    }

    public String of(String objectKey) {
        return base + objectKey;
    }
}
