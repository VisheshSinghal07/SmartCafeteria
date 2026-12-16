ALTER TABLE "orders" ADD COLUMN "call_number" INTEGER;

CREATE UNIQUE INDEX "orders_active_call_number_key" ON "orders" ("call_number")
WHERE "call_number" IS NOT NULL AND "status" NOT IN ('COLLECTED', 'CANCELLED');
