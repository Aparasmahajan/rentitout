package io.radius.payment;

import io.radius.payment.domain.Payment;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Money arriving and money being earned are two facts, and a payout needs both. */
class PayoutTest {

    private final Payment payment = new Payment(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
            10_000, 0, 0, "INR", "ref");

    @Test
    void a_settled_payment_is_not_earned_until_the_request_completes() {
        payment.moveTo(Payment.State.SETTLED);

        assertThat(payment.getCompletedAt()).isNull();
    }

    @Test
    void a_redelivered_completion_keeps_the_first_time() {
        Instant first = Instant.parse("2027-01-10T06:00:00Z");
        payment.complete(first);
        payment.complete(first.plusSeconds(60));

        assertThat(payment.getCompletedAt()).isEqualTo(first);
    }
}
