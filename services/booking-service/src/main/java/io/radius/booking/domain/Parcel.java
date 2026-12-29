package io.radius.booking.domain;

import io.radius.common.support.FlightNumber;
import io.radius.common.web.ApiException;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * What one member hands another to carry. A traveller is answerable for
 * whatever is in their bag, so nothing reaches them undeclared: the contents,
 * the weight and a picture of the wrapped parcel are all here before they are
 * asked, and none of it can change afterwards. There are no setters.
 */
@Entity
@Table(name = "parcel")
public class Parcel {

    public enum Purpose { PARCEL, EXCESS_LUGGAGE }

    /** The trip's rate is per half kilo, and a started half is charged as a whole one. */
    private static final int HALF_KG = 500;

    /** The shape PhotoService presigns: listings/{uploader}/{uuid}.{ext}. */
    private static final Pattern PHOTO_FILE =
            Pattern.compile("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.(jpg|png|webp)");

    /** The journey a parcel joins, as listing-service described it when it was sent. */
    public record Journey(String fromLabel, String toLabel, String mode, String flightNo) {}

    /** What the sender filled in, untrusted until {@link #declare} has been through it. */
    public record Declaration(Purpose purpose, String contents, int weightGrams, long declaredValueMinor,
                              String wrappedPhotoKey, boolean nothingProhibited, String flightNo,
                              String receiverName, String receiverPhone) {}

    @Id
    @Column(name = "request_id")
    private UUID requestId;

    @Column(nullable = false)
    private String purpose;

    @Column(nullable = false)
    private String contents;

    @Column(name = "weight_grams", nullable = false)
    private int weightGrams;

    @Column(name = "declared_value_minor", nullable = false)
    private long declaredValueMinor;

    @Column(name = "wrapped_photo_key", nullable = false)
    private String wrappedPhotoKey;

    @Column(name = "from_label", nullable = false)
    private String fromLabel;

    @Column(name = "to_label", nullable = false)
    private String toLabel;

    @Column(nullable = false)
    private String mode;

    @Column(name = "flight_no")
    private String flightNo;

    @Column(name = "receiver_name")
    private String receiverName;

    @Column(name = "receiver_phone")
    private String receiverPhone;

    @Column(name = "declared_at", nullable = false)
    private Instant declaredAt = Instant.now();

    protected Parcel() {}

    /** The only way to make one, so every rule about a parcel is on this page. */
    public static Parcel declare(UUID requestId, UUID senderId, Journey journey, Declaration d) {
        if (isBlank(d.wrappedPhotoKey())) {
            throw ApiException.badRequest("wrapped_photo_required",
                    "Wrap it and add a photo first. Nobody can be asked to carry it until they can see it");
        }
        requireOwnUpload(senderId, d.wrappedPhotoKey());
        if (!d.nothingProhibited()) {
            throw ApiException.badRequest("declaration_required",
                    "Confirm what is inside and that none of it is prohibited");
        }

        boolean excess = d.purpose() == Purpose.EXCESS_LUGGAGE;
        if (excess) {
            requireSameFlight(journey, d.flightNo());
        } else if (isBlank(d.receiverName()) || isBlank(d.receiverPhone())) {
            throw ApiException.badRequest("receiver_required",
                    "Say who will collect it, and a number to reach them on");
        }

        Parcel p = new Parcel();
        p.requestId = requestId;
        p.purpose = d.purpose().name();
        p.contents = d.contents().trim();
        p.weightGrams = d.weightGrams();
        p.declaredValueMinor = d.declaredValueMinor();
        p.wrappedPhotoKey = d.wrappedPhotoKey();
        p.fromLabel = journey.fromLabel();
        p.toLabel = journey.toLabel();
        p.mode = journey.mode();
        p.flightNo = journey.flightNo();
        // Excess luggage goes back to its owner at arrivals, so there is no third person to record.
        p.receiverName = excess ? null : d.receiverName().trim();
        p.receiverPhone = excess ? null : d.receiverPhone().trim();
        return p;
    }

    /** 500 g is one half kilo and 501 g is two, the way a courier's scale reads it. */
    public static int halfKilos(int grams) {
        return Math.ceilDiv(grams, HALF_KG);
    }

    /** A bag fills up by weight, not by days: this is what replaces the overlap check on a trip. */
    public static void requireRoom(int spareGrams, long takenGrams, int weightGrams) {
        long left = Math.max(0, spareGrams - takenGrams);
        if (weightGrams > left) {
            throw ApiException.conflict("over_capacity", left == 0
                    ? "There is no room left on this trip"
                    : "Only %s kg of room is left on this trip".formatted(kilos(left)));
        }
    }

    /**
     * A key is only a string to this service. Insisting that it sits under the
     * sender's own folder stops one member passing off another's photo.
     */
    private static void requireOwnUpload(UUID senderId, String key) {
        String folder = "listings/" + senderId + "/";
        if (!key.startsWith(folder) || !PHOTO_FILE.matcher(key.substring(folder.length())).matches()) {
            throw ApiException.badRequest("bad_photo", "Upload the photo of the wrapped parcel again");
        }
    }

    /**
     * Excess luggage is handed over at the desk and handed back at arrivals.
     * That only works between two people on one aeroplane; otherwise it is a
     * parcel, and needs a receiver like any other.
     */
    private static void requireSameFlight(Journey journey, String senderFlight) {
        if (journey.flightNo() == null) {
            throw ApiException.badRequest("not_a_flight", "Excess luggage only goes with someone on a flight");
        }
        String mine = FlightNumber.normalise(senderFlight);
        if (mine == null) {
            throw ApiException.badRequest("flight_no_required", "Which flight are you on?");
        }
        if (!mine.equals(journey.flightNo())) {
            throw ApiException.conflict("different_flight",
                    "They are on " + journey.flightNo() + ". Excess luggage only goes with someone on your own flight");
        }
    }

    private static boolean isBlank(String s) { return s == null || s.isBlank(); }

    /** Display only. A weight, not an amount of money. */
    public static String kilos(long grams) {
        return BigDecimal.valueOf(grams, 3).stripTrailingZeros().toPlainString();
    }

    public UUID getRequestId() { return requestId; }
    public String getPurpose() { return purpose; }
    public String getContents() { return contents; }
    public int getWeightGrams() { return weightGrams; }
    public long getDeclaredValueMinor() { return declaredValueMinor; }
    public String getWrappedPhotoKey() { return wrappedPhotoKey; }
    public String getFromLabel() { return fromLabel; }
    public String getToLabel() { return toLabel; }
    public String getMode() { return mode; }
    public String getFlightNo() { return flightNo; }
    public String getReceiverName() { return receiverName; }
    public String getReceiverPhone() { return receiverPhone; }
    public Instant getDeclaredAt() { return declaredAt; }
}
