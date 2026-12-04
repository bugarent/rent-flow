-- Country-cabinet clones: child Partner rows linked to a parent login.
ALTER TABLE "Partner" ADD COLUMN IF NOT EXISTS "parentPartnerId" TEXT;
ALTER TABLE "Partner" ADD COLUMN IF NOT EXISTS "operationCountryIso2" TEXT;

CREATE INDEX IF NOT EXISTS "Partner_parentPartnerId_status_idx" ON "Partner"("parentPartnerId", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Partner_parentPartnerId_fkey'
  ) THEN
    ALTER TABLE "Partner"
      ADD CONSTRAINT "Partner_parentPartnerId_fkey"
      FOREIGN KEY ("parentPartnerId") REFERENCES "Partner"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
