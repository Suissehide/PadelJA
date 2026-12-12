-- Abonnement Club Pro par Stripe Billing : le Club Pro posé à la main jusqu'ici devient « offert »
ALTER TABLE "Club" ADD COLUMN "proManual" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "stripeCustomerId" TEXT,
ADD COLUMN "stripeSubscriptionId" TEXT,
ADD COLUMN "proStatus" TEXT,
ADD COLUMN "proPeriodEnd" TIMESTAMP(3),
ADD COLUMN "proCancelAt" TIMESTAMP(3);

UPDATE "Club" SET "proManual" = "pro";

CREATE UNIQUE INDEX "Club_stripeCustomerId_key" ON "Club"("stripeCustomerId");
CREATE UNIQUE INDEX "Club_stripeSubscriptionId_key" ON "Club"("stripeSubscriptionId");
