CREATE TYPE "OrderSource" AS ENUM ('ONLINE', 'COUNTER');
CREATE TYPE "CounterPaymentMethod" AS ENUM ('CASH', 'UPI', 'CARD');

ALTER TABLE "orders"
  ALTER COLUMN "user_id" DROP NOT NULL,
  ADD COLUMN "source" "OrderSource" NOT NULL DEFAULT 'ONLINE',
  ADD COLUMN "payment_method" "CounterPaymentMethod";
