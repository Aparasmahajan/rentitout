-- Parcels: someone already making a journey carries a neighbour's parcel, or a
-- fellow passenger's excess luggage.
--
-- The trip is an ordinary listing (kind PARCEL_CARRY): it has an owner, a rate,
-- a point it leaves from, and it is found through the same feed and search.
-- What a ladder does not have is a date, a destination and a weight limit.
-- Those live here, one row per trip, rather than as six columns that would be
-- null on every other kind.

CREATE TABLE listing_trip (
    listing_id   uuid PRIMARY KEY REFERENCES listing (id) ON DELETE CASCADE,
    travel_date  date NOT NULL,
    -- Free text on purpose. "Kempegowda Airport", "Mumbai" and "Indiranagar"
    -- are all destinations, and a trip across town counts as much as a flight.
    from_label   text NOT NULL,
    to_label     text NOT NULL,
    mode         text NOT NULL
                 CHECK (mode IN ('FLIGHT', 'TRAIN', 'BUS', 'CAR', 'TWO_WHEELER', 'OTHER')),
    -- Normalised by common/support/FlightNumber, so equality means same flight.
    flight_no    text,
    -- Grams, not kilos: half a kilo is the case this exists for, and a whole
    -- number of grams never needs rounding.
    spare_grams  int  NOT NULL CHECK (spare_grams > 0),
    CONSTRAINT listing_trip_flight_no CHECK ((mode = 'FLIGHT') = (flight_no IS NOT NULL))
);

-- "Who else is on my flight today" at the check-in desk.
CREATE INDEX listing_trip_flight_idx ON listing_trip (flight_no, travel_date) WHERE flight_no IS NOT NULL;
-- The sweep that takes departed trips down.
CREATE INDEX listing_trip_date_idx   ON listing_trip (travel_date);
