package io.radius.booking.repo;

import io.radius.booking.domain.Parcel;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface ParcelRepository extends JpaRepository<Parcel, UUID> {

    /**
     * Null when nothing has been accepted yet. COMPLETED counts too: a trip
     * happens once, so a delivered parcel does not give its weight back.
     */
    @Query("""
            select sum(p.weightGrams) from Parcel p join BookingRequest r on r.id = p.requestId
            where r.listingId = :listingId and r.status in ('ACCEPTED', 'IN_PROGRESS', 'COMPLETED')
            """)
    Long sumAcceptedGrams(@Param("listingId") UUID listingId);

    default long acceptedGrams(UUID listingId) {
        Long grams = sumAcceptedGrams(listingId);
        return grams == null ? 0 : grams;
    }
}
