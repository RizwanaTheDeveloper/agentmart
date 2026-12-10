# Local database backup

Verified on December 10, 2026: `AgentMart_DB.backup` is already restored to the local PostgreSQL database `agentmart_customer_backup_20261210_1796886457567`.

The ignored `backend/.env` and `frontend/seller/.env.local` both connect to this database. Prisma uses the `agentmart` schema. Keep connection credentials in these ignored environment files.

Verification confirmed a successful PostgreSQL connection and Prisma account queries. The database currently contains six accounts in `agentmart."User"`, five legacy accounts in `public."User"`, and five legacy properties in `public."Property"`. The current Prisma property table is empty. Legacy properties are preserved but are not automatically displayed by the current workspace APIs, which use separate storage tables.

The backup was produced by PostgreSQL 18.6 and restored on PostgreSQL 16.16 using compatible exported SQL. The archived restore SQL matches this backup after excluding the unsupported `transaction_timeout` setting, restore guard tokens, and blank lines. The source backup and existing database were preserved; verification did not repeat the import.

Start the account API from the repository root with `npm.cmd --prefix backend run start:dev`. Start the frontend with `npm.cmd run dev`. Restart existing processes after changing local environment settings.
