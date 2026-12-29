-- A settled payment says the payer's money arrived. It does not say the job was
-- done, and until now that was enough to pay it out: a parcel nobody delivered,
-- or a booking cancelled after payment, would have been in the next payout.
--
-- completed_at is set when the request completes, and a payout only counts rows
-- that have it. Existing rows stay NULL and so unpaid, which is the safe way to
-- be wrong: this service never recorded which of them were completed.

ALTER TABLE payment ADD COLUMN completed_at timestamptz;
