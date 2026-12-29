package io.radius.booking.service;

import io.radius.booking.api.Dtos;
import io.radius.booking.client.ListingClient;
import io.radius.booking.domain.BookingRequest;
import io.radius.booking.domain.BookingRequest.Status;
import io.radius.booking.domain.Parcel;
import io.radius.booking.domain.ParcelDelivery;
import io.radius.booking.domain.RequestTransition;
import io.radius.booking.repo.MessageRepository;
import io.radius.booking.repo.ParcelDeliveryRepository;
import io.radius.booking.repo.ParcelRepository;
import io.radius.booking.repo.RequestRepository;
import io.radius.booking.repo.TransitionRepository;
import io.radius.common.events.RadiusEvents;
import io.radius.common.events.Topics;
import io.radius.common.outbox.OutboxService;
import io.radius.common.web.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Limit;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * The state machine's only owner. Controllers ask for a transition; this class
 * decides whether the caller may have it, writes the audit row, and publishes
 * the event. A status is never set anywhere else.
 */
@Service
public class RequestService {

    private static final Logger log = LoggerFactory.getLogger(RequestService.class);
    private static final Duration SENT_TTL = Duration.ofHours(48);

    private final RequestRepository requests;
    private final TransitionRepository transitions;
    private final MessageRepository messages;
    private final ParcelRepository parcels;
    private final ParcelDeliveryRepository deliveries;
    private final PhotoUrls photoUrls;
    private final ListingClient listingClient;
    private final PricingService pricing;
    private final OutboxService outbox;

    public RequestService(RequestRepository requests, TransitionRepository transitions,
                          MessageRepository messages, ParcelRepository parcels,
                          ParcelDeliveryRepository deliveries,
                          PhotoUrls photoUrls, ListingClient listingClient,
                          PricingService pricing, OutboxService outbox) {
        this.requests = requests;
        this.transitions = transitions;
        this.messages = messages;
        this.parcels = parcels;
        this.deliveries = deliveries;
        this.photoUrls = photoUrls;
        this.listingClient = listingClient;
        this.pricing = pricing;
        this.outbox = outbox;
    }

    // ---- the transaction ---------------------------------------------------

    @Transactional(readOnly = true)
    public Dtos.Breakdown quote(Dtos.QuoteRequest req) {
        ListingClient.ListingSnapshot listing = listingClient.snapshot(req.listingId());
        refuseTrip(listing);
        return pricing.quote(listing, req.units());
    }

    @Transactional
    public Dtos.RequestResponse create(UUID requesterId, Dtos.CreateRequest req) {
        ListingClient.ListingSnapshot listing = listingClient.snapshot(req.listingId());

        requireOpenTo(requesterId, listing);
        refuseTrip(listing);

        LocalDate end = pricing.endDate(req.startDate(), listing.unit(), req.units());
        if (requests.countOverlapping(listing.id(), req.startDate(), end) > 0
                || !listingClient.isFree(listing.id(), req.startDate(), end)) {
            throw ApiException.conflict("dates_taken", "Those days are already booked");
        }

        Dtos.Breakdown breakdown = pricing.quote(listing, req.units());
        BookingRequest request = requests.save(new BookingRequest(
                listing.id(), listing.title(), requesterId, listing.ownerId(),
                req.startDate(), end, req.units(), breakdown.unit(), breakdown.rateMinor(),
                breakdown.amountMinor(), breakdown.depositMinor(), breakdown.feeMinor(),
                breakdown.currency(), req.message(), Instant.now().plus(SENT_TTL)));

        announce(request, "Someone asked for " + listing.title(),
                "%d %s%s from %s".formatted(req.units(), breakdown.unit().toLowerCase(),
                        req.units() > 1 ? "s" : "", req.startDate()));
        return toDto(request, requesterId);
    }

    @Transactional(readOnly = true)
    public Dtos.Breakdown quoteParcel(Dtos.ParcelQuoteRequest req) {
        ListingClient.ListingSnapshot listing = listingClient.snapshot(req.listingId());
        requireRoom(listing, req.weightGrams());
        return pricing.quote(listing, Parcel.halfKilos(req.weightGrams()));
    }

    /**
     * A parcel is a request on a trip. What differs from {@link #create} is what
     * is being used up (weight, not days) and what the owner must be shown
     * before they are asked: see {@link Parcel#declare}.
     */
    @Transactional
    public Dtos.RequestResponse createParcel(UUID senderId, Dtos.CreateParcelRequest req) {
        ListingClient.ListingSnapshot listing = listingClient.snapshot(req.listingId());
        requireOpenTo(senderId, listing);
        // Whoever carries this answers for it, so they get to know that somebody
        // has seen who it came from.
        if (!listingClient.isIdChecked(senderId)) {
            throw ApiException.conflict("id_check_first", "We check ID before anyone sends a parcel");
        }
        requireRoom(listing, req.weightGrams());

        ListingClient.TripSnapshot trip = listing.trip();
        if (trip.travelDate().isBefore(LocalDate.now())) {
            throw ApiException.conflict("trip_departed", "That trip has already left");
        }

        Dtos.Breakdown breakdown = pricing.quote(listing, Parcel.halfKilos(req.weightGrams()));
        BookingRequest request = requests.save(new BookingRequest(
                listing.id(), listing.title(), senderId, listing.ownerId(),
                trip.travelDate(), trip.travelDate(), breakdown.units(), breakdown.unit(),
                breakdown.rateMinor(), breakdown.amountMinor(), breakdown.depositMinor(),
                breakdown.feeMinor(), breakdown.currency(), req.message(),
                parcelExpiry(Instant.now(), trip.travelDate())));

        Parcel parcel = parcels.save(Parcel.declare(request.getId(), senderId,
                new Parcel.Journey(trip.fromLabel(), trip.toLabel(), trip.mode(), trip.flightNo()),
                new Parcel.Declaration(Parcel.Purpose.valueOf(req.purpose()), req.contents(),
                        req.weightGrams(), req.declaredValueMinor(), req.wrappedPhotoKey(),
                        req.nothingProhibited(), req.flightNo(), req.receiverName(), req.receiverPhone())));

        announce(request,
                Parcel.Purpose.EXCESS_LUGGAGE.name().equals(parcel.getPurpose())
                        ? "Someone on your flight is over the limit" : "Someone has a parcel for your trip",
                "%s kg to %s on %s".formatted(Parcel.kilos(parcel.getWeightGrams()),
                        parcel.getToLabel(), trip.travelDate()));
        return toDto(request, senderId);
    }

    @Transactional
    public Dtos.RequestResponse accept(UUID requestId, UUID callerId) {
        BookingRequest request = load(requestId, callerId);
        if (!request.getOwnerId().equals(callerId)) {
            throw ApiException.forbidden("Only the owner can accept a request");
        }
        // Re-check now, not when it was sent: someone else may have taken the days.
        if (request.isParcel()) {
            requireRoom(listingClient.snapshot(request.getListingId()), parcelOf(request).getWeightGrams());
        } else if (requests.countOverlapping(request.getListingId(), request.getStartDate(),
                request.getEndDate()) > 0) {
            throw ApiException.conflict("dates_taken", "Those days went to another request");
        }

        Status from = request.status();
        request.transitionTo(Status.ACCEPTED);
        audit(request, from, Status.ACCEPTED, callerId, null);

        // listing-service blocks the calendar off this event; payment-service
        // opens the deposit hold off the same one.
        outbox.publish(Topics.REQUEST, request.getId(), new RadiusEvents.RequestAccepted(
                request.getId(), request.getListingId(), request.getRequesterId(), request.getOwnerId(),
                request.getStartDate(), request.getEndDate(), request.getAmountMinor(),
                request.getDepositMinor(), Instant.now()));
        notify(request.getRequesterId(), "request_accepted", "Accepted",
                request.isParcel()
                        ? request.getListingTitle() + " will take it on " + request.getStartDate()
                        : request.getListingTitle() + " is yours for " + request.getStartDate(),
                "/requests/" + request.getId());

        return toDto(request, callerId);
    }

    @Transactional
    public Dtos.RequestResponse decline(UUID requestId, UUID callerId, String reason) {
        BookingRequest request = load(requestId, callerId);
        if (!request.getOwnerId().equals(callerId)) {
            throw ApiException.forbidden("Only the owner can decline a request");
        }
        Status from = request.status();
        request.transitionTo(Status.DECLINED);
        audit(request, from, Status.DECLINED, callerId, reason);

        outbox.publish(Topics.REQUEST, request.getId(), new RadiusEvents.RequestDeclined(
                request.getId(), request.getListingId(), request.getRequesterId(), request.getOwnerId(),
                reason, Instant.now()));
        notify(request.getRequesterId(), "request_declined", "Not this time",
                request.getListingTitle() + " was declined", "/requests/" + request.getId());

        return toDto(request, callerId);
    }

    @Transactional
    public Dtos.RequestResponse start(UUID requestId, UUID callerId) {
        BookingRequest request = load(requestId, callerId);
        // From here the traveller answers for the parcel, so only they can say
        // they have it. A sender must not be able to put it in their bag.
        if (request.isParcel() && !request.getOwnerId().equals(callerId)) {
            throw ApiException.forbidden("Only the traveller can confirm they have the parcel");
        }
        Status from = request.status();
        request.transitionTo(Status.IN_PROGRESS);
        audit(request, from, Status.IN_PROGRESS, callerId,
                request.isParcel() ? "received, matches the photo" : null);
        if (request.isParcel()) {
            notify(request.getRequesterId(), "parcel_picked_up", "On its way",
                    "Your parcel is with the traveller", "/requests/" + request.getId());
        }
        return toDto(request, callerId);
    }

    /**
     * The traveller asks once, when they have delivered, and asking again
     * changes nothing. The sender can replace a code that was guessed at until
     * it locked, or that went to the wrong person.
     */
    @Transactional
    public Dtos.RequestResponse deliveryCode(UUID requestId, UUID callerId) {
        BookingRequest request = load(requestId, callerId);
        if (!request.isParcel()) {
            throw ApiException.badRequest("not_a_parcel", "Only a parcel is delivered with a code");
        }
        if (request.status() != Status.IN_PROGRESS) {
            throw ApiException.conflict("not_in_transit", "The traveller does not have this parcel right now");
        }

        boolean traveller = request.getOwnerId().equals(callerId);
        Optional<ParcelDelivery> existing = deliveries.findById(requestId);
        if (existing.isEmpty()) {
            if (!traveller) throw notMarkedDelivered();
            ParcelDelivery delivery = deliveries.save(new ParcelDelivery(requestId));
            notify(request.getRequesterId(), "parcel_delivered", "Did it arrive?",
                    "If it did, give the traveller this code: " + delivery.getCode(),
                    "/requests/" + requestId);
        } else if (!traveller) {
            existing.get().reissue();
        }
        return toDto(request, callerId);
    }

    /**
     * A wrong code is refused with an exception, and the try it used up has to
     * survive that: rolled back, the limit on guesses would never be reached.
     * Everything else here throws before it has written anything.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public Dtos.RequestResponse complete(UUID requestId, UUID callerId, String code) {
        BookingRequest request = load(requestId, callerId);
        if (request.isParcel()) requireDelivered(request, callerId, code);

        Status from = request.status();
        request.transitionTo(Status.COMPLETED);
        audit(request, from, Status.COMPLETED, callerId,
                request.isParcel() ? "delivered, the sender's code matched" : null);

        outbox.publish(Topics.REQUEST, request.getId(), new RadiusEvents.RequestCompleted(
                request.getId(), request.getListingId(), request.getRequesterId(), request.getOwnerId(),
                request.getAmountMinor(), request.getDepositMinor(), Instant.now()));
        notify(request.counterpartOf(callerId), "request_completed", "All done",
                "Leave a review for " + request.getListingTitle(), "/requests/" + request.getId());

        return toDto(request, callerId);
    }

    @Transactional
    public Dtos.RequestResponse cancel(UUID requestId, UUID callerId) {
        BookingRequest request = load(requestId, callerId);
        // Cancelling cannot take a parcel back out of somebody's luggage. It ends
        // delivered or in a report, never as a request that no longer exists.
        if (request.isParcel() && request.status() == Status.IN_PROGRESS) {
            throw ApiException.conflict("parcel_in_transit",
                    "It is already with the traveller, so it cannot be cancelled. Message them instead");
        }
        Status from = request.status();
        request.transitionTo(Status.CANCELLED);
        audit(request, from, Status.CANCELLED, callerId, null);

        outbox.publish(Topics.REQUEST, request.getId(), new RadiusEvents.RequestCancelled(
                request.getId(), request.getListingId(), request.getRequesterId(), request.getOwnerId(),
                callerId, Instant.now()));
        notify(request.counterpartOf(callerId), "request_cancelled", "Cancelled",
                request.getListingTitle() + " was cancelled", "/requests/" + request.getId());

        return toDto(request, callerId);
    }

    /** A request nobody answered in 48 hours stops sitting in the owner's list. */
    @Scheduled(fixedDelayString = "${radius.booking.expiry-interval-ms:60000}")
    @Transactional
    public void expireStaleRequests() {
        List<BookingRequest> stale = requests.findExpired(Instant.now(), Limit.of(100));
        for (BookingRequest request : stale) {
            Status from = request.status();
            request.transitionTo(Status.EXPIRED);
            audit(request, from, Status.EXPIRED, null,
                    request.isParcel() ? "no answer before the trip" : "no answer in 48 hours");
            notify(request.getRequesterId(), "request_expired", "No answer",
                    request.getListingTitle() + " expired without a reply", "/requests/" + request.getId());
        }
        if (!stale.isEmpty()) log.info("expired {} requests", stale.size());
    }

    // ---- reads -------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<Dtos.RequestResponse> list(UUID callerId, String direction) {
        List<BookingRequest> found = "in".equalsIgnoreCase(direction)
                ? requests.findByOwnerIdOrderByCreatedAtDesc(callerId)
                : requests.findByRequesterIdOrderByCreatedAtDesc(callerId);
        return found.stream().map(r -> toDto(r, callerId)).toList();
    }

    @Transactional(readOnly = true)
    public Dtos.RequestResponse get(UUID requestId, UUID callerId) {
        return toDto(load(requestId, callerId), callerId);
    }

    BookingRequest load(UUID requestId, UUID callerId) {
        BookingRequest request = requests.findById(requestId)
                .orElseThrow(() -> ApiException.notFound("Request"));
        if (!request.involves(callerId)) {
            // Not "forbidden" — a stranger should not learn that this id exists.
            throw ApiException.notFound("Request");
        }
        return request;
    }

    // ---- internals ---------------------------------------------------------

    private static void requireOpenTo(UUID requesterId, ListingClient.ListingSnapshot listing) {
        if (listing.ownerId().equals(requesterId)) {
            throw ApiException.badRequest("own_listing", "That one is yours already");
        }
        if (!"LIVE".equals(listing.status())) {
            throw ApiException.conflict("listing_not_live", "That listing is not taking requests");
        }
    }

    /** The ordinary booking path has nowhere to put a declaration or a photo, so it must not reach a trip. */
    private static void refuseTrip(ListingClient.ListingSnapshot listing) {
        if (listing.carriesParcels()) {
            throw ApiException.badRequest("parcel_details_required",
                    "Say what the parcel is and add a photo of it wrapped");
        }
    }

    private void requireRoom(ListingClient.ListingSnapshot listing, int weightGrams) {
        if (!listing.carriesParcels()) {
            throw ApiException.badRequest("not_a_trip", "That listing does not carry parcels");
        }
        Parcel.requireRoom(listing.trip().spareGrams(), parcels.acceptedGrams(listing.id()), weightGrams);
    }

    /**
     * 48 hours like any request, unless the trip leaves first. The day ends in
     * UTC, which is later than the end of the day in India, so a request is
     * never cut off early.
     */
    static Instant parcelExpiry(Instant now, LocalDate travelDate) {
        Instant usual = now.plus(SENT_TTL);
        Instant tripOver = travelDate.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();
        return tripOver.isBefore(usual) ? tripOver : usual;
    }

    /**
     * RequestCompleted is what makes a traveller's money payable, so for a
     * parcel it takes both people: the traveller to ask, the sender to have
     * given them the code.
     */
    private void requireDelivered(BookingRequest request, UUID callerId, String code) {
        if (!request.getOwnerId().equals(callerId)) {
            throw ApiException.forbidden("Only the traveller can finish a delivery. Give them your code");
        }
        // A ladder can skip the handover tap; a parcel cannot, or it is recorded
        // as delivered without ever having been recorded as received.
        if (request.status() == Status.ACCEPTED) {
            throw ApiException.conflict("not_handed_over", "The traveller has not confirmed they have it yet");
        }
        // Any other state is refused by the state machine, without using up a try.
        if (request.status() != Status.IN_PROGRESS) return;

        if (code == null || code.isBlank()) {
            throw ApiException.badRequest("code_required", "Enter the code the sender was given");
        }
        if (deliveries.useAttempt(request.getId(), ParcelDelivery.MAX_ATTEMPTS) == 0) {
            throw deliveries.existsById(request.getId())
                    ? ApiException.conflict("code_locked", "Too many wrong codes. Ask the sender for a new one")
                    : notMarkedDelivered();
        }
        ParcelDelivery delivery = deliveries.findById(request.getId()).orElseThrow();
        if (!delivery.matches(code)) {
            throw ApiException.badRequest("code_wrong", "That is not the code the sender has");
        }
    }

    private static ApiException notMarkedDelivered() {
        return ApiException.conflict("not_marked_delivered", "The traveller has not said it is delivered yet");
    }

    private Parcel parcelOf(BookingRequest request) {
        return parcels.findById(request.getId())
                .orElseThrow(() -> new IllegalStateException("no parcel row for request " + request.getId()));
    }

    /**
     * The first audit row, the event, and word to the owner. They have 48 hours
     * to answer, so they have to be told: without this the request sits unseen
     * and expires, which reads to the requester as the neighbour ignoring them.
     */
    private void announce(BookingRequest request, String title, String body) {
        audit(request, null, Status.SENT, request.getRequesterId(), null);
        outbox.publish(Topics.REQUEST, request.getId(), new RadiusEvents.RequestCreated(
                request.getId(), request.getListingId(), request.getListingTitle(),
                request.getRequesterId(), request.getOwnerId(), request.getStartDate(),
                request.getUnits(), request.getUnit(), request.getAmountMinor(),
                request.getDepositMinor(), Instant.now()));
        notify(request.getOwnerId(), "request_received", title, body, "/requests/" + request.getId());
        log.info("request {} created on listing {}", request.getId(), request.getListingId());
    }

    private void audit(BookingRequest request, Status from, Status to, UUID actorId, String reason) {
        transitions.save(new RequestTransition(request.getId(), from == null ? null : from.name(),
                to.name(), actorId, reason));
    }

    private void notify(UUID userId, String kind, String title, String body, String deepLink) {
        outbox.publish(Topics.NOTIFICATION, userId, new RadiusEvents.NotificationRequested(
                userId, "push", kind, title, body, deepLink, Instant.now()));
    }

    Dtos.RequestResponse toDto(BookingRequest r, UUID callerId) {
        var breakdown = new Dtos.Breakdown(r.getRateMinor(), r.getUnit(), r.getUnits(), r.getAmountMinor(),
                r.getDepositMinor(), r.getFeeMinor(),
                r.getFeeMinor() == 0 ? "Radius fee: none for now" : "Radius fee",
                r.getTotalMinor(), r.getCurrency(),
                r.isParcel() ? PricingService.PARCEL_NOTE
                        : r.getFeeMinor() == 0 ? "Settled between you at handover" : "Paid in the app");

        return new Dtos.RequestResponse(r.getId(), r.getListingId(), r.getListingTitle(),
                r.getRequesterId(), r.getOwnerId(), r.getStartDate(), r.getEndDate(), r.getUnits(),
                r.getUnit(), r.getMessage(), r.status().name(), breakdown, r.getCreatedAt(),
                r.getExpiresAt(), messages.countUnread(r.getId(), callerId),
                r.getOwnerId().equals(callerId),
                transitions.findByRequestIdOrderByAtAsc(r.getId()).stream()
                        .sorted(Comparator.comparing(RequestTransition::getAt))
                        .map(t -> new Dtos.TransitionDto(t.getFromStatus(), t.getToStatus(),
                                t.getActorId(), t.getReason(), t.getAt()))
                        .toList(),
                r.isParcel() ? toDto(parcelOf(r), r, callerId) : null);
    }

    private Dtos.ParcelDto toDto(Parcel p, BookingRequest r, UUID callerId) {
        // The receiver never signed up to Radius. The traveller gets their name
        // and number for as long as the job needs it, and not before or after.
        boolean showReceiver = r.getRequesterId().equals(callerId)
                || r.status() == Status.ACCEPTED || r.status() == Status.IN_PROGRESS;
        ParcelDelivery delivery = deliveries.findById(r.getId()).orElse(null);
        boolean showCode = delivery != null && r.status() == Status.IN_PROGRESS
                && r.getRequesterId().equals(callerId);
        return new Dtos.ParcelDto(p.getPurpose(), p.getContents(), p.getWeightGrams(),
                p.getDeclaredValueMinor(), photoUrls.of(p.getWrappedPhotoKey()), p.getFromLabel(),
                p.getToLabel(), p.getMode(), p.getFlightNo(),
                showReceiver ? p.getReceiverName() : null,
                showReceiver ? p.getReceiverPhone() : null, p.getDeclaredAt(),
                delivery == null ? null : delivery.getClaimedAt(),
                showCode ? delivery.getCode() : null,
                delivery != null && r.status() == Status.IN_PROGRESS && delivery.isLocked());
    }
}
