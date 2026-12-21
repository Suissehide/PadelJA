-- PJA-86 : supervision du connecteur Ten'Up (coupure automatique ou manuelle, dernier passage)
CREATE TABLE "ConnectorState" (
    "source" "DataSource" NOT NULL,
    "cutAt" TIMESTAMP(3),
    "cutReason" TEXT,
    "cutBy" TEXT,
    "lastRunAt" TIMESTAMP(3),
    "lastRunEndedAt" TIMESTAMP(3),
    "lastRequests" INTEGER NOT NULL DEFAULT 0,
    "lastChecked" INTEGER NOT NULL DEFAULT 0,
    "lastFailed" INTEGER NOT NULL DEFAULT 0,
    "lastSaved" INTEGER NOT NULL DEFAULT 0,
    "lastFailures" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConnectorState_pkey" PRIMARY KEY ("source")
);
