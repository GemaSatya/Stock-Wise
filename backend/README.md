# Backend

## Local setup

Run commands from the `backend` directory. Configure these environment variables in `backend/.env` or in the process environment:

| Variable | Required | Default | Description |
|---|---:|---|---|
| `DB_HOST` | Yes | — | MySQL/MariaDB host |
| `DB_PORT` | Yes | — | MySQL/MariaDB TCP port |
| `DB_NAME` | Yes | — | Database name; must match the applied schema |
| `DB_USER` | Yes | — | Database user |
| `DB_PASSWORD` | No | empty | Database password |
| `APP_ENV` | No | `development` | Use `production` to enable secure session cookies and require an HTTPS frontend origin |
| `PORT` | No | `8080` | HTTP server port |
| `FRONTEND_ORIGIN` | No | `http://localhost:5173` | Exact frontend origin allowed by CORS and unsafe-request origin checks |

Apply the database migrations before starting the API. See [migrations/README.md](migrations/README.md). The API does not run schema migrations automatically at startup.

Start the API:

```powershell
go run .
```

The server provides `GET /health` for process health and `GET /ready` for database readiness.

## Authentication endpoints

- `GET /api/v1/auth/setup` reports whether the first Owner account still needs to be created.
- `POST /api/v1/auth/setup` creates the store and first Owner only while the `users` table is empty. Concurrent setup requests are serialized.
- `POST /api/v1/auth/login` accepts `{"email":"...","password":"..."}` and sets an HttpOnly, SameSite=Lax session cookie after verifying the active user.
- `POST /api/v1/auth/logout` deletes the server-side session and clears the cookie.
- `GET /api/v1/auth/me` returns the authenticated user without password data.
- `GET /api/v1/auth/users` lists users for the authenticated Owner's store.
- `POST /api/v1/auth/users` creates an active Staff account for the authenticated Owner's store.

In production the cookie uses `Secure` and `SameSite=None` to support a frontend and API on different sites; non-GET browser requests must include the exact configured frontend `Origin`. In development the cookie uses SameSite=Lax.

Apply both the initial schema and session migrations before using authentication. Open the frontend at `http://localhost:5173`; when the database has no users, the login page offers one-time creation of the store's first Owner. Afterward, only an authenticated Owner can add Staff accounts from **Kelola Staff**. Passwords are stored as bcrypt hashes.

## Product endpoints

- `GET /api/v1/products` lists active products for the signed-in user's store. It supports `q`, `category`, `stock_status`, `page`, and `page_size`.
- `GET /api/v1/products/:id` returns a product only from the signed-in user's store.
- `POST /api/v1/products` creates a product; Owner only. A positive opening stock is recorded in `stock_movements` in the same transaction.
- `PATCH /api/v1/products/:id` updates SKU, name, category, prices, or minimum stock; Owner only. Stock quantity is changed through inventory, not this endpoint.
- `POST /api/v1/products/:id/archive` soft-archives a product; Owner only.

List responses contain `products`, store-specific `categories`, `page`, `page_size`, and `total`. API errors use the `{"error":{"code":"...","message":"..."}}` envelope.
