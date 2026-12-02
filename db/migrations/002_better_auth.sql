-- Better Auth core tables + Kindo user profile fields for PostgreSQL
-- Compatible with Better Auth v1.x (Kysely / pg.Pool adapter)

CREATE TABLE IF NOT EXISTS "user" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  "image" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "role" text NOT NULL DEFAULT 'orang_tua',
  "firebaseUid" text,
  "sip" text,
  "province" text,
  "regency" text,
  "district" text,
  "village" text,
  "provinceCode" text,
  "regencyCode" text,
  "districtCode" text,
  "villageCode" text,
  "isVerified" boolean NOT NULL DEFAULT false,
  "status" text NOT NULL DEFAULT 'active'
);

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "role" text NOT NULL DEFAULT 'orang_tua';
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "firebaseUid" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "sip" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "province" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "regency" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "district" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "village" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "provinceCode" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "regencyCode" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "districtCode" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "villageCode" text;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "isVerified" boolean NOT NULL DEFAULT false;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'active';

CREATE UNIQUE INDEX IF NOT EXISTS "user_firebaseUid_idx"
  ON "user" ("firebaseUid")
  WHERE "firebaseUid" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "session" (
  "id" text PRIMARY KEY NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "token" text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" ("userId");

CREATE TABLE IF NOT EXISTS "account" (
  "id" text PRIMARY KEY NOT NULL,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" ("userId");

CREATE TABLE IF NOT EXISTS "verification" (
  "id" text PRIMARY KEY NOT NULL,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");

-- Grant runtime role permissions on Better Auth tables only (preserving least-privilege on knowledge tables)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rusdi_runtime') THEN
    GRANT USAGE ON SCHEMA public TO rusdi_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "user", "session", "account", "verification" TO rusdi_runtime;
  END IF;
END
$$;
