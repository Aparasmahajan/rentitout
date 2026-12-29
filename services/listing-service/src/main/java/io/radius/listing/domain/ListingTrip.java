package io.radius.listing.domain;

import io.radius.common.support.FlightNumber;
import io.radius.common.web.ApiException;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.util.UUID;

/**
 * The journey behind a PARCEL_CARRY listing. There are no setters: neighbours
 * send parcels on the strength of this date and destination, so a changed plan
 * is a new listing rather than an edit under an accepted parcel.
 */
@Entity
@Table(name = "listing_trip")
public class ListingTrip {

    public enum Mode { FLIGHT, TRAIN, BUS, CAR, TWO_WHEELER, OTHER }

    @Id
    @Column(name = "listing_id")
    private UUID listingId;

    @Column(name = "travel_date", nullable = false)
    private LocalDate travelDate;

    @Column(name = "from_label", nullable = false)
    private String fromLabel;

    @Column(name = "to_label", nullable = false)
    private String toLabel;

    @Column(nullable = false)
    private String mode;

    @Column(name = "flight_no")
    private String flightNo;

    @Column(name = "spare_grams", nullable = false)
    private int spareGrams;

    protected ListingTrip() {}

    public ListingTrip(UUID listingId, LocalDate travelDate, String fromLabel, String toLabel,
                       Mode mode, String flightNo, int spareGrams) {
        // Today is allowed: excess luggage is discovered at the check-in desk.
        if (travelDate.isBefore(LocalDate.now())) {
            throw ApiException.badRequest("trip_departed", "That travel date has already passed");
        }
        String flight = mode == Mode.FLIGHT ? FlightNumber.normalise(flightNo) : null;
        if (mode == Mode.FLIGHT && flight == null) {
            throw ApiException.badRequest("flight_no_required",
                    "Add your flight number, so people on the same flight can find you");
        }
        this.listingId = listingId;
        this.travelDate = travelDate;
        this.fromLabel = fromLabel.trim();
        this.toLabel = toLabel.trim();
        this.mode = mode.name();
        this.flightNo = flight;
        this.spareGrams = spareGrams;
    }

    public UUID getListingId() { return listingId; }
    public LocalDate getTravelDate() { return travelDate; }
    public String getFromLabel() { return fromLabel; }
    public String getToLabel() { return toLabel; }
    public String getMode() { return mode; }
    public String getFlightNo() { return flightNo; }
    public int getSpareGrams() { return spareGrams; }
}
