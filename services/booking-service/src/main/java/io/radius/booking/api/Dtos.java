package io.radius.booking.api;

import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class Dtos {

    public record CreateRequest(
            @NotNull UUID listingId,
            @NotNull @Future LocalDate startDate,
            @Min(1) @Max(365) int units,
            @Size(max = 500) String message) {}

    /**
     * Computed on the server, always. The client renders these lines and never
     * does the arithmetic — that is how the Phase 05 fee switch changes nothing
     * on the client but the words under the total.
     */
    public record Breakdown(long rateMinor, String unit, int units, long amountMinor,
                            long depositMinor, long feeMinor, String feeLabel, long totalMinor,
                            String currency, String settlementNote) {}

    public record RequestResponse(UUID id, UUID listingId, String listingTitle, UUID requesterId,
                                  UUID ownerId, LocalDate startDate, LocalDate endDate, int units,
                                  String unit, String message, String status, Breakdown breakdown,
                                  Instant createdAt, Instant expiresAt, long unreadCount,
                                  boolean iAmOwner, List<TransitionDto> history,
                                  /** Only when the request is to carry something on a trip. */
                                  ParcelDto parcel) {}

    // ---- parcels -----------------------------------------------------------

    public record ParcelQuoteRequest(@NotNull UUID listingId, @Min(1) @Max(50_000) int weightGrams) {}

    /**
     * No date and no unit count: the trip has the date and the weight decides
     * the count. The photo and the declaration are checked in the domain rather
     * than annotated here, so each is refused with its own code.
     */
    public record CreateParcelRequest(
            @NotNull UUID listingId,
            @NotBlank @Pattern(regexp = "PARCEL|EXCESS_LUGGAGE") String purpose,
            @NotBlank @Size(max = 300) String contents,
            @Min(1) @Max(50_000) int weightGrams,
            @NotNull @PositiveOrZero Long declaredValueMinor,
            @Size(max = 200) String wrappedPhotoKey,
            boolean nothingProhibited,
            @Size(max = 12) String flightNo,
            @Size(max = 60) String receiverName,
            @Pattern(regexp = "\\+?[0-9]{8,15}") String receiverPhone,
            @Size(max = 500) String message) {}

    /** The receiver is null to the traveller except while they are carrying the parcel, or about to. */
    public record ParcelDto(String purpose, String contents, int weightGrams, long declaredValueMinor,
                            String wrappedPhotoUrl, String fromLabel, String toLabel, String mode,
                            String flightNo, String receiverName, String receiverPhone,
                            Instant declaredAt,
                            /** When the traveller said it was delivered. Null until then. */
                            Instant deliveryClaimedAt,
                            /** Only ever sent to the sender. The traveller has to be given it. */
                            String deliveryCode,
                            boolean deliveryCodeLocked) {}

    /** The code is only for a parcel; completing anything else sends no body. */
    public record CompleteRequest(@Size(max = 10) String code) {}

    public record TransitionDto(String from, String to, UUID actorId, String reason, Instant at) {}

    public record QuoteRequest(@NotNull UUID listingId, @NotNull LocalDate startDate,
                               @Min(1) @Max(365) int units) {}

    public record DeclineRequest(@Size(max = 200) String reason) {}

    public record MessageDto(UUID id, UUID requestId, UUID senderId, String body, Instant sentAt,
                             Instant readAt) {}

    public record PostMessageRequest(@NotBlank @Size(max = 2000) String body) {}

    private Dtos() {}
}
