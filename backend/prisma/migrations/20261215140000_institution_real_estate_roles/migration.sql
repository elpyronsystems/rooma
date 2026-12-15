-- New provider account types.
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'institution';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'real_estate';
