CREATE TABLE "sitesettings" (
    "id" INTEGER NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "imageAlt" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "sitesettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sitesettings_singleton" CHECK ("id" = 1),
    CONSTRAINT "sitesettings_revision_positive" CHECK ("revision" > 0)
);

CREATE TABLE "project" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "contribution" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "imageAlt" TEXT NOT NULL,
    "linkLabel" TEXT NOT NULL,
    "linkUrl" TEXT NOT NULL,
    "technologies" JSONB NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "project_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_position_nonnegative" CHECK ("position" >= 0),
    CONSTRAINT "project_technologies_array" CHECK (jsonb_typeof("technologies") = 'array')
);

CREATE INDEX "project_position_idx" ON "project"("position");
