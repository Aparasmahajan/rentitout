package io.radius.common.support;

import io.radius.common.web.ApiException;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * One spelling for a flight number. "6E 2043", "6e-2043" and "6E2043" are the
 * same aeroplane, and excess luggage is only allowed between two people on the
 * same aeroplane, so listing-service (which stores the trip) and
 * booking-service (which compares against it) have to agree on the spelling.
 */
public final class FlightNumber {

    /** Airline code (two characters with at least one letter, or three letters), number, optional suffix. */
    private static final Pattern SHAPE =
            Pattern.compile("([A-Z][A-Z0-9]|[0-9][A-Z]|[A-Z]{3})0*([1-9][0-9]{0,3})([A-Z]?)");

    private FlightNumber() {}

    /** Null for a blank input, because most trips are not flights. Throws on anything that is not a flight number. */
    public static String normalise(String raw) {
        if (raw == null || raw.isBlank()) return null;
        Matcher m = SHAPE.matcher(raw.toUpperCase(Locale.ROOT).replaceAll("[\\s-]", ""));
        if (!m.matches()) {
            throw ApiException.badRequest("bad_flight_no",
                    "That does not look like a flight number. Try something like 6E 2043");
        }
        return m.group(1) + m.group(2) + m.group(3);
    }
}
