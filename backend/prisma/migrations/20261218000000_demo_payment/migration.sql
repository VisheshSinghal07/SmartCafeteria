-- Marks orders "paid" through the demo UPI/card screen, where no money is taken.
ALTER TABLE "orders" ADD COLUMN "demo_payment" BOOLEAN NOT NULL DEFAULT false;
