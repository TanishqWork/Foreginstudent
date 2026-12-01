# Depth: Statement Studio API

FastAPI + SQLAlchemy + Supabase-hosted PostgreSQL and Supabase Auth.
`Surface` is the React frontend; `Depth` owns the server-side authentication gateway,
application authorization, cookies, and persistence. Supabase Auth manages passwords,
provider identities, and token issuance.

Run FastAPI directly from this `Depth` directory using Python 3.11 or newer and `uv`.
See the root README for service URLs, Supabase setup, and frontend startup.
For a fresh checkout, copy `.env.example` to the ignored `.env` file and replace its
database URL, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and server-only
`SUPABASE_SECRET_KEY` placeholders. Keep the optional OpenAI API key here too.
The old application `JWT_SECRET` is not used after the Supabase Auth cutover.
`start.ps1` applies Alembic migrations before starting the API from its existing
virtual environment; the explicit commands are shown below.

## Structure and responsibilities

```text
src/depth/
  main.py                 App factory, middleware registration, lifecycle, route wiring
  dependencies.py         Request-scoped dependency construction
  core/
    config.py             Environment settings and session constants
    exceptions.py         Domain errors without HTTP dependencies
    handlers.py           Domain/database/validation errors mapped to HTTP responses
    middleware.py         Origin checks and private-response cache headers
  database/
    base.py               Declarative base and timestamp helper
    session.py            Engine/session factory and request-scoped database sessions
  models/
    user.py               SQLAlchemy user model
    auth_session.py       SQLAlchemy session model
    auth_rate_limit.py    SQLAlchemy request counter model
  schemas/
    auth.py               Login request and public account/session responses
    health.py             Health response contracts
  integrations/
    llm.py                Async text generation through OpenAI's Responses API
    stripe_checkout.py    Stripe Checkout sessions and webhook signature checks
    email.py              SMTP email (Hostinger): plain text plus optional HTML alternative
    supabase_auth.py      Server-side Supabase Auth API integration
  security/
    tokens.py             Provider-token and session security helpers
  repositories/           Database queries only: users, sessions, counters, readiness
  services/               Account/session rules, transaction boundaries, rate limits
  controllers/            HTTP input/output, cookies, public response serialization
  routes/                 Endpoint declarations delegating to controllers
migrations/               Versioned database schema changes
tests/                    Mocked LLM unit tests and isolated PostgreSQL tests
scripts/migrate_auth_users.py  Legacy-account import through Supabase Admin API
scripts/send_test_email.py     Send a test email (or, with --samples, both human review designs)
start.ps1                 Migration and FastAPI startup script
.env                      Ignored local secrets
.env.example              Environment template
```

The request path is **route → controller → service → repository**. Security helpers
are reused by services. Routes and controllers contain no SQL; services, repositories,
and security helpers have no FastAPI request/response or HTTP exception dependencies.
Models, request/response schemas, settings, and database setup live in separate packages.

## Routes

| Method | Route | Behavior |
| --- | --- | --- |
| GET | `/api/health` | API liveness; independent of database availability |
| GET | `/api/health/ready` | Database readiness; returns 503 when unavailable |
| POST | `/api/auth/login` | Email/password signup or login through Supabase Auth; returns a session or `confirmation_required` |
| GET | `/api/auth/google` | Starts Google OAuth through Supabase with a browser-bound PKCE verifier |
| GET | `/api/auth/google/callback` | Exchanges the Google code server-side and creates the same cookie session |
| GET | `/api/auth/me` | Returns `{ "user": { "id", "email", "created_at" }, "expires_at" }`, or 401 |
| POST | `/api/auth/logout` | Revokes the current session and clears its cookie; returns 204 |
| POST | `/api/auth/forgot-password` | Requests a provider recovery email and returns a generic message |
| GET | `/api/auth/confirmation/callback` | Exchanges a signup PKCE code, creates the cookie session, and redirects to the dashboard |
| GET | `/api/auth/recovery/callback` | Exchanges the PKCE recovery code, sets a restricted cookie, and redirects to `/reset-password` |
| GET | `/api/auth/recovery` | Checks whether the browser has a valid restricted recovery session |
| POST | `/api/auth/reset-password` | Accepts `password` and `password_confirmation`; updates through Supabase and revokes sessions |
| POST | `/api/payments/human-review/checkout` | `{ request_id, details }`; saves an unpaid human review order and returns a Stripe Checkout URL |
| GET | `/api/payments/human-review` | The signed-in student's human review orders and the checkout price, or `price_cents: null` when unavailable |

Interactive route documentation is at `http://localhost:8000/docs`. Browser auth POST
requests allow the configured `FRONTEND_URL` and `API_URL`, so both the frontend and
Swagger can sign in. Other origins remain blocked; CLI requests may omit Origin.
The React application uses these same-origin FastAPI endpoints. No Supabase SDK,
API key, or access/refresh token is exposed to its JavaScript. Signup confirmation
remains enabled in the current Supabase configuration; a confirmation-required
response is not an authenticated session.

## Authentication behavior

Emails are trimmed and lowercased, with unique and normalization constraints enforced
by PostgreSQL. A new email signs up through Supabase Auth. For an existing
application account, a rejected password sign-in returns HTTP 401 with guidance to
use the original sign-in method, reset the password, or use another address for
signup. A provider identity is linked explicitly to the stable application user
ID. An unverified email alone never authorizes claiming an existing application
record.

Google sign-in starts at `/api/auth/google` and returns through the fixed
`/api/auth/google/callback` endpoint. The backend stores a separate 10-minute
HttpOnly PKCE verifier, exchanges the single-use code, validates the provider
identity and verified email, and creates the same one-day session as password
login. Supabase's provider identity mapping preserves existing application IDs;
different provider IDs are never merged by email alone. Cancellation, expired
state, account conflicts, provider failures, and throttling return safe messages
on `/account`. Google starts are limited to 20 per IP per 15-minute window.

Enable Google in Supabase's Auth provider settings and store the Google OAuth
client ID and secret there. In Google Cloud, use a Web application client with
your Supabase project's `/auth/v1/callback` URL as the authorized redirect URI.
For this project it is
`https://uiygiwweskspqbemboun.supabase.co/auth/v1/callback`.
Keep Site URL `http://localhost:5173` and add
`http://localhost:5173/api/auth/google/callback` to the Supabase redirect allowlist,
alongside the existing confirmation/recovery callbacks. Use exact matching HTTPS
URLs in production. No Google credentials or Supabase SDK belong in `Surface`;
Google sign-in does not require SMTP.

Existing-password login accepts 8-128 characters, with whitespace and case preserved.
New and reset passwords additionally have a 72-byte UTF-8 limit; the provider
enforces configured password-strength rules. Password-strength rejections return
422 with safe, actionable guidance instead of the raw provider response. A rejected
password does not consume the current recovery session; users can correct it and
retry before that session expires. Reusing the current password is also reported
as a validation error, rather than an expired recovery session. Supabase Auth owns password
storage, hashing, verification, and JWT issuance. FastAPI does not mint its own
tokens, maintain a second runtime password database, or return secrets in responses.
Each request has its own provider authentication context rather than sharing a
mutable user's SDK session across requests.

Configure the Supabase project's JWT expiry to **86,400 seconds (one day)** and use
a 24-hour provider time-box where available. The `depth_session`, `depth_refresh`,
and independent `depth_session_proof` cookies are HttpOnly, SameSite=Lax, and scoped
to `/api`. FastAPI independently enforces an absolute one-day login limit, including
after refresh, and verifies the provider identity, session proof, and active
server-side session. Logout revokes the provider and application session
and clears the cookie, so replaying it fails immediately even if its JWT has not
expired. Tokens are not returned for storage in browser JavaScript.

Use HTTPS, `COOKIE_SECURE=true`, and matching public `FRONTEND_URL`/`API_URL` for
deployment. The frontend should proxy `/api` to the API on the same site. CLI
requests without an Origin header remain supported. Privileged Supabase secret
keys are only for backend administrative work, including legacy-user import.

Signup email confirmation uses `/api/auth/confirmation/callback`. Its PKCE verifier
is stored in a separate HttpOnly `depth_signup_verifier` cookie, scoped to that
callback, and is independent of the recovery verifier. Open the confirmation link
in the same browser that submitted signup. A valid code and matching verifier
create the authenticated cookie session and redirect to the dashboard. If Supabase
redirects with a code and the signup verifier is missing, the callback redirects to
`/account?confirmation=sign_in` so the user can sign in with their password after
email verification. Unusable links return to `/account?confirmation=invalid`.
The verifier cookie stays available for a valid link until a successful exchange
or expiry.

## Forgot and reset password

The frontend's forgot-password page submits an email to `/api/auth/forgot-password`.
The API returns the same message whether the email exists. Supabase sends eligible
addresses a recovery email, and the backend stores the PKCE verifier in an HttpOnly
cookie. The recovery link must be opened in the same browser that requested it.

The `/api/auth/recovery/callback` endpoint exchanges a valid one-time code and grants
only restricted password-recovery access. The `/reset-password` page collects a new
password and matching confirmation. `/api/auth/reset-password` changes the password
through Supabase, revokes existing sessions, clears recovery state, and returns the
user to sign in. Normal application sessions cannot bypass the recovery check, and
recovery cookies do not grant access to assessments, reports, or the dashboard.
Expired, reused, invalid, or missing-browser-state links require a new recovery
request. Recovery codes, passwords, and tokens must not be logged.

In Supabase Auth configuration, enable the Email provider and set minimum password
length to at least 8. Secure email change, secure password change, and require-current-
password protection can remain enabled: a freshly verified provider recovery session
is exempt from presenting the forgotten password. Email OTP/link expiry of 3600
seconds controls recovery-link validity, not the one-day application session.

For local development, set Site URL to `http://localhost:5173` and allow both exact
callbacks: `http://localhost:5173/api/auth/recovery/callback` and
`http://localhost:5173/api/auth/confirmation/callback`. Set matching HTTPS URLs when
deploying. Signup email confirmation is enabled in the current project setup.

Without custom SMTP, the hosted Supabase email service only delivers to addresses
belonging to the organization's team and is limited to **2 emails per hour** across
the project. This is sufficient for restricted development tests. Configure custom
SMTP in Supabase Auth before offering recovery to arbitrary public users; the
application does not need SMTP credentials in its frontend. See
[Supabase's email-delivery guide](https://supabase.com/docs/guides/auth/auth-smtp).

Branded auth email templates live in `docs/supabase-email-templates/`. Paste
`confirm-signup.html` into **Authentication → Emails → Templates → Confirm signup**
(subject: `Confirm your Statement Studio account`) and `reset-password.html` into
**Reset password** (subject: `Reset your Statement Studio password`). They keep Supabase's
`{{ .ConfirmationURL }}`, so the PKCE callbacks are unchanged. Supabase custom SMTP must log
in with a real Hostinger mailbox (currently `banda@drbandakhalifa.com`); aliases such as
`noreply@` are rejected with `535 Authentication failed`.

## Existing database migration

Keep the applied migrations intact. `0002_password_auth` added legacy Argon2id
hashes and retired email-link sign-in. `0003_backend_rls` enabled row-level security
on the application account, session, and rate-limit tables. Application table
access remains behind FastAPI; keep the Supabase Data API disabled for these tables.

For an existing database, stop the old API before importing accounts. From `Depth`:

```powershell
uv run alembic upgrade 0004_supabase_auth
uv run python scripts/migrate_auth_users.py
uv run python scripts/migrate_auth_users.py --apply
uv run alembic upgrade head
```

The script is a dry run without `--apply`. It checks existing provider accounts and
email collisions before importing compatible Argon2id hashes via the Supabase Admin
API. Application user IDs and data ownership are preserved. It never assigns a new
password to an existing account or changes an unverified address into a verified one.
Review reported collisions or accounts needing explicit recovery/enrollment rather
than silently overwriting them. A migrated unverified account may need provider
email verification or verified recovery before sign-in under the project's policy.

`0004_supabase_auth` adds the provider identity mapping and token fingerprints,
and revokes the old custom sessions. The subsequent cleanup migration is guarded:
legacy password storage is removed only after account migration succeeds. A fresh
database with no users can migrate directly to `head`. The startup script runs
`upgrade head`, so complete this cutover before using it on an existing database.

The archived proposal under `docs/proposals/` describes retired email-link sign-in;
it is not the current password-recovery implementation.

## Reusable LLM component

Set `OPENAI_API_KEY` in the backend's ignored `Depth/.env`. Call `generate_text`
from an async backend service; it returns the response as a plain string.

```python
from depth.integrations.llm import generate_text


async def review_text(statement: str, prompt: str) -> str:
    text = await generate_text(
        input_prompt=statement,
        system_prompt=prompt,
        model="YOUR_MODEL_ID",
        reasoning_effort="medium",
        max_output_tokens=8192,
    )
    return text
```

Optional settings are `reasoning_effort`, `verbosity`, `max_output_tokens`,
`temperature`, `output_model`, and the SDK-only `timeout_seconds`; support for
generation settings depends on the selected model. The helper's default timeout
is 90 seconds; the free and complete assessments explicitly allow 180 seconds.
`output_model` supplies a strict JSON Schema while the helper continues returning
text for service-level validation.

## Free diagnostic assessment

The free assessment is asynchronous. Authenticated `POST /api/assessments/free`
saves a `generating` row in `public.assessments` (owner, submitted input, model),
starts the AI in a background task, and returns `202` with
`{assessment_id, status, assessment, generation_seconds, error}`. The owner polls
`GET /api/assessments/{assessment_id}/free` until `status` is `ready` (with the
`free-diagnostic.v1` envelope in `assessment`: `context`, the canonical `report`,
and supplemental `diagnostic` fields) or `failed` (with a student-safe `error`).
Other users receive 404.
The assessment function selects `model="gpt-5"` directly in
`services/assessment_service.py`. Set `OPENAI_API_KEY` in the ignored backend
environment file; model selection does not use an environment variable.

`schemas/assessment_report.py` owns the report contract. The assessment service
requests schema-constrained JSON, checks exact source references, recalculates
scores through `services/assessment_scoring.py`, and retries invalid reports once.
Responses are private (`Cache-Control: no-store`). If the row cannot be created,
the request fails with 503 and no AI call starts. The background task stores the
result and generation seconds (`ready`) or a failure (`failed`) through its own
database session. Stopping the API marks running assessments failed; a row still
`generating` 280 seconds after it started (the 220-second AI deadline plus margin)
is marked failed when read, which covers crashes. Migration
`0007_assessment_status` adds `status` and `error`, allows `result` to be empty
until ready, and marks existing rows `ready`. The complete report accepts only
`ready` assessments.
Validation logs include only field paths/reason codes. Provider credentials and
applicant prose are not logged or included in errors.

See [the implementation and debug guide](../docs/free-assessment-response-structure.md).
Focused provider-mocked tests need no database:

```powershell
.venv\Scripts\python.exe -m pytest tests/test_assessment.py tests/test_complete_report.py tests/test_complete_report_validation.py tests/test_llm.py -q -p no:cacheprovider
```

## Complete report

The authenticated complete-report endpoints load the owner's saved free
assessment from `public.assessments`; other users receive 404. A $29 complete-report
purchase creates paid access for two successful detailed generations on that
assessment. Generation uses GPT-5 and the adapted
`src/depth/prompts/complete-report-structured.md` prompt. GET, purchase, and
generation return one JSON state with the canonical free assessment, remaining
paid generations, and a typed report when available.
All eleven analytical groups use reusable rows without fixed finding counts.
Validation checks baseline consistency, exact source references, and completeness.
The model writes only the analysis, in the `DraftCompleteReport` schema (`schemas/complete_report_draft.py`). Fields that would only repeat the saved free assessment or the statement (baseline scores, labels, checkpoint ratings, prompt-requirement text and verdicts, limit compliance, sentence and paragraph text, coverage, report_version) are not requested; `services/complete_report_assembly.py` fills them from saved data, and an evidence quote that is not in its cited sentence becomes the whole sentence. Validation then checks the analysis: row coverage and order, references, quotes, finding IDs, dispositions, and completeness. A failure inside one section is repaired by regenerating only that section (up to two section repairs, with the rest of the report as context); the whole report is regenerated once only when the draft is unusable or a problem spans sections.
Responses include measured free and complete generation durations.

Paid state is stored in `public.purchases`, `public.complete_report_entitlements`,
and `public.complete_report_attempts` (migration
`0009_paid_complete_report_attempts`). `purchases` holds generic payment metadata,
`complete_report_entitlements` points one paid purchase at one assessment with
`max_successful_runs = 2`, and `complete_report_attempts` stores each AI generation
try. Failed attempts store only safe error metadata and do not count against the
paid limit; successful ready reports store the report JSON once on the attempt.
`POST /complete/purchase` grants a simulated entitlement in mock mode, and `POST /complete`
creates a `generating` attempt only when paid access remains. Clients poll
`GET /complete`. A run's result is saved only if its attempt id and `started_at`
still match, so a late run can never overwrite a newer one. Stopping the API marks
running attempts failed; an attempt still `generating` 660 seconds after it started
(the 600-second job deadline plus margin) is marked failed on the next read. Each
run reads the statement and free assessment from the owner's `ready` row in
`public.assessments` and validates the report against it.
The API prints its own INFO logs without statement or report text: each stage of
a free assessment and complete report (`generation started`, `OpenAI response` with
`elapsed_seconds`, `output_tokens`, and `reasoning_tokens`, `check failed` with a
path and code, `section repair`, `checked`, and `saved` with status and seconds).
To limit database work, status polls skip the statement column, the page waits 30
seconds before its first free-assessment poll and 60 seconds before its first
complete-report poll after Generate (then every 3 and 4 seconds), and the API opens
two database connections in the background at startup. Connections are not pinged
per request; TCP keepalives detect dropped links and connections are recycled after
30 minutes.
See [the complete-report implementation and debug guide](../docs/complete-report-structure.md).

### Application Cycle Access

Apply migration `0011_cycle_access` before starting the updated API. It extends
the existing report entitlement with `expires_at`. A cycle grant belongs to one
account and has unlimited generations for 12 calendar months from payment. Cycle
grants take priority over per-assessment credits, and every report claim checks
access again. Saved attempts stay readable after expiry and can be opened with
`GET /api/assessments/{id}/complete?attempt_id=…`.

In `PAYMENTS_MODE=stripe_test`, the cycle purchase uses
`STRIPE_COMPLETE_REPORT_PRICE_ID` when `STRIPE_CYCLE_PRICE_ID` is empty. Checkout
uses the existing $29 test price and Payment History records the actual amount.
Set `STRIPE_CYCLE_PRICE_ID` to the one-time $99 USD sandbox price when available.
Keep the Stripe key and webhook signing secret in the ignored backend environment.

`POST /api/payments/cycle/checkout` accepts a request UUID for retry-safe Checkout
creation. The signed `POST /api/payments/stripe/webhook` confirms the paid price
and records its purchase and grant in one transaction. Configure the webhook for
`checkout.session.completed`, `checkout.session.async_payment_succeeded`, and
`charge.refunded` to test card payments, delayed payment success, and full refunds.
`GET /api/payments/cycle` returns status, UTC expiry and whether expiry is within
seven days. The dashboard displays those notices in the student's local time.

### Human review

Apply migration `0012_human_review` before starting the updated API. It adds
`human_review_requests`: `id`, `user_id`, timestamps, and one `data` JSONB document per
order. The document holds the student's details, `paid`, `refunded`, the Stripe payment
facts, and `notifications.owner_sent_at` / `user_sent_at`. Row-level security is enabled
with no policies, like the other application tables.

1. The signed-in student opens **Human review** in the dashboard (the pricing page's
   **Add human review** links there) and fills in name, program applying to, and
   deadline. The email is the signed-in account's email from the database and is
   shown read-only.
2. `POST /api/payments/human-review/checkout` saves the details with `paid: false` and
   opens Stripe Checkout for `STRIPE_HUMAN_REVIEW_PRICE_ID`. Only IDs are sent to Stripe.
   The order ID is derived from the user and the client `request_id`, so retries reuse
   one order and Checkout Session. Details can be edited until the order is paid.
3. The signed webhook re-fetches the session from Stripe and requires the configured
   price, $249.00 USD, test mode, quantity 1, and matching IDs. It then sets
   `paid: true`, adds a `human_review` row to Payment History, and sends the emails.
4. The owner receives every detail at `OWNER_EMAIL` (Reply-To: the student), with the
   deadline countdown and a reply button. The student receives a warm acknowledgement
   that Dr Banda will be in touch, the next steps, a request summary, and a dashboard
   link (Reply-To: `OWNER_EMAIL`). Both are branded HTML with a full plain-text
   alternative, built in `services/human_review_emails.py`; student-entered text is
   HTML-escaped. Each email is sent at
   most once. The webhook attempts each recipient independently. If SMTP fails, the
   payment stays recorded and the webhook returns 503 so Stripe retries the missing
   sends. Backend logs identify the SMTP stage and error class. Without SMTP settings,
   payments still complete and a warning is logged.
5. `charge.refunded` sets `paid: false, refunded: true` and marks the purchase refunded.

Email is sent over SMTP with TLS. For Hostinger, use `SMTP_HOST=smtp.hostinger.com`,
`SMTP_PORT=465`, and log in with the real mailbox (`SMTP_USERNAME` = `SMTP_FROM`).
Hostinger does not allow an alias as the SMTP sender, but `OWNER_EMAIL` may be an alias
of that mailbox so order emails are easy to filter. Use an app password if the mailbox
has two-factor authentication. Check the configuration with:

```powershell
uv run python scripts/send_test_email.py            # one plain test email to OWNER_EMAIL
uv run python scripts/send_test_email.py --samples  # both template previews sent to OWNER_EMAIL
```

Set the SMTP variables on the deployed API as well as in the local environment. The
deployed API host must allow outbound connections to the configured SMTP port. If
Stripe reports 503 for a paid review, check the API logs and deployed SMTP settings.
Stripe can retry the existing event after email delivery is restored.

To stay out of spam folders, the sender domain needs SPF, DKIM and DMARC records
(Hostinger's `_spf.mail.hostinger.com`, the `hostingermail-*._domainkey` CNAMEs, and a
`_dmarc` TXT), and `SMTP_FROM` must be the mailbox that logs in. Every message carries
`Date` and `Message-ID` headers and a plain-text part. The HTML's only image is the hosted
PNG logo (email clients do not display SVG), with no tracking pixels, scripts or shortened links.

## Run FastAPI with Supabase

Set `DATABASE_URL` in `Depth/.env` to the PostgreSQL connection details from your
Supabase project's **Connect** dialog. Use `postgresql+psycopg://` and include
`sslmode=require`. URL-encode special characters in the password. Use the direct
connection on an IPv6-capable network, or the session pooler on port 5432 for IPv4;
copy the matching host and username from the dialog. Set `SUPABASE_URL` and the
project's publishable key separately for the Auth API. Keep `SUPABASE_SECRET_KEY`
server-only for legacy-account import and administrative work. These API keys do
not replace the PostgreSQL connection URL. Keep the Supabase Data API disabled
for application tables. SQLAlchemy models, repositories, and Alembic migrations
remain the source of the application's schema; Supabase manages its Auth schema.

For a fresh database, run from `Depth`; existing databases must first follow the
account-cutover sequence above:

```powershell
uv sync --extra dev
uv run alembic upgrade head
uv run uvicorn depth.main:app --host 127.0.0.1 --port 8000 --reload
```

Settings read only the local `Depth/.env`; process environment variables override it.
After installing dependencies, `.\start.ps1` applies migrations and starts the API
using `.venv\Scripts\python.exe`. Add `-Reload` for automatic development reloads.
The optional `-Port` argument defaults to 8000; for example,
`.\start.ps1 -Reload -Port 8000`. Run migrations before starting after database
changes, and stop the development server with Ctrl+C. Start the frontend separately
from `Surface`; its existing `/api` proxy targets this local FastAPI server.

Use the Supabase dashboard's **Table Editor** and **SQL Editor** to inspect the
application database. `public.users` stores stable application IDs linked to the
Supabase provider identity. `public.auth_sessions` stores application expiry,
revocation, and session-proof/recovery-token fingerprints. Supabase **Authentication -> Users** displays
the provider accounts. Never put database credentials or Supabase keys in frontend
configuration, and do not manually modify the provider-managed Auth schema.

## Database tables and rate limits

- `users`: unique normalized email, stable application ID, provider identity mapping, creation timestamp.
- `auth_sessions`: provider session IDs, session-proof/recovery-token fingerprints, account references, expiration/revocation timestamps.
- `auth_rate_limits`: hashed request/email counters shared across API workers.
- `assessments`: saved free AI assessments — `id` (the response's `assessment_id`), `user_id` (cascade-deleted with the user), `input` and `result` JSONB, `model`, `generation_seconds`, `created_at`. Indexed by primary key and `(user_id, created_at DESC)` for a student's newest-first history. Row-level security is enabled with no policies, like the other application tables.
- `human_review_requests`: one $249 order per row — `user_id` (cascade-deleted with the user) and a `data` JSONB document with the submitted details, `paid`/`refunded`, payment facts, and email timestamps. Indexed by `(user_id, created_at DESC)`.
- `alembic_version`: applied database migration revision.

Supabase Auth owns credential hashes and provider sessions. Legacy `password_hash`
is retained only during the guarded account cutover and removed by its cleanup
migration. Do not add password columns back to the application model.

Login allows five attempts per email and twenty per client IP per 15-minute window.
Both successes and failures count. Limited requests return 429 with `Retry-After`.
Client IP comes from the ASGI client; configure Uvicorn's trusted proxy settings
explicitly behind a reverse proxy. Expired sessions and rate buckets can be removed
periodically by a scheduled maintenance task.

## Tests

The LLM unit tests use mocked provider responses and need no API key, network call,
or database. From `Depth`, run:

```powershell
uv run --extra dev pytest tests/test_llm.py -q
```

Application database tests require a separate PostgreSQL database ending in `_test`; they never
target the application database. Provision that database separately, then set
`TEST_DATABASE_URL` in your shell to its connection URL. The normal Supabase
application database named `postgres` is not a test database. From `Depth`, run:

```powershell
if ($env:TEST_DATABASE_URL -notmatch '^postgresql\+psycopg://.+/[^/?#]+_test(?:\?[^#]*)?$') {
    throw 'Set TEST_DATABASE_URL to a dedicated PostgreSQL database ending in _test.'
}
$previousDatabaseUrl = $env:DATABASE_URL
try {
    $env:DATABASE_URL = $env:TEST_DATABASE_URL
    uv run alembic upgrade head
    if ($LASTEXITCODE -ne 0) { throw 'Test database migration failed.' }
    uv run --extra dev pytest tests -q -p no:cacheprovider
} finally {
    $env:DATABASE_URL = $previousDatabaseUrl
}
```

The fixture rejects database names without the `_test` suffix and rolls changes
back between tests. See `tests/conftest.py` for these isolation safeguards.

Supabase Auth calls must be mocked in normal application tests. Changing only
`TEST_DATABASE_URL` does not isolate the Auth API: real signup, password reset,
provider-session revocation, and recovery-email checks need a separate Supabase
test/staging project and its own configuration. Never use production Auth users
or send recovery emails to arbitrary addresses as a side effect of a test run.
