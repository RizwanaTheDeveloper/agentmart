-- The server also creates this table when it is first needed, so it may already exist.
CREATE TABLE IF NOT EXISTS "UnverifiedEmail" (
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UnverifiedEmail_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "UnverifiedEmail_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
