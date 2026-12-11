# Local PostgreSQL database

The supplied PostgreSQL custom-format backup is stored at `backend/backups/AgentMart_DB.backup`. It has not been restored in this checkout. Restore it only to a newly created, empty database; restoring into an existing database can overwrite or conflict with its contents.

With PostgreSQL client tools installed and a local server running, create an empty database and restore the archive (adjust the user, password, host, port, and database name for your setup):

```powershell
createdb --username postgres agentmart
pg_restore --verbose --no-owner --no-privileges --dbname "postgresql://postgres:password@localhost:5432/agentmart" backend/backups/AgentMart_DB.backup
```

Set the resulting connection URL as `DATABASE_URL` in both ignored local files:

- `backend/.env` for the Nest/Prisma account API.
- `frontend/seller/.env.local` for Seller workspace storage and its additive `seller_*` tables.

Use `frontend/seller/.env.example` as the Seller environment template. Keep credentials, `SESSION_SECRET`, and `DOCUMENT_KEY` local. Seller startup creates its workspace tables in the same PostgreSQL database without replacing account tables. The database archive has not been restored or validated from this checkout; `pg_restore` and a running PostgreSQL server are required.

Start the account API from the repository root with `npm.cmd --prefix backend run start:dev`. Start the frontend with `npm.cmd run dev`. Restart existing processes after changing local environment settings.

## Browse the original populated tables

Run `npm.cmd --prefix backend run prisma:studio:backup` from the repository root, then open http://localhost:5555. This view uses `prisma/backup.schema.prisma` and selects the `public` schema in the same configured database. It shows the five original application tables: User (5 records), Property (5), SavedProperty (4), Enquiry (0), and Message (0), as verified on December 10, 2026. Enquiry and Message remain visible because they are related application tables.

This command changes only the Studio connection. Account authentication still uses the main Prisma schema in `agentmart`, and workspace APIs still use their existing storage tables. Viewing these records does not import them into the current application. Do not deploy migrations or replace the application Prisma Client using the backup view schema. Its separate generated-client output avoids overwriting the application client.

Buyer discovery also reads published rows from `public."Property"` as read-only listings alongside seller workspace listings. The API maps the legacy columns to the Buyer listing shape at request time; it does not copy or modify the backup records. This keeps the restored dataset available without changing account authentication or seller workspace ownership.

To browse all 32 application tables from both schemas together, run `npm.cmd --prefix backend run prisma:studio:all` instead. Stop any other Studio instance on port 5555 first. This uses the introspected `prisma/all-tables.schema.prisma`. Duplicate names have schema prefixes, such as `public_Property` (the original populated table) and `agentmart_Property` (the current account model schema). Prisma's internal migration-history tables are not displayed. This is a separate Studio view and does not modify the application's generated client or database configuration.
