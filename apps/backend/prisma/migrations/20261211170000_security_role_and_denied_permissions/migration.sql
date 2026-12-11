ALTER TYPE "staff_role" ADD VALUE IF NOT EXISTS 'security';
ALTER TABLE "user_roles" ADD COLUMN IF NOT EXISTS "denied_permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
