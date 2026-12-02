CREATE TABLE "loginratelimit" (
  "id" SERIAL NOT NULL,
  "key" TEXT NOT NULL,
  "count" INTEGER NOT NULL,
  "lastRequest" BIGINT NOT NULL,
  CONSTRAINT "loginratelimit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "loginratelimit_key_key" ON "loginratelimit"("key");

INSERT INTO "loginratelimit" ("key", "count", "lastRequest")
SELECT "key", "count", "lastRequest" FROM "ratelimit"
WHERE "key" LIKE 'admin-login:%';
