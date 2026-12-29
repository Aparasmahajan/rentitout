package io.radius.booking.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.UUID;

/**
 * The sender's say in whether a parcel arrived. The code goes to them alone, so
 * the traveller entering it proves the sender agreed to hand it over.
 *
 * Kept in Postgres and not in Redis like the sign-in OTP: that one is worthless
 * after five minutes, while a sender may take a day to hear from the receiver,
 * and losing this one would leave a traveller unpaid.
 */
@Entity
@Table(name = "parcel_delivery")
public class ParcelDelivery {

    /** Tries per code. After that only the sender can issue another, so guessing needs their help. */
    public static final int MAX_ATTEMPTS = 5;

    private static final SecureRandom RANDOM = new SecureRandom();

    @Id
    @Column(name = "request_id")
    private UUID requestId;

    @Column(nullable = false)
    private String code;

    @Column(name = "claimed_at", nullable = false)
    private Instant claimedAt = Instant.now();

    @Column(nullable = false)
    private int attempts;

    protected ParcelDelivery() {}

    public ParcelDelivery(UUID requestId) {
        this.requestId = requestId;
        this.code = newCode();
    }

    public void reissue() {
        this.code = newCode();
        this.attempts = 0;
    }

    public boolean matches(String entered) { return code.equals(entered.trim()); }

    public boolean isLocked() { return attempts >= MAX_ATTEMPTS; }

    private static String newCode() { return "%06d".formatted(RANDOM.nextInt(1_000_000)); }

    public UUID getRequestId() { return requestId; }
    public String getCode() { return code; }
    public Instant getClaimedAt() { return claimedAt; }
}
