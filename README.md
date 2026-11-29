# TradeFlow — Inventory & Operations Platform

> A multi-tenant inventory, procurement, and order-management SaaS for small wholesalers, distributors, and retailers.

TradeFlow tracks the workflow from purchase approval and warehouse receipt
through stock reservation, fulfillment, invoicing, and manual payment
recording. Inventory movements preserve a history of each stock change.

## Features

- Organizations, fixed roles, team invitations, and organization switching.
- Products, categories, units, customers, suppliers, and warehouses.
- Stock adjustments, warehouse transfers, and an append-only inventory ledger.
- Purchase approval and partial/full receiving.
- Sales reservation, partial/full fulfillment, and cancellation.
- Invoice PDFs, manual payments, reports, and background CSV exports.
- Operational notifications, audit history, and account/organization settings.

## Run locally

Install Docker Desktop with Docker Compose. Run these commands from the
repository root:

```powershell
Copy-Item .env.example .env
docker compose up -d --build
docker compose ps
```

On macOS/Linux, use `cp .env.example .env` for the first command. Keep an
existing `.env` if you have already configured the project. The API applies
versioned migrations when it starts. Initial image builds can take several minutes.

| Service                 | Local address                                                                   |
| ----------------------- | ------------------------------------------------------------------------------- |
| Web application         | [localhost:3000](http://localhost:3000)                                         |
| API explorer            | [localhost:8000/docs](http://localhost:8000/docs)                               |
| API readiness           | [localhost:8000/api/v1/health/ready](http://localhost:8000/api/v1/health/ready) |
| Development email inbox | [localhost:8025](http://localhost:8025)                                         |

Register an account and create an organization to become its Owner. There
are no built-in credentials or automatically seeded business records.
Invitations and password-reset emails arrive in the local email inbox.

Use `docker compose stop` to stop services while keeping data. Start them
again with `docker compose up -d`. PostgreSQL data persists in a named volume.

### Environment

| Variable            | Purpose                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD` | Local PostgreSQL password. Use URL-safe characters with the Compose connection URL.                 |
| `API_PORT`          | Host API port; defaults to `8000`.                                                                  |
| `WEB_ORIGIN`        | Browser origin; defaults to `http://localhost:3000` and must match the origin used to open the app. |

The web container connects to `http://api:8000`; API requests from the browser
use the web application's same-origin `/api/v1` proxy. PostgreSQL and Redis
are internal Compose services. The worker sends mail through Mailpit and
Celery Beat schedules alerts and cleanup. This configuration is for local
development; a public deployment needs HTTPS, secure session cookies,
separate secrets, backups, and a real email provider.

### Troubleshooting

- Inspect failures with `docker compose logs --tail=100 web api worker`.
- If port 8000 is occupied, set `API_PORT` in `.env`; the internal web-to-API address stays unchanged.
- If a request reports an origin error, open the exact address in `WEB_ORIGIN`.
- For missing emails, check Mailpit and the worker logs. Links expire and cannot be reused after acceptance or reset.
- Rebuild changed services with `docker compose up -d --build`.

## Product walkthrough

1. Register, create an organization in USD, and open the dashboard.
2. Create a unit such as **Each**, a product with a unique SKU, a supplier,
   a customer, and a warehouse.
3. Create a purchase order for **10 units at USD 5**. Submit it for approval,
   approve it, and receive the goods. Inventory should show 10 on hand.
4. Create and confirm a sales order for **4 units at USD 10** from the same
   warehouse. Inventory should show 10 on hand, 4 reserved, and 6 available.
5. Fulfill all 4 units. Inventory should show 6 on hand, 0 reserved, and 6 available.
6. Issue the invoice, download its PDF, and record a manual payment of USD 40.
   The invoice should become Paid. Review reports and audit history.
7. Invite another user, open the invitation from Mailpit, and verify the
   permitted actions for their role. Try a password reset through the same inbox.

Inventory operations support partial batches. Critical writes use idempotency
keys so retrying the same request does not duplicate business effects.

## Project structure

```text
apps/web/
  src/app/             Next.js routes, layouts, loading boundaries, page styles
  src/components/
    auth/              Authentication forms and layout
    landing/           Public page sections, previews, and section styles
    products/, team/   Feature components (other domains follow the same pattern)
    shared/            Workspace shell, permission states, selectors, skeletons
    ui/                shadcn/ui primitives
  src/lib/             Typed data shapes and server/client helpers
  tests/browser/       Deterministic browser and accessibility regressions
  tests/fixtures/      Isolated HTTP fixtures for the browser suite
  tests/live/          Real API/database browser workflows
apps/api/
  app/*.py             HTTP route adapters and shared infrastructure
  app/schemas/         Pydantic request/response schemas by domain
  app/services/        Domain operations, tenant-scoped queries, transactions
  migrations/          Versioned PostgreSQL migrations
  tests/               API and PostgreSQL integration tests
compose.yaml           Local application stack
compose.test.yaml      Isolated API test stack
```

The backend is a modular monolith. PostgreSQL owns business state; Redis
serves background jobs and rate limiting. Permission checks, tenant scoping,
validation, audit records, and inventory consistency are enforced server-side.
Route adapters retain the HTTP contract while services own operations.

## Checks and tests

For frontend development, install Node.js 24 and run from `apps/web`:

```powershell
npm ci
npm run format:check
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite starts its own production web server and fixture API on
ports 3100 and 8109. It checks forms, permissions, responsive layouts, menus,
dropdown scrolling/keyboard behavior, loading skeletons, and WCAG A/AA rules
with axe. Its HTTP fixtures do not write to the application database.

To exercise the running Docker application with real persistence:

```powershell
npm run test:e2e:live
```

Run live tests against a disposable local instance. They create uniquely named
accounts and organizations and leave those records available for inspection.
They cover registration/onboarding, purchase-to-invoice processing, stock
reconciliation, and cross-organization access denial. `E2E_BASE_URL` can select
another local test instance; it defaults to `http://localhost:3000`.

Run the full API suite from the repository root:

```powershell
docker compose -f compose.test.yaml -p tradeflow-test up --build --abort-on-container-exit --exit-code-from api-tests
docker compose -f compose.test.yaml -p tradeflow-test down -v
```

This creates a separate PostgreSQL/Redis environment, applies migrations,
and runs all API tests. The cleanup command removes only that test stack's
containers and volumes. Plain local Pytest runs skip database tests unless
`INVENTORY_TEST_DATABASE_URL` points to a migrated PostgreSQL test database.

For local Python work, install Python 3.13 and uv, then run from `apps/api`:

```powershell
uv sync --locked
uv run black --check .
uv run ruff check .
uv run pytest -q
```

Automated accessibility checks supplement manual keyboard and screen-reader
review. Performance/load testing and public demo deployment remain separate
release work; this repository does not yet establish a production performance baseline.
