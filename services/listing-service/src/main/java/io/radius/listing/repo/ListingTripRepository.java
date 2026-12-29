package io.radius.listing.repo;

import io.radius.listing.domain.Listing;
import io.radius.listing.domain.ListingTrip;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface ListingTripRepository extends JpaRepository<ListingTrip, UUID> {

    /** Live trips on one flight, other than the caller's own. */
    @Query("""
            select l from Listing l join ListingTrip t on t.listingId = l.id
            where t.flightNo = :flightNo and t.travelDate = :travelDate
              and l.status = 'LIVE' and l.ownerId <> :viewerId
            order by l.createdAt
            """)
    List<Listing> findOnFlight(@Param("flightNo") String flightNo, @Param("travelDate") LocalDate travelDate,
                               @Param("viewerId") UUID viewerId, Limit limit);

    /** Paused trips too: a paused trip in the past can never usefully be resumed. */
    @Query("""
            select l from Listing l join ListingTrip t on t.listingId = l.id
            where t.travelDate < :today and l.status <> 'UNLISTED'
            """)
    List<Listing> findDeparted(@Param("today") LocalDate today, Limit limit);
}
