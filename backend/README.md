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
- Sessions expire 15 minutes after login, even if the server restarts; expiry is enforced by the API and the frontend returns the user to login when the session expires. Logging in again creates a fresh session.
- `GET /api/v1/auth/me` returns the authenticated user without password data and the session `expires_at` timestamp.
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

## Inventory endpoints

- `GET /api/v1/inventory/movements` lists movements for the authenticated user's store. Optional filters: `product_id`, `movement_type`, `from`, `to`, `page`, and `page_size`; dates use `YYYY-MM-DD`.
- `POST /api/v1/inventory/adjustments` is Owner-only and accepts `product_id`, signed integer `quantity_change`, and a required `reason` (up to 255 characters). The product balance update and audit movement are committed in one database transaction. A resulting stock balance below zero or above the supported integer limit is rejected.

Movement list items include product and actor names, SKU, movement type, quantity change, reason/reference, and timestamp. The frontend Inventory page at `/inventory` shows these movements and exposes the adjustment form only to Owners.

## Sales endpoint

- `POST /api/v1/sales` accepts `{"payment_method":"cash|qris","items":[{"product_id":"...","quantity":1}]}`. Only Staff or Owners with an active session can use it; `store_id`, `user_id`, prices, line totals, and the grand total are never accepted from the request body.
- Products are validated as active and owned by the authenticated store, locked in deterministic product ID order with `SELECT ... FOR UPDATE`, and checked against current stock before any write.
- In one database transaction the API inserts `sales` and `sale_items` snapshots, decrements `products.stock_qty` with a conditional `stock_qty >= quantity` update, and records negative `stock_movements` rows with `movement_type = 'sale'` and `reference_id` set to the sale ID. Any failure rolls back the whole transaction.
- A successful response is `201` with `{"sale":{...}}`, including `invoice_number`, `total_amount` calculated by the backend, `payment_method`, `status`, `created_at`, and snapshot `items`. Insufficient stock returns `409 INSUFFICIENT_STOCK`; missing, archived, or other-store products return `404 NOT_FOUND`.
- `GET /api/v1/sales` lists sales for the authenticated user's store with optional `q` (invoice number), `status` (`completed` or `cancelled`), `from`, `to` (`YYYY-MM-DD`), `page`, and `page_size`. Responses contain `sales`, `page`, `page_size`, and `total`, ordered newest first.
- `GET /api/v1/sales/:id` returns one sale from the same store with its historical `sale_items` snapshots and cancellation metadata. Sales from another store return `404 NOT_FOUND`.
- `POST /api/v1/sales/:id/cancel` is Owner-only and accepts a required `reason` (up to 255 characters). In one transaction it locks the sale, requires status `completed`, locks and increments product stock, writes positive `sale_cancel` stock movements, and marks the sale `cancelled` with `cancelled_at`, `cancelled_by`, and `cancellation_reason`. A second cancellation returns `409 SALE_ALREADY_CANCELLED` without deleting the transaction or audit trail.

The frontend pages `/sales/history` and `/sales/:id` load the real sales list/detail API, show the historical item snapshots and cancellation metadata, and expose the cancellation form only to Owners.

### Timeout and retry strategy

`POST /api/v1/sales` is not yet idempotent and does not implement `Idempotency-Key`. The UI disables the submit button while a request is in flight and keeps the cart on failure so the user can see the error. When a request times out or the connection drops, the transaction outcome is unknown: do not automatically retry the request. Check the sales history for the invoice/reference first and only submit again after confirming the previous transaction was not saved. Implement idempotency keys at the API and a unique idempotency record in the database before relying on safe automatic retries in high-traffic use.
