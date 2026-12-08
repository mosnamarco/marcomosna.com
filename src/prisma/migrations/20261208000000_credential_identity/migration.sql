-- Distinct setup tokens must not create two password accounts for one user.
-- A partial index leaves other provider account relationships unchanged.
-- Deliberately fail if historical duplicates exist: do not discard credentials.
CREATE UNIQUE INDEX "account_credential_user_key"
ON "account" ("userId") WHERE "providerId" = 'credential';
