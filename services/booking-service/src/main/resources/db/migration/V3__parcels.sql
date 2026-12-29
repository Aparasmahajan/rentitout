-- Parcels: what is being carried on a trip, declared by the person sending it.
--
-- A parcel is a booking request on a PARCEL_CARRY listing, so the state
-- machine, the audit trail, the breakdown and the chat are the ones that
-- already exist. This table holds only what a booked ladder does not have: a
-- declaration, a weight, a picture and somebody waiting at the other end.
--
-- Written once, when the request is sent, and never updated. The traveller
-- accepts what they were shown, and a dispute needs the same words and the
-- same picture.

CREATE TABLE parcel (
    request_id           uuid PRIMARY KEY REFERENCES booking_request (id) ON DELETE CASCADE,
    -- PARCEL          handed over here, collected by a receiver at the far end
    -- EXCESS_LUGGAGE  over the airline's limit; sender and traveller are on the
    --                 same flight and the sender takes it back at arrivals
    purpose              text        NOT NULL CHECK (purpose IN ('PARCEL', 'EXCESS_LUGGAGE')),
    contents             text        NOT NULL,
    weight_grams         int         NOT NULL CHECK (weight_grams > 0),
    -- In the currency of the booking_request row it belongs to.
    declared_value_minor bigint      NOT NULL CHECK (declared_value_minor >= 0),
    -- NOT NULL is the rule: a parcel nobody has photographed wrapped cannot be
    -- offered to a traveller, whatever a client forgets to check.
    wrapped_photo_key    text        NOT NULL,
    -- The journey as it stood when the parcel was sent. The listing comes down
    -- once the trip has left, and this has to outlive it.
    from_label           text        NOT NULL,
    to_label             text        NOT NULL,
    mode                 text        NOT NULL,
    flight_no            text,
    receiver_name        text,
    receiver_phone       text,
    -- When the sender declared the contents and that nothing in it is prohibited.
    declared_at          timestamptz NOT NULL,
    CONSTRAINT parcel_has_receiver CHECK (
        purpose = 'EXCESS_LUGGAGE' OR (receiver_name IS NOT NULL AND receiver_phone IS NOT NULL)),
    CONSTRAINT parcel_excess_is_a_flight CHECK (purpose = 'PARCEL' OR flight_no IS NOT NULL)
);

-- The code that ends a delivery. The traveller says they have delivered, the
-- sender gets the code, and only the traveller typing it in completes the
-- request, which is what pays them. Beside the parcel rather than in it,
-- because the parcel row is never updated and this one is.
CREATE TABLE parcel_delivery (
    request_id uuid PRIMARY KEY REFERENCES parcel (request_id) ON DELETE CASCADE,
    code       text        NOT NULL,
    -- When the traveller said it was delivered.
    claimed_at timestamptz NOT NULL,
    -- Tries at the current code. A six-digit code is only as good as its limit.
    attempts   int         NOT NULL DEFAULT 0
);
