# Deploying Brillix Leads

Three steps: GitHub, Supabase, Vercel. Do Supabase before Vercel — the app
needs a database and a signing secret to serve a single page, so there is no
useful deploy without them.

Read the cost note at the bottom before you put a client's data in this.

---

## 1 · Push to GitHub

From the unzipped folder:

```bash
cd brillix-leads
git init
git add -A
git commit -m "Brillix Leads: frontend, schema and data layer"
git branch -M main
git remote add origin https://github.com/mohammedtarek245/brillix.git
git push -u origin main
```

If the repository already has commits, `git pull --rebase origin main` first.
If the push is rejected for authentication, use a personal access token as the
password, or `gh auth login` then `gh repo set-default`.

---

## 2 · Supabase

### Create the project

1. supabase.com → **New project**. Name it `brillix`, pick the region closest
   to you (`eu-central-1` for Cairo), and save the database password
   somewhere — it appears once.
2. Wait for it to finish provisioning.

### Create the schema

Two ways. Either works; the first keeps the migration history in git, which
is what you want once more than one change has been made.

**A — run the migration from your laptop (preferred)**

```bash
cp .env.example .env.local
# put the Session pooler string in DIRECT_URL
npm run db:migrate
```

**B — paste the SQL**

Open `db/migrations/0000_init.sql`, copy all of it into Supabase →
**SQL Editor** → **New query** → Run. Same result, no migration journal.

### Seed it

Two rows the app cannot start without — the scoring settings, and a user to
sign in as. No sample leads; an empty Brillix shows its empty states.

```bash
# in .env.local
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=                 # empty → "admin"

npm run db:seed
```

Leave `SEED_ADMIN_PASSWORD` empty and you get **admin / admin**, which is fine
while the database is on your laptop. Before the URL is public, set a real one
and re-run:

```bash
npm run db:seed:user
```

That updates the hash in place — it is also how you reset a forgotten
password. The app shows a red banner on every page until the default is
replaced. The password itself is never written or printed anywhere: the row
holds a scrypt hash.

### The two connection strings

Supabase → **Connect** gives several. You need two, and the difference
matters:

| Variable | Which string | Port | Why |
|---|---|---|---|
| `DATABASE_URL` | Transaction pooler | 6543 | What the app uses. Serverless functions open many short-lived connections; this pooler is built for that. `db/client.ts` sets `prepare: false` because it does not support prepared statements. |
| `DIRECT_URL` | Session pooler (or Direct connection) | 5432 | Migrations and the seed only. DDL and advisory locks need a session that stays put. |

Both look like
`postgresql://postgres.[project-ref]:[password]@[pooler-host]:[port]/postgres`.
URL-encode the password if it contains `@ : / ?` or `#`.

---

## 3 · Vercel

1. vercel.com → **Add New… → Project** → **Import Git Repository** → pick
   `mohammedtarek245/brillix`. Vercel will ask for access to the repo the
   first time.
2. Framework preset: **Next.js**. Root directory, build command and output
   are all detected — change nothing.
3. **Environment Variables**, before the first deploy:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the transaction pooler string (6543) |
   | `DIRECT_URL` | the session pooler string (5432) |
   | `AUTH_SECRET` | `openssl rand -base64 32` |

   `.env.vercel.example` in the repo is the same three, formatted so you can
   paste the whole file into Vercel's key field — it parses a pasted `.env`
   and creates each variable. Copy it to `.env.vercel` first; that name is
   gitignored, so a real password never reaches the repo.

   All three are required. With no `AUTH_SECRET` the app refuses every
   sign-in rather than signing sessions with a guessable key.
4. **Deploy**.

Every push to `main` deploys to production from then on, and every branch gets
its own preview URL.

### Signing in

Open the deployed URL and it redirects to `/login`. Use the username and
password from the seed. The session cookie lasts seven days; rotating
`AUTH_SECRET` in Vercel signs everyone out immediately, which is the fastest
answer if a laptop goes missing.

### If the build fails

- `DATABASE_URL is not set` — the client connects lazily and every page is
  `force-dynamic`, so the build itself never needs a database. Seeing this at
  build time means something calls a query at module scope; seeing it at
  runtime means the variable is missing from that environment.
- Redirected to `/login` in a loop — `AUTH_SECRET` differs between the
  environment that signed the cookie and the one checking it, or is missing
  in production.
- `prepared statement "s1" already exists` — `DATABASE_URL` is pointing at the
  session pooler. Use the transaction pooler (6543) for the app.
- `Max client connections reached` — same cause in reverse: the direct
  connection is being used at runtime.

---

## What is NOT deployed

The spec's v1 has a second process: the **pg-boss worker** that runs scrapes
and enrichment. It cannot live on Vercel — serverless functions are killed
after seconds, and a scrape runs for minutes.

Three options, cheapest first:

1. **Keep the worker on your laptop.** It connects to the same Supabase
   database over the session pooler. Scrapes run when the laptop is on; the
   web app is always up. Costs nothing and matches the spec's v1.
2. **A small always-on box** — Railway, Fly.io or a €4 Hetzner VPS — running
   `npm run worker`. About $5–10 a month.
3. **Vercel Cron + queue drain**, splitting each scrape into chunks short
   enough for a function. More code, more failure modes. Not worth it yet.

Until the worker exists, Test and Scrape on the source form and the run
progress screen are the stubs noted in the README.

---

## Cost, honestly

Your own spec says v1 runs on one laptop for $0, and gives two reasons not to
host it yet. Both still hold:

- **Vercel Hobby is for non-commercial use.** Using it for a lead-generation
  tool that sells a billing company's services is commercial. Pro is $20 a
  seat a month.
- **A free Supabase project pauses after 7 days of inactivity.** For a CRM
  someone opens weekly that is survivable; the first page load after a pause
  is slow. Pro is $25 a month and never pauses.

So: deploy on the free tiers while you are the only user and it is not
earning, and move to about $55 a month (Vercel Pro $20 + Supabase Pro $25 +
worker ~$10) the day it is a real tool for a paying client. None of the code
changes — only where it runs.
