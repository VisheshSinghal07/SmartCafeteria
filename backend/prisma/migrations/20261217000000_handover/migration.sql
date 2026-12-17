-- Additive only: older copies of the app keep working against this database.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'HANDOVER';

ALTER TABLE "order_items" ADD COLUMN "ready_at" TIMESTAMP(3);
ALTER TABLE "order_items" ADD COLUMN "handed_over_at" TIMESTAMP(3);
