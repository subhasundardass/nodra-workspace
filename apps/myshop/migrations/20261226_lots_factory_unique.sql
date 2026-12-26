-- Replace global Lots.lot_no uniqueness with factory-scoped uniqueness.
-- Run this once before the next Nodra schema migration.
-- The Nodra migrator then creates uq_tab_lots_factory_lot_no from DocType metadata.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM tab_lots
    GROUP BY factory, lot_no
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot migrate Lots: duplicate (factory, lot_no) values exist. Resolve duplicates before retrying.';
  END IF;
END;
$;

-- Remove only the two known names used by the previous Nodra field-level
-- unique implementation (inline UNIQUE constraint and additive unique index).
ALTER TABLE tab_lots
  DROP CONSTRAINT IF EXISTS tab_lots_lot_no_key;

DROP INDEX IF EXISTS uq_tab_lots_lot_no;
