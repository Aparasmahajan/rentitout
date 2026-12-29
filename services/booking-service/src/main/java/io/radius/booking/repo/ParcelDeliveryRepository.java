package io.radius.booking.repo;

import io.radius.booking.domain.ParcelDelivery;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface ParcelDeliveryRepository extends JpaRepository<ParcelDelivery, UUID> {

    /**
     * Counts a try before the code is looked at. In one statement, so guesses
     * sent at the same moment queue on the row and cannot share a try. Returns
     * 0 when none are left, or when there is no code yet.
     */
    @Modifying
    @Query("""
            update ParcelDelivery d set d.attempts = d.attempts + 1
            where d.requestId = :requestId and d.attempts < :max
            """)
    int useAttempt(@Param("requestId") UUID requestId, @Param("max") int max);
}
