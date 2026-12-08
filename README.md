# TradeFlow

Inventory and order management for small wholesalers, distributors, and retailers.
Track purchases, warehouse stock, sales, fulfillment, invoices, and payments
across isolated organizations.

## Features

- Organizations, role-based permissions, team invitations, and audit history
- Products, customers, suppliers, and warehouses
- Stock adjustments, transfers, reservations, and an append-only inventory ledger
- Purchase approvals, partial receipts, sales fulfillment, and cancellation
- Invoice PDFs, manual payments, reports, and CSV exports
- Operational notifications and account/organization settings

## Stack

Next.js, TypeScript, Tailwind CSS, and shadcn/ui on the frontend; FastAPI,
SQLAlchemy, and PostgreSQL on the backend. Redis provides authentication rate
limiting. PostgreSQL stores durable jobs; QStash delivers and schedules them.

```text
apps/web/              Frontend routes, feature components, and browser tests
apps/api/app/          API routes, schemas, services, and job processing
apps/api/migrations/   Database migrations
apps/api/tests/        API, database, and load tests
compose.yaml          Local application and optional load tests
compose.test.yaml     Isolated API test environment
```

## Local setup

Requires Docker with Docker Compose. From the repository root:

```powershell
Copy-Item .env.example .env
docker compose up -d --build
```

Keep an existing `.env` instead of overwriting it. On macOS/Linux, use
`cp .env.example .env`. Migrations run automatically when the API starts.

| Service           | Address                                           |
| ----------------- | ------------------------------------------------- |
| Application       | [localhost:3000](http://localhost:3000)           |
| API documentation | [localhost:8000/docs](http://localhost:8000/docs) |
| Email inbox       | [localhost:8025](http://localhost:8025)           |

Register and create an organization to become its Owner. There are no default
login credentials. Mailpit captures local invitations and password-reset emails.

Use `docker compose stop` to stop the app while preserving data. Inspect problems
with `docker compose logs --tail=100 web api worker`. Open the app at the exact
`WEB_ORIGIN` in `.env`; change `API_PORT` if port 8000 is occupied.

### Sample data

Set `DEMO_EMAIL` and `DEMO_PASSWORD` in `.env`; use a private password of
12–128 characters. Use a dedicated demo email: the seed registers the account
if needed, and an existing account must have no organizations before its first
seed. Run these commands from the repository root with the local app running.
Keep the values unquoted in `.env`; the commands below read them literally.

In PowerShell:

```powershell
Get-Content .env | ForEach-Object {
  $pair = $_ -split '=', 2
  if ($pair.Count -eq 2 -and $pair[0] -in @('DEMO_EMAIL', 'DEMO_PASSWORD')) {
    [Environment]::SetEnvironmentVariable($pair[0], $pair[1], 'Process')
  }
}
docker compose exec -T -e DEMO_EMAIL -e DEMO_PASSWORD api python -m app.seed_demo
```

In macOS/Linux Bash:

```bash
while IFS='=' read -r key value; do
  case "$key" in
    DEMO_EMAIL|DEMO_PASSWORD) export "$key=$value" ;;
  esac
done < .env
docker compose exec -T -e DEMO_EMAIL -e DEMO_PASSWORD api python -m app.seed_demo
```

The seed creates a labeled USD demo organization with products, contacts,
warehouses, orders, invoices, and payments. Completed seeds can be rerun without
duplicating records; interrupted seeds require inspection before retrying.

## Walkthrough

Sign in as the Owner of a USD organization. Use a new product with zero stock
and no other orders or stock changes during this walkthrough.

1. Create a unit, product, supplier, customer, and warehouse.
2. Create a purchase order for 10 units at USD 5 each. Save the draft, submit
   it for approval, approve it, and receive all 10 units into the warehouse.
3. Confirm a sales order for 4 units at USD 10, then fulfill it.
4. Issue the USD 40 invoice, download its PDF, and record payment.
5. Verify 6 units remain on hand, none are reserved, and the invoice is Paid.

## Development and tests

Frontend checks require Node.js 24. Run from `apps/web`:

```sh
npm ci
npm run format:check
npm run lint
npm run typecheck
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
npm run test:e2e:live
```

Browser regressions use isolated fixtures. Live tests use the running app at
`localhost:3000` and create sample records; use a disposable instance.

Run all API/database tests from the repository root:

```sh
docker compose -f compose.test.yaml -p tradeflow-test up --build --abort-on-container-exit --exit-code-from api-tests
docker compose -f compose.test.yaml -p tradeflow-test down -v
```

For Python development, use Python 3.13 and uv from `apps/api`:

```sh
uv sync --locked
uv run black --check .
uv run ruff check .
uv run pytest -q
```

Local Pytest skips database tests unless `INVENTORY_TEST_DATABASE_URL` points to
a migrated, disposable PostgreSQL test database. When enabling those tests,
also set `JOB_ENCRYPTION_KEY` in the shell running Pytest to a valid Fernet key;
export and notification tests enqueue encrypted jobs. Generate a test key with
`uv run python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`
from `apps/api`. The Compose test environment supplies both variables and runs
migrations automatically.

For load tests against the seeded local app, run from the repository root:

```powershell
New-Item -ItemType Directory -Force test-results/load
docker compose --profile load run --rm --no-deps k6
docker compose --profile load run --rm --no-deps k6 run /scripts/concurrency.js
```

In macOS/Linux Bash, use `mkdir -p test-results/load` instead of `New-Item`,
then run the same Docker commands.

The read baseline requires p95 below 500 ms and zero failed reads. Credentials,
generated results, screenshots, and traces stay ignored; test source stays in Git.

### GitHub Actions

The `Checks` workflow runs on pushes and pull requests to `main`, and can be run
manually from GitHub's Actions tab. It checks Python formatting/lint and the full
API/PostgreSQL suite, frontend formatting/lint/types/build, Chromium/Firefox/WebKit
regressions and accessibility, and live security/business workflows against
disposable Compose services with Mailpit. It uses the example local configuration
and needs no deployment secrets or external email account.

Checks use a standard Ubuntu runner, cancel superseded runs, and stop after 25
minutes. They do not upload artifacts or use dependency caches. Standard runners
are [free for public repositories](https://docs.github.com/en/actions/concepts/billing-and-usage).
For a private repository, stay within the account's included free minutes and
keep paid Actions usage disabled; do not enable usage billing or larger runners.
Hosted workflow verification remains pending. Confirm a successful `Checks` run
for the deployed commit in GitHub Actions before marking it verified.

### Low-stock alerts

Stock adjustments, transfers, receipts, sales reservations, fulfillment, cancellation,
and threshold edits check affected products immediately in the same transaction.
Available stock strictly below its threshold produces one alert per shortage;
recovery to or above the threshold allows a later shortage to alert again.
Permissions and preferences control recipients and optional email. Email delivery
uses durable jobs. The maintenance scan remains a fallback for missed checks.

## Deployment

**Status:** durable jobs, Brevo HTTPS email, event-driven low-stock checks, and
GitHub Actions configuration are implemented. Real-provider email delivery,
the first hosted Actions run, and deployment verification remain pending.
Free tiers have usage limits and cold-start delays.

Use the root `.env.example` as the configuration reference. Set secrets only in
the appropriate provider dashboard; never commit populated environment files.

| Provider            | Setup                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Vercel              | Next.js, root `apps/web`, Node 24. Set `API_INTERNAL_URL` to the HTTPS Render origin before building.             |
| Render Free         | Docker web service, root `apps/api`. Set backend variables and health path `/api/v1/health/ready`.                |
| Neon Free           | Direct PostgreSQL URL with `postgresql+psycopg://` and the original SSL parameters.                               |
| Upstash Redis Free  | TLS `rediss://` URL for `REDIS_URL`.                                                                              |
| Upstash QStash Free | Set `JOB_TRANSPORT=qstash`, token, signing keys, and `JOB_CALLBACK_ORIGIN` to the direct HTTPS Render origin.     |
| Brevo Free          | HTTPS email API. Set `MAIL_TRANSPORT=brevo`, `BREVO_API_KEY`, and `MAIL_FROM` to a verified sender email address. |

For one Render API instance, leave Render's **Docker Command** override empty.
The image's default command applies migrations, then starts Uvicorn on Render's
`PORT` (or port 8000 locally). If migrations fail, the API does not start.
Remove any previously configured Docker Command override before redeploying.

Set Render's `WEB_ORIGIN` to the stable Vercel production origin and
`SESSION_COOKIE_SECURE=true`. Browser API requests stay on Vercel's `/api/v1`
proxy. Redeploy Vercel after changing `API_INTERNAL_URL`. Custom web domains are optional.

Generate a private production `JOB_ENCRYPTION_KEY` using the running local API
container, then store it in Render's environment and retain it while jobs are pending.
From the repository root:

```sh
docker compose exec -T api python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Create one signed QStash POST schedule for
`https://YOUR-API.onrender.com/api/v1/jobs/maintenance`, body `{}`, cron
`*/15 * * * *` (UTC). This handles recovery, cleanup, and fallback stock checks.
Stock-changing requests check their affected thresholds immediately. Include
scheduled deliveries and retries in the free message budget.
Local development uses the Compose job runner and Mailpit instead.

### Email on the free deployment

Use Brevo's HTTPS API on Render Free, which blocks standard SMTP ports.
The [Brevo Free plan](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans)
includes transactional email and 300 sends per day, with no credit card required.
Remain on Free; do not activate paid trials, add-ons, extra credits, or usage billing.
All account email shares the daily quota; unused sends do not carry over.

1. Create a Brevo Free account and confirm transactional sending is active.
   If activation is pending, request it through Brevo support; see
   [transactional activation](https://help.brevo.com/hc/en-us/articles/115000188150-Troubleshooting-Issues-with-Brevo-SMTP).
2. [Add a sender](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email)
   named TradeFlow using an email inbox you control, and enter its verification code.
   No domain purchase is part of this setup. Brevo documents a
   [temporary replacement address for free mailbox senders](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders),
   including transactional email. This is a stopgap, not a guarantee of approval
   or inbox delivery; recipients may see a Brevo address. If your account requires
   a custom domain or paid plan, stop and leave hosted email unverified.
3. Generate a Brevo API key (not an SMTP password). In Render's environment,
   set `MAIL_TRANSPORT=brevo`, `BREVO_API_KEY`, and `MAIL_FROM` to the exact verified
   bare email address. Keep the key private. No SMTP variables are needed.
4. After deployment, send an invitation to a consenting test recipient and request
   a password reset. Check Brevo's transactional logs and the recipient's inbox/spam
   folder, then verify each link works once and reset revokes existing sessions.
   Test optional notification email with preferences enabled and disabled.

Mail is sent as plain text through the
[transactional endpoint](https://developers.brevo.com/reference/send-transac-email).
API acceptance does not confirm inbox delivery. Provider failures use existing
bounded job/notification retries without logging credentials, response bodies,
or private links. A timeout after provider acceptance can still produce duplicate
email on retry; exactly-once external delivery is not guaranteed. Quota failures
can exhaust retries, so keep demo usage below the free allowance and inspect failures.
Resend requires a verified domain to send beyond its
[own-account testing restriction](https://resend.com/docs/api-reference/errors),
so it is not used for this no-domain-purchase setup.

Local Compose explicitly uses `MAIL_TRANSPORT=smtp` and Mailpit for the API and
worker. Keep local `.env` intact; production settings belong in Render's dashboard.
Real Brevo sender approval and inbox delivery remain unverified until the hosted checks pass.

### Hosted verification

Before deploying, back up Neon and verify restoration to a separate branch.
Test hosted authentication, tenant isolation, the walkthrough, real email,
exports, job recovery, accessibility, and performance. Set `E2E_BASE_URL` to the
Vercel origin and `E2E_SKIP_MAILPIT=1` for hosted live tests; verify real inbox
delivery separately. Retain the previous release; code rollback does not undo
database migrations. Drain any old Celery queue before switching job systems.
