-- Speed up homepage airport popularity (groupBy pickupAirportId)
-- and occupancy snapshot filters (status + bufferEndsAt).
CREATE INDEX IF NOT EXISTS "Booking_pickupAirportId_idx" ON "Booking"("pickupAirportId");
CREATE INDEX IF NOT EXISTS "Booking_status_bufferEndsAt_idx" ON "Booking"("status", "bufferEndsAt");
