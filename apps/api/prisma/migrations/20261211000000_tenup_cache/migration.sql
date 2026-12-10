-- CreateTable
CREATE TABLE "TenupPage" (
    "url" TEXT NOT NULL,
    "etag" TEXT,
    "lastModified" TEXT,
    "hash" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenupPage_pkey" PRIMARY KEY ("url")
);

