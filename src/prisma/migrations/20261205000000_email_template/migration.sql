-- CreateTable
CREATE TABLE "emailtemplate" (
    "key" VARCHAR(80) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "html" TEXT NOT NULL,
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "inlineImages" JSONB NOT NULL DEFAULT '[]',
    "revision" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "emailtemplate_pkey" PRIMARY KEY ("key")
);
