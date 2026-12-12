-- The budgets wiki-formant's sharedRateLimit holds for every instance at once:
-- wallet and passkey challenges, per caller network.

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "tat" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "RateLimit_tat_idx" ON "RateLimit"("tat");
