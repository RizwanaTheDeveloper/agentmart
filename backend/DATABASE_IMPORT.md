# Local database backup

Verified on December 10, 2026: `AgentMart_DB.backup` is already restored to the local PostgreSQL database `agentmart_customer_backup_20261210_1796886457567`.

The ignored `backend/.env` and `frontend/seller/.env.local` both connect to this database. Prisma uses the `agentmart` schema. Keep connection credentials in these ignored environment files.

Verification confirmed a successful PostgreSQL connection and Prisma account queries. The database currently contains six accounts in `agentmart."User"`, five legacy accounts in `public."User"`, and five legacy properties in `public."Property"`. The current Prisma property table is empty. Legacy properties are preserved but are not automatically displayed by the current workspace APIs, which use separate storage tables.

The backup was produced by PostgreSQL 18.6 and restored on PostgreSQL 16.16 using compatible exported SQL. The archived restore SQL matches this backup after excluding the unsupported `transaction_timeout` setting, restore guard tokens, and blank lines. The source backup and existing database were preserved; verification did not repeat the import.

Start the account API from the repository root with `npm.cmd --prefix backend run start:dev`. Start the frontend with `npm.cmd run dev`. Restart existing processes after changing local environment settings.

## Browse the original populated tables

Run `npm.cmd --prefix backend run prisma:studio:backup` from the repository root, then open http://localhost:5555. This view uses `prisma/backup.schema.prisma` and selects the `public` schema in the same configured database. It shows the five original application tables: User (5 records), Property (5), SavedProperty (4), Enquiry (0), and Message (0), as verified on December 10, 2026. Enquiry and Message remain visible because they are related application tables.

This command changes only the Studio connection. Account authentication still uses the main Prisma schema in `agentmart`, and workspace APIs still use their existing storage tables. Viewing these records does not import them into the current application. Do not deploy migrations or replace the application Prisma Client using the backup view schema. Its separate generated-client output avoids overwriting the application client.

To browse all 32 application tables from both schemas together, run `npm.cmd --prefix backend run prisma:studio:all` instead. Stop any other Studio instance on port 5555 first. This uses the introspected `prisma/all-tables.schema.prisma`. Duplicate names have schema prefixes, such as `public_Property` (the original populated table) and `agentmart_Property` (the current account model schema). Prisma's internal migration-history tables are not displayed. This is a separate Studio view and does not modify the application's generated client or database configuration.
