# Applying database migrations

The existing `migration.sql` creates the initial MySQL/MariaDB schema and selects the `pos_db` database. Apply it only when setting up a new database; do not rerun it as a substitute for later migrations.

The authentication session table is an additive migration. Keep the existing schema migration unchanged and apply the session migration after it.

From the MySQL client, run these commands from the `backend` directory:

```sql
SOURCE migrations/migration.sql;
USE pos_db;
SOURCE migrations/000002_sessions.up.sql;
```

Set `DB_NAME` in the backend environment to the same database selected by the initial migration. Back up the database before applying migrations to an environment containing important data.

To roll back only the session migration:

```sql
USE pos_db;
SOURCE migrations/000002_sessions.down.sql;
```

Rolling back removes stored sessions and signs all users out. Do not roll back the initial schema migration against a database containing application data.
