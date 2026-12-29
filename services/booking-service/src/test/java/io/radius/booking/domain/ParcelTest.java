package io.radius.booking.domain;

import io.radius.booking.domain.Parcel.Declaration;
import io.radius.booking.domain.Parcel.Journey;
import io.radius.booking.domain.Parcel.Purpose;
import io.radius.common.web.ApiException;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * A traveller answers for what is in their bag. These rules are what stands
 * between them and a parcel nobody described, and the weight arithmetic is what
 * the sender is charged by.
 */
class ParcelTest {

    private static final UUID SENDER = UUID.randomUUID();
    private static final Journey FLIGHT = new Journey("Bengaluru", "Mumbai", "FLIGHT", "6E2043");
    private static final Journey DRIVE = new Journey("Indiranagar", "Whitefield", "CAR", null);

    private static String photoOf(UUID uploader) {
        return "listings/" + uploader + "/" + UUID.randomUUID() + ".jpg";
    }

    private static Parcel parcel(String photoKey, boolean nothingProhibited, String receiver, String phone) {
        return Parcel.declare(UUID.randomUUID(), SENDER, DRIVE, new Declaration(Purpose.PARCEL,
                "Two books", 700, 80_000, photoKey, nothingProhibited, null, receiver, phone));
    }

    private static Parcel excess(Journey journey, String senderFlight) {
        return Parcel.declare(UUID.randomUUID(), SENDER, journey, new Declaration(Purpose.EXCESS_LUGGAGE,
                "A pair of shoes", 500, 200_000, photoOf(SENDER), true, senderFlight, null, null));
    }

    private static void refusedAs(String code, ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(code));
    }

    // ---- the photo and the declaration -------------------------------------

    @Test
    void a_parcel_without_a_photo_of_it_wrapped_is_refused() {
        refusedAs("wrapped_photo_required", () -> parcel(null, true, "Asha", "+919800000000"));
        refusedAs("wrapped_photo_required", () -> parcel("  ", true, "Asha", "+919800000000"));
    }

    @Test
    void somebody_elses_photo_is_refused() {
        refusedAs("bad_photo", () -> parcel(photoOf(UUID.randomUUID()), true, "Asha", "+919800000000"));
    }

    @Test
    void a_key_that_is_not_an_uploaded_photo_is_refused() {
        refusedAs("bad_photo", () -> parcel("listings/" + SENDER + "/../x.jpg", true, "Asha", "+919800000000"));
    }

    @Test
    void an_undeclared_parcel_is_refused() {
        refusedAs("declaration_required", () -> parcel(photoOf(SENDER), false, "Asha", "+919800000000"));
    }

    @Test
    void a_parcel_needs_someone_to_collect_it() {
        refusedAs("receiver_required", () -> parcel(photoOf(SENDER), true, "Asha", null));
        refusedAs("receiver_required", () -> parcel(photoOf(SENDER), true, " ", "+919800000000"));
    }

    @Test
    void a_parcel_keeps_the_journey_it_was_sent_on() {
        Parcel p = parcel(photoOf(SENDER), true, " Asha ", "+919800000000");
        assertThat(p.getToLabel()).isEqualTo("Whitefield");
        assertThat(p.getReceiverName()).isEqualTo("Asha");
    }

    // ---- excess luggage ----------------------------------------------------

    @Test
    void excess_luggage_goes_with_someone_on_the_same_flight_however_it_is_typed() {
        Parcel p = excess(FLIGHT, "6e 2043");
        assertThat(p.getPurpose()).isEqualTo("EXCESS_LUGGAGE");
        assertThat(p.getReceiverName()).isNull();
    }

    @Test
    void excess_luggage_on_another_flight_is_refused() {
        refusedAs("different_flight", () -> excess(FLIGHT, "AI 101"));
    }

    @Test
    void excess_luggage_needs_the_senders_flight() {
        refusedAs("flight_no_required", () -> excess(FLIGHT, null));
    }

    @Test
    void excess_luggage_does_not_go_by_road() {
        refusedAs("not_a_flight", () -> excess(DRIVE, "6E 2043"));
    }

    // ---- weight ------------------------------------------------------------

    @Test
    void a_started_half_kilo_is_charged_as_a_whole_one() {
        assertThat(Parcel.halfKilos(1)).isEqualTo(1);
        assertThat(Parcel.halfKilos(500)).isEqualTo(1);
        assertThat(Parcel.halfKilos(501)).isEqualTo(2);
        assertThat(Parcel.halfKilos(2000)).isEqualTo(4);
    }

    @Test
    void a_trip_takes_parcels_until_the_weight_runs_out() {
        assertThatCode(() -> Parcel.requireRoom(3000, 2500, 500)).doesNotThrowAnyException();
        assertThatThrownBy(() -> Parcel.requireRoom(3000, 2500, 501))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("over_capacity"))
                .hasMessageContaining("Only 0.5 kg");
        assertThatThrownBy(() -> Parcel.requireRoom(3000, 3000, 1)).hasMessageContaining("no room left");
    }

    @Test
    void a_weight_reads_the_way_people_say_it() {
        assertThat(Parcel.kilos(500)).isEqualTo("0.5");
        assertThat(Parcel.kilos(2000)).isEqualTo("2");
        assertThat(Parcel.kilos(10_000)).isEqualTo("10");
    }
}
