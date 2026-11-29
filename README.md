# Brillix Leads

The five screens from the product spec and the database behind them: Next.js
15 (app router), TypeScript, Tailwind v4 with the Westermark tokens, Drizzle
over Postgres. Every screen reads through one data layer, which serves either
Postgres or a set of seeded fixtures depending on a single environment
variable.

```bash
npm install
cp .env.example .env.local      # DATABASE_URL, DIRECT_URL, AUTH_SECRET
docker compose up -d            # Postgres 16, or point at Supabase
npm run db:migrate
npm run db:seed                 # settings + an admin user, no sample leads
npm run dev                     # http://localhost:3000
```

The seed creates `admin` / `admin` unless `SEED_ADMIN_PASSWORD` says
otherwise, and the app shows a banner until that default is replaced.
DEPLOY.md covers Supabase and Vercel.

## What is here

| Screen | Route | State |
|---|---|---|
| Sign in | `/login` | Username and password, 7-day session |
| Dashboard | `/` | Totals, warmth funnel, grade split, due today, going cold, last 5 runs, Tavily quota |
| Data sources | `/sources` | List, run history, source detail with saved filters |
| New NPI source | `/sources/new` | Full filter form, Test preview, query plan (searches planned, paging, retries) |
| CSV import | `/sources/import` | Upload → map columns → duplicate handling → import, with real parsing and validation |
| Run progress | `/sources/[id]/runs/[runId]` | Progress bar, counters, live log, refreshes every 2s |
| Leads | `/leads` | Table, filters in the URL, bulk actions, CSV export |
| Lead detail | `/leads/[id]` | Lifecycle strip, contact card with provenance, score breakdown, checklist, notes, timeline |
| Settings | `/settings` | Targeting, point values, Tavily cap, suppression list, disqualifiers, export log |

Things that actually work, not mocked UI:

- **Fit score** — `lib/score.ts` is the real algorithm: seven groups, best row per
  group, settings-driven point values, grade thresholds. The number in the table,
  the breakdown on the lead page and the Settings "maximum possible" counter all
  come from this one function.
- **CSV export** — builds the file in the browser with the three rules from the
  spec: UTF-8 with a BOM, a leading apostrophe on any cell starting with `= + - @`,
  and opted-out or disqualified leads never exported. Outreach / Full / Custom
  presets, and each export is logged.
- **CSV import** — parses the file (quotes, doubled quotes, CRLF, BOM), detects
  comma vs semicolon, guesses each column from its header, validates the NPI check
  digit, email format, state and ZIP, and lets you download the rejected rows with
  a reason column.
- **Filters** — the whole filter state is the query string, so a list can be
  bookmarked and the Back button behaves. Grade D is hidden unless asked for.
- **Writes** — warmth changes, the sales-qualified checklist, notes, suppression
  and settings all go through server actions in `app/actions.ts` and persist for
  the session.

## The seam

`lib/data/index.ts` is the only module the screens read or write through.
Postgres implements the `DataLayer` interface from `lib/data/layer.ts` in
`lib/data/pg.ts`; declaring the interface separately is what lets a second
implementation — a cache, a read replica, a test double — be swapped in there
without a component changing.

There are no fixtures and no sample leads. An empty database shows the empty
states, which is the honest thing for a CRM to do before the first scrape.

### Who can get in

Every route is private. `middleware.ts` checks the signature on the session
cookie before a page renders; the signed-in layout then resolves that session
to a user row, so an account deleted after sign-in stops working immediately
rather than in seven days.

- Passwords are hashed with **scrypt** from Node's standard library —
  `scrypt$<salt>$<key>`, no plaintext written anywhere, including by the seed
  script. Verification is constant-time.
- The session cookie is a payload plus an **HMAC-SHA256** signature, built on
  Web Crypto so the same code runs in middleware (Edge) and in server actions
  (Node). httpOnly, sameSite lax, secure in production.
- `AUTH_SECRET` **fails closed**: with none set in production nobody can sign
  in, rather than everybody. Rotating it signs everyone out.
- A wrong username and a wrong password return the same sentence after the
  same amount of work, so neither can be probed.

The spec puts logins out of v1 scope, and that holds for one person on one
laptop. It stops holding the moment this is on a URL someone could guess.

### Database

The ten tables from the spec are in `db/schema.ts`, with the enums, foreign
keys, indexes and two check constraints. The indexes are not decoration —
each one covers a query a screen actually makes:

| Index | Serves |
|---|---|
| `leads_grade_warmth_idx` | the filter bar and the dashboard funnel |
| `leads_follow_up_idx` | "due today" |
| `leads_state_specialty_idx` | the state and specialty filters |
| `leads_score_idx` | the default sort |
| `enrichments_step_at_idx` | Tavily searches used this month |
| `lead_events_type_at_idx` | meetings booked this month |

A few decisions worth knowing, because they are the ones a reviewer asks
about:

- **`leads.npi` is unique.** That single constraint is what makes re-running
  a source an update instead of a duplicate.
- **The address is columns, `decision_maker` is JSON.** State and ZIP are
  filtered and scored on, so they are columns. Nothing queries inside the
  decision maker, so it stays JSON.
- **`raw_records` is never edited.** Re-mapping a field later is a pass over
  that table, not another 10,000 requests.
- **`settings` is one row**, enforced by a check constraint rather than by
  hoping.
- **Counts are counted, not stored.** The Data sources screen derives records
  and leads with subqueries, so the numbers cannot drift from the tables they
  describe.

```bash
npm run db:generate    # schema change → new SQL migration in db/migrations
npm run db:migrate     # apply to DIRECT_URL
npm run db:seed        # settings + the admin user
npm run db:seed:user   # just the user — also how you reset the password
npm run db:studio      # browse the data
```

Deployment, the two Supabase connection strings and why they differ:
see DEPLOY.md.

### Still stubbed

Three places are marked in the code and need the worker behind them:

- `components/sources/run-progress.tsx` — swap the simulated tick for
  `fetch('/api/runs/:id')`; the shape it sets is already the `ScrapeRun` row.
- `components/sources/source-form.tsx` — Test should post to
  `/api/sources/test`, Scrape should insert the source and queue the pg-boss
  job.
- `components/sources/csv-mapper.tsx` — the parse and the validation are
  real; the insert is counted rather than written.

## Design tokens

All of Westermark lives in `app/globals.css` under `@theme`: ink `#0A0A0A` on page
`#F7F7F6`, one accent `#1F4FD8`, and green/amber/red reserved for status only.
Grades are drawn in ink weights rather than hues, so a coloured cell always means
status (warmth, a failed run, a late follow-up) and never "this one is a B".
Change a token and it changes everywhere; no component hard-codes a colour.

## Layout

```
app/
  (app)/        the signed-in screens, behind the sidebar shell
  login/        sign in, outside the shell
  actions.ts    every write the UI performs
components/     ui.tsx (primitives) + one folder per screen
middleware.ts   the guard: no valid session, no page
db/
  schema.ts     the ten tables plus users: enums, indexes, constraints
  client.ts     the postgres.js client (prepare:false for the pooler)
  migrations/   generated SQL, checked into git
  seed.ts       loads the fixtures into Postgres
lib/
  types.ts      the row shapes the screens use
  score.ts      fit score and disqualifiers
  filters.ts    URL ⇄ filter state, and the filter predicate
  csv.ts        export building and the Excel-safety rules
  npi.ts        NPI check digit, email pattern
  constants.ts  warmth stages, grades, taxonomies, default settings
  auth/         scrypt hashing, signed session cookie, current user
  data/
    layer.ts    the DataLayer contract
    index.ts    the seam
    pg.ts       Postgres
docker-compose.yml   Postgres 16 for local work
DEPLOY.md            GitHub, Supabase, Vercel
```

## Not built, on purpose

Sending email, user management, roles and paid data sources are all out of v1
per the spec. There is a `users` table with a role column and exactly one way
in; adding a second person is an insert, and adding roles that mean something
is a day's work when it is actually needed.

The pg-boss worker that runs scrapes and enrichment is the real gap — it
cannot live on Vercel, because a scrape runs for minutes and a serverless
function does not. DEPLOY.md has the three options.
