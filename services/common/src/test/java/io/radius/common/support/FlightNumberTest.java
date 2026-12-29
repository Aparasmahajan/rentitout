package io.radius.common.support;

import io.radius.common.web.ApiException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Two people at the same gate type their flight number differently. If the
 * spellings do not meet, excess luggage is refused between two people who are
 * about to board the same aeroplane.
 */
class FlightNumberTest {

    @Test
    void spacing_case_and_hyphens_do_not_matter() {
        assertThat(FlightNumber.normalise("6E 2043")).isEqualTo("6E2043");
        assertThat(FlightNumber.normalise(" 6e-2043 ")).isEqualTo("6E2043");
    }

    @Test
    void leading_zeros_are_dropped() {
        assertThat(FlightNumber.normalise("AI 0101")).isEqualTo("AI101");
    }

    @Test
    void a_three_letter_airline_code_is_accepted() {
        assertThat(FlightNumber.normalise("AIC101")).isEqualTo("AIC101");
    }

    @Test
    void a_blank_number_is_absent_rather_than_wrong() {
        assertThat(FlightNumber.normalise(null)).isNull();
        assertThat(FlightNumber.normalise("  ")).isNull();
    }

    @Test
    void something_that_is_not_a_flight_number_is_refused() {
        assertThatThrownBy(() -> FlightNumber.normalise("tomorrow"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo("bad_flight_no"));
        // No letter, so no airline.
        assertThatThrownBy(() -> FlightNumber.normalise("122043")).isInstanceOf(ApiException.class);
    }
}
