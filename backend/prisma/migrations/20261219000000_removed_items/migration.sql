-- Dishes cancelled out of an order by the counter.
ALTER TABLE "orders" ADD COLUMN "removed_items" JSONB;
