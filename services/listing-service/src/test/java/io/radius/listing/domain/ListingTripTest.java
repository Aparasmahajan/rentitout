package io.radius.listing.domain;

import io.radius.common.web.ApiException;
import io.radius.listing.domain.ListingTrip.Mode;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Neighbours hand over parcels on the strength of a trip, and people at a
 * check-in desk find each other by its flight number. A trip in the past, or a
 * flight nobody can match, wastes a journey to the airport.
 */
class ListingTripTest {

    private static ListingTrip trip(LocalDate date, Mode mode, String flightNo) {
        return new ListingTrip(UUID.randomUUID(), date, " Bengaluru ", "Mumbai", mode, flightNo, 3000);
    }

    @Test
    void a_trip_today_is_allowed_because_excess_luggage_is_found_at_the_desk() {
        assertThat(trip(LocalDate.now(), Mode.FLIGHT, "6E 2043").getTravelDate()).isEqualTo(LocalDate.now());
    }

    @Test
    void a_trip_in_the_past_is_refused() {
        assertThatThrownBy(() -> trip(LocalDate.now().minusDays(1), Mode.CAR, null))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("trip_departed"));
    }

    @Test
    void a_flight_needs_its_number() {
        assertThatThrownBy(() -> trip(LocalDate.now(), Mode.FLIGHT, " "))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("flight_no_required"));
    }

    @Test
    void a_flight_number_is_stored_in_its_one_spelling() {
        assertThat(trip(LocalDate.now(), Mode.FLIGHT, "6e-2043").getFlightNo()).isEqualTo("6E2043");
    }

    @Test
    void a_trip_by_road_keeps_no_flight_number() {
        assertThat(trip(LocalDate.now(), Mode.CAR, "6E 2043").getFlightNo()).isNull();
    }
}
