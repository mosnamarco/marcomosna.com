CREATE TABLE "inquiryratelimit" (
  "id" SERIAL NOT NULL,
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "lastRequest" BIGINT NOT NULL,
  CONSTRAINT "inquiryratelimit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inquiryratelimit_count_positive" CHECK ("count" > 0)
);
CREATE UNIQUE INDEX "inquiryratelimit_key_key" ON "inquiryratelimit"("key");
CREATE INDEX "inquiryratelimit_lastRequest_idx" ON "inquiryratelimit"("lastRequest");
