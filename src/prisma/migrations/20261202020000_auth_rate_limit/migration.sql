CREATE TABLE "ratelimit" (
  "id" SERIAL NOT NULL,
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "lastRequest" BIGINT NOT NULL,
  CONSTRAINT "ratelimit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ratelimit_key_key" ON "ratelimit"("key");
