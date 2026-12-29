-- A trip is titled by where it goes ("Pune to Delhi"), so nothing in the row
-- says "parcel", and a text search has to match at least one word. Without
-- this, the plainest question there is - "parcel" - finds no trips at all.
--
-- The words are weighted D, the lowest: they get a trip into the results, and
-- a place name in the title still decides which trip comes first.

CREATE OR REPLACE FUNCTION listing_doc_vector() RETURNS trigger AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('simple', coalesce(NEW.title, '')), 'A') ||
        setweight(to_tsvector('simple', coalesce(array_to_string(NEW.tags, ' '), '')), 'B') ||
        setweight(to_tsvector('simple', coalesce(NEW.description, '')), 'C') ||
        setweight(to_tsvector('simple', coalesce(NEW.owner_name, '')), 'D') ||
        setweight(to_tsvector('simple', CASE WHEN NEW.kind = 'PARCEL_CARRY'
            THEN 'parcel parcels courier luggage baggage' ELSE '' END), 'D');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
