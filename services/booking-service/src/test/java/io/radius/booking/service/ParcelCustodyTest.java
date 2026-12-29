package io.radius.booking.service;

import io.radius.booking.api.Dtos;
import io.radius.booking.client.ListingClient;
import io.radius.booking.client.ListingClient.ListingSnapshot;
import io.radius.booking.client.ListingClient.TripSnapshot;
import io.radius.booking.domain.BookingRequest;
import io.radius.booking.domain.BookingRequest.Status;
import io.radius.booking.domain.Parcel;
import io.radius.booking.domain.ParcelDelivery;
import io.radius.booking.repo.MessageRepository;
import io.radius.booking.repo.ParcelDeliveryRepository;
import io.radius.booking.repo.ParcelRepository;
import io.radius.booking.repo.RequestRepository;
import io.radius.booking.repo.TransitionRepository;
import io.radius.common.outbox.OutboxService;
import io.radius.common.web.ApiException;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Who has the parcel, and who gets to say so. A mistake here records somebody
 * as carrying a stranger's goods when they are not, so the handover rules are
 * tested on the service that owns them.
 */
class ParcelCustodyTest {

    private final UUID sender = UUID.randomUUID();
    private final UUID traveller = UUID.randomUUID();
    private final UUID listing = UUID.randomUUID();
    private final LocalDate travelDate = LocalDate.now().plusDays(1);

    private final RequestRepository requests = mock(RequestRepository.class);
    private final ParcelRepository parcels = mock(ParcelRepository.class);
    private final ParcelDeliveryRepository deliveries = mock(ParcelDeliveryRepository.class);
    private final ListingClient listings = mock(ListingClient.class);
    private final RequestService service = new RequestService(requests, mock(TransitionRepository.class),
            mock(MessageRepository.class), parcels, deliveries, new PhotoUrls("http://localhost:9000/", "radius-photos"),
            listings, mock(PricingService.class), mock(OutboxService.class));

    private BookingRequest request;

    @BeforeEach
    void a_parcel_has_been_sent() {
        request = new BookingRequest(listing, "Bengaluru to Mumbai", sender, traveller, travelDate, travelDate,
                2, "HALF_KG", 5000, 10_000, 0, 0, "INR", null, Instant.now().plusSeconds(3600));
        Parcel parcel = Parcel.declare(request.getId(), sender,
                new Parcel.Journey("Bengaluru", "Mumbai", "FLIGHT", "6E2043"),
                new Parcel.Declaration(Parcel.Purpose.PARCEL, "Two books", 1000, 80_000,
                        "listings/" + sender + "/" + UUID.randomUUID() + ".jpg", true, null,
                        "Asha", "+919800000000"));
        when(requests.findById(request.getId())).thenReturn(Optional.of(request));
        when(parcels.findById(request.getId())).thenReturn(Optional.of(parcel));
        when(listings.snapshot(listing)).thenReturn(new ListingSnapshot(listing, traveller, "PARCEL_CARRY",
                "Bengaluru to Mumbai", 5000L, "HALF_KG", 0, null, "INR", "LIVE",
                new TripSnapshot(travelDate, "Bengaluru", "Mumbai", "FLIGHT", "6E2043", 3000)));
    }

    private static void refusedAs(String code, ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(code));
    }

    @Test
    void the_sender_cannot_say_the_traveller_has_it() {
        service.accept(request.getId(), traveller);

        refusedAs("forbidden", () -> service.start(request.getId(), sender));
        assertThat(service.start(request.getId(), traveller).status()).isEqualTo("IN_PROGRESS");
    }

    @Test
    void a_parcel_cannot_be_delivered_before_it_was_received() {
        service.accept(request.getId(), traveller);

        refusedAs("not_handed_over", () -> service.complete(request.getId(), traveller, "123456"));
        refusedAs("not_in_transit", () -> service.deliveryCode(request.getId(), traveller));
    }

    /** Hands the parcel over and has the traveller say it arrived. Returns the code the sender got. */
    private String delivered() {
        service.accept(request.getId(), traveller);
        service.start(request.getId(), traveller);
        when(deliveries.save(any())).thenAnswer(call -> {
            ParcelDelivery d = call.getArgument(0);
            when(deliveries.findById(request.getId())).thenReturn(Optional.of(d));
            when(deliveries.existsById(request.getId())).thenReturn(true);
            when(deliveries.useAttempt(eq(request.getId()), anyInt())).thenReturn(1);
            return d;
        });
        assertThat(service.deliveryCode(request.getId(), traveller).parcel().deliveryCode()).isNull();
        return service.get(request.getId(), sender).parcel().deliveryCode();
    }

    @Test
    void only_the_sender_is_shown_the_code() {
        assertThat(delivered()).matches("\\d{6}");

        assertThat(service.get(request.getId(), traveller).parcel().deliveryCode()).isNull();
        assertThat(service.get(request.getId(), traveller).parcel().deliveryClaimedAt()).isNotNull();
    }

    @Test
    void a_delivery_is_finished_by_the_traveller_with_the_senders_code() {
        String code = delivered();
        String wrong = code.equals("000000") ? "000001" : "000000";

        refusedAs("forbidden", () -> service.complete(request.getId(), sender, code));
        refusedAs("code_required", () -> service.complete(request.getId(), traveller, null));
        refusedAs("code_wrong", () -> service.complete(request.getId(), traveller, wrong));
        assertThat(request.status()).isEqualTo(Status.IN_PROGRESS);

        assertThat(service.complete(request.getId(), traveller, code).status()).isEqualTo("COMPLETED");
        assertThat(service.get(request.getId(), sender).parcel().deliveryCode()).isNull();
    }

    @Test
    void the_right_code_is_no_use_once_the_tries_are_gone() {
        String code = delivered();
        when(deliveries.useAttempt(eq(request.getId()), anyInt())).thenReturn(0);

        refusedAs("code_locked", () -> service.complete(request.getId(), traveller, code));
    }

    @Test
    void only_the_sender_can_replace_a_code() {
        String code = delivered();
        service.deliveryCode(request.getId(), traveller);
        assertThat(service.get(request.getId(), sender).parcel().deliveryCode()).isEqualTo(code);

        // One in a million that a new code repeats the old one, so look twice.
        String second = service.deliveryCode(request.getId(), sender).parcel().deliveryCode();
        String third = service.deliveryCode(request.getId(), sender).parcel().deliveryCode();
        assertThat(java.util.Set.of(code).containsAll(java.util.List.of(second, third))).isFalse();
    }

    @Test
    void there_is_no_code_until_the_traveller_says_it_arrived() {
        service.accept(request.getId(), traveller);
        service.start(request.getId(), traveller);

        refusedAs("not_marked_delivered", () -> service.deliveryCode(request.getId(), sender));
        refusedAs("not_marked_delivered", () -> service.complete(request.getId(), traveller, "123456"));
    }

    @Test
    void a_sender_whose_id_is_not_checked_is_refused() {
        when(listings.isIdChecked(sender)).thenReturn(false);

        refusedAs("id_check_first", () -> service.createParcel(sender, new Dtos.CreateParcelRequest(listing,
                "PARCEL", "Two books", 1000, 80_000L, "listings/" + sender + "/" + UUID.randomUUID() + ".jpg",
                true, null, "Asha", "+919800000000", null)));
        verify(requests, never()).save(any());
    }

    @Test
    void a_parcel_already_in_the_bag_cannot_be_cancelled_by_either_side() {
        service.accept(request.getId(), traveller);
        service.start(request.getId(), traveller);

        refusedAs("parcel_in_transit", () -> service.cancel(request.getId(), sender));
        refusedAs("parcel_in_transit", () -> service.cancel(request.getId(), traveller));
    }

    @Test
    void accepting_checks_the_room_that_is_left_now() {
        when(parcels.acceptedGrams(listing)).thenReturn(2500L);

        refusedAs("over_capacity", () -> service.accept(request.getId(), traveller));
        assertThat(request.status()).isEqualTo(Status.SENT);
    }

    @Test
    void the_receiver_is_hidden_from_the_traveller_until_they_accept() {
        assertThat(service.get(request.getId(), traveller).parcel().receiverPhone()).isNull();
        assertThat(service.get(request.getId(), sender).parcel().receiverPhone()).isEqualTo("+919800000000");

        service.accept(request.getId(), traveller);
        assertThat(service.get(request.getId(), traveller).parcel().receiverPhone()).isEqualTo("+919800000000");
    }

    @Test
    void the_traveller_sees_the_wrapped_photo_before_deciding() {
        assertThat(service.get(request.getId(), traveller).parcel().wrappedPhotoUrl())
                .startsWith("http://localhost:9000/radius-photos/listings/" + sender + "/");
    }

    @Test
    void an_unanswered_parcel_expires_with_the_trip_and_never_after_48_hours() {
        Instant now = Instant.parse("2027-01-10T06:00:00Z");
        LocalDate today = now.atZone(ZoneOffset.UTC).toLocalDate();

        assertThat(RequestService.parcelExpiry(now, today)).isEqualTo(Instant.parse("2027-01-11T00:00:00Z"));
        assertThat(RequestService.parcelExpiry(now, today.plusDays(9)))
                .isEqualTo(Instant.parse("2027-01-12T06:00:00Z"));
    }
}
