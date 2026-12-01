# Statement Studio frontend

React and TypeScript frontend powered by Vite.

Run commands from the `Surface` directory:

```sh
npm install
npm run dev
```

- `npm run build` creates a production build in `dist`.
- `npm run lint` checks the source code with ESLint.
- `npm run preview` serves the production build locally.
- `npm test` checks authentication/recovery request boundaries, password validation, diagnostic JSON, and complete-report helpers using Node's built-in test runner.

The homepage from `../../statement-studio-developer-handoff/dist/index.html` is implemented at `src/features/landing-page/HomePage.tsx` and registered at `/` in `src/App.tsx`. `src/main.tsx` provides React Router's `BrowserRouter`.

The landing-page folder contains the homepage sections, typed content in `homepage.data.ts`, shared header/footer and accessible native dialogs in `components`, and shared Tailwind utility classes in `ui.ts`. Tailwind v4 runs through `@tailwindcss/vite`; `src/index.css` contains the Tailwind import, explicit source registration, and theme tokens. Local branding and the founder image live in `public/assets`. Tailwind utilities preserve the handoff's final indigo/mint theme, system font fallbacks, responsive breakpoints, and reduced-motion preferences. No custom homepage stylesheet is used.

The methodology page from the handoff's `#methodology` view is implemented at `src/features/methodology/MethodologyPage.tsx` and registered at `/methodology`. “How it works” in the desktop and mobile navigation, the footer's “Methodology,” and “Read the methodology” open this page. It uses the shared header, footer, and Tailwind theme.

The sample report page from the handoff's `#sample-report` view is implemented in `src/features/sample-report` at `/sample-report`. Desktop/mobile navigation and “Open a sample report” on the homepage open it. “Open complete sample report” opens `/sample-report/full`, a read-only rendering of the handoff's fictional assessment snapshot. No assessment engine or applicant input is run in the React app.

The pricing page from the handoff's `#pricing` view is implemented in `src/features/pricing` at `/pricing`. Desktop/mobile navigation and the footer open this page. It preserves the four plans, recommended-plan ribbon, review-type filters, comparison strip, decision guide, and responsive layouts. The filter tabs support arrow keys, Home, and End. The complete-assessment button opens a preview checkout dialog. Application cycle access opens `/dashboard/payments`, and **Add human review** opens `/dashboard/human-review` with the request form.

The account page is implemented at `src/features/account/AccountPage.tsx` and registered at `/account`. It connects to the Depth backend through `POST /api/auth/login` with an email and password. FastAPI delegates authentication to Supabase Auth. A new email creates an account; an existing email requires its correct password. The form clears after sign-in or a pending-confirmation response. As the user types, a live checklist shows which new-account password rules are met (8+ characters, lowercase, uppercase, number, symbol); it is guidance only and does not block sign-in for existing accounts. Existing migrated passwords may contain up to 128 characters; password values are never trimmed. Sessions last one day. Desktop and mobile navigation change to **My account** after sign-in.

A pending-confirmation response opens a **Check your email** dialog with the email address and instructions to open the link in the browser used for signup. When the link cannot sign the user in automatically, a notice above the form explains how to continue with their existing password after verification. The invalid-link notice also points to **Forgot your password?** if they need a new link.

Email and password errors appear next to the submit button. If password sign-in fails for an existing account, the message explains that the address is already registered and points to Google sign-in, password recovery, or using a different address for a separate account.

The account feature separates page rendering (`AccountPage.tsx`), session state (`AuthProvider.tsx`), shared context (`auth-context.ts`), and API requests, response types, and error handling (`auth.ts`). `AuthProvider` checks `/api/auth/me` when the app loads. React stores public user/session metadata in memory. Authentication requests include HttpOnly cookies; the frontend contains no Supabase SDK, Supabase API keys, token parsing, or token storage. Sign-out calls the backend to revoke the session. The account form includes loading, invalid-credential, validation, and unavailable-service states. Structured HTTP 422 errors map to safe, actionable field messages; validation failures are not described as server outages.

**Continue with Google** starts a full-page navigation to `/api/auth/google`. FastAPI manages the Supabase OAuth PKCE exchange at `/api/auth/google/callback` and issues the same one-day HttpOnly session cookies as email/password login. A successful callback opens `/dashboard`; cancelled, expired, unavailable, conflicting-account, and rate-limited attempts return to `/account` with a clear message. Google credentials and provider tokens never pass through React. The Google provider and callback URLs must be configured in Supabase and Google Cloud as described in the backend README.

**Forgot your password?** opens `/forgot-password`. The form posts the normalized email to `/api/auth/forgot-password` and displays the same confirmation for all email addresses. The emailed recovery link must be opened in the requesting browser because FastAPI keeps the PKCE verifier in an HttpOnly cookie. The backend verifies the link at `/api/auth/recovery/callback` and redirects to `/reset-password`. That page checks `/api/auth/recovery`, then asks for **New password** and **Confirm new password**. It posts the exact values to `/api/auth/reset-password`. Passwords require at least 8 Unicode characters and at most 72 UTF-8 bytes. A live checklist ticks off each rule and whether both fields match while the user types. Before submitting, the form identifies any missing lowercase letter, uppercase letter, digit, or allowed symbol, matching the project's configured policy; Supabase remains the authority for password acceptance. Invalid, expired, or already-used recovery contexts show a link to request another email. Successful reset clears frontend session metadata and returns to sign-in with a success message; the backend revokes old sessions. Frontend state cannot authorize a reset by itself.

Vite development and preview servers use `http://localhost:5173` and proxy `/api` to `http://127.0.0.1:8000`. The port is fixed so allowed origins keep matching the backend configuration. To use a different backend, set `API_PROXY_TARGET` in `Surface/.env.local` (for example, `API_PROXY_TARGET=http://localhost:8001`). This variable is server-side configuration and is not exposed to the browser. Run the FastAPI backend directly from `Depth` using the repository root setup instructions. FastAPI connects to Supabase-hosted PostgreSQL; the React app continues to use its existing FastAPI endpoints and session cookies. Keep database credentials in `Depth/.env`. Production hosting must route `/api` to Depth on the same origin, or configure an equivalent reverse proxy.

The assessment form from the handoff's `#assessment` view is implemented at `src/features/assessment/AssessmentPage.tsx` and registered at `/assessment`. Review and free-assessment links preserve their pathway through `?pathway=...`. The pending draft stays in session storage during sign-in. After confirmation at `/dashboard/assessment`, the form posts to `/api/assessments/free`, validates the versioned JSON response, and displays the diagnostic result. Returning to the form preserves the draft.

`src/features/assessment/diagnostic/DiagnosticResult.tsx` selects exactly one `FreeDiagnosticV1` renderer for `free-diagnostic.v1`. All pathways and statement types share it. `response.ts` checks the fields consumed by the page, and `types.ts` describes that display contract; the backend retains the complete scoring audit. For isolated debugging, open `/tests/diagnostic-preview.html` on the Vite development server. It uses a fictional backend-validated fixture with a state selector and makes no provider requests. See [the response/debug guide](../docs/free-assessment-response-structure.md).

The signed-in `/dashboard` opens Free assessment. Its sidebar includes Free assessment and Complete report, the signed-in identity, and sign-out. Complete report reopens the latest assessment in this browser tab at `/dashboard/complete-report?assessment=...`. A $29 complete-report purchase unlocks two successful detailed GPT-5 report generations for that assessment; failed AI attempts do not reduce the remaining count. The fixed `complete-report.v1` renderer displays all report sections and maps every returned item to reusable components, without fixed card quotas. The model supplies typed content; React owns section headings and layout. Free and complete generation times are shown, and Copy report produces readable text. See [the complete-report guide](../docs/complete-report-structure.md). Legacy `/workspace` URLs redirect to `/dashboard`.

The Application Cycle Access button opens `/dashboard/payments`. It displays the
backend's Stripe test charge, the student's expiry date and time, and a dashboard
notice during the last seven days. An active pass includes unlimited complete
reports across the account for 12 months from payment. Students renew manually
from Payments and can reopen individual saved reports in History after expiry.

**Human review** (`/dashboard/human-review`, `src/features/human-review`) lists the
student's $249 requests with their status (Awaiting payment, Paid, Refunded), submitted
details, payment date, and when the confirmation email was sent. **New request** opens a
centered details dialog. Submitting saves the details on the backend and continues to
Stripe Checkout. An unpaid request can be reopened, edited, and paid later. After a
completed checkout, the page briefly checks for payment and the confirmation email.
The request shows the email as pending until the backend records a send. The details
are never sent to Stripe, and the page only shows the
signed-in student's own requests.

Homepage section navigation remains available at `/#pathways` and `/#pricing`. The shorter homepage process overview and report extract remain available at `/#methodology` and `/#sample-report`. Homepage dialogs use `?panel=privacy|outcomes|checkout`, with an optional `plan` parameter for checkout. Browser back/forward and direct links work through React Router. Unrecognized paths show a 404 with a homepage link.

This migration includes the homepage, methodology, pricing, account, assessment form, live diagnostic renderer, persisted complete report attempts, and fictional sample report pages. Email/password authentication and AI assessment are connected to Depth. Gallery documents and the diagnostic development fixture are clearly marked fictional examples. No legacy assessment engine, account code, or checkout scripts are loaded.

For production hosting, serve the contents of `dist` and configure an SPA fallback to `index.html` for routes without matching static files.
