-- Caisse : états des paiements changés à la main (offert, annulé) et litige perdu côté Stripe
ALTER TYPE "PaymentMethod" ADD VALUE 'WAIVED';
ALTER TYPE "PaymentStatus" ADD VALUE 'DISPUTE_LOST';
ALTER TYPE "PaymentStatus" ADD VALUE 'CANCELLED';
ALTER TABLE "Payment" ADD COLUMN "note" TEXT;
