/**
 * Brillix Leads worker — NPI Registry scraper (build-plan step 2).
 *
 * Run:  npm run worker
 * It polls scrape_runs for status = 'queued', fetches every matching NPI
 * record (splitting by ZIP prefix when a search hits the 1,200 cap), saves
 * each response as a raw record, and upserts leads matched on NPI.
 *
 * It does NOT score or enrich yet (build-plan steps 4 and 5).
 * Uses DIRECT_URL (session pooler, port 5432) — it is a long-lived process.
 */
import postgres from "postgres";
import { randomUUID } from "node:crypto";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("DIRECT_URL is not set. Run through `npm run worker` so .env.local is loaded.");
  process.exit(1);
}

const sql = postgres(url, { max: 2, prepare: false });
const UA = process.env.SCRAPER_USER_AGENT || "BrillixLeads/0.1";
const NPI_API = "https://npiregistry.cms.hhs.gov/api/";
const PAGE = 200;
const MAX_SKIP = 1000; // API allows skip up to 1000 -> 1,200 records per search
const CAP = PAGE + MAX_SKIP;
const WAIT_MS = 1000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Known 3-digit ZIP ranges, used only when a search is capped. Other states
// fall back to scanning 000-999 (slow but correct).
const ZIP_RANGES: Record<string, [number, number]> = {
  FL: [320, 349],
  NY: [100, 149],
  TX: [750, 799],
  CA: [900, 961],
};

// ───────────────────────── generic row writer ─────────────────────────
// Reads the real column list from Postgres so this file keeps working if
// your schema names differ slightly: unknown keys are ignored.

type Col = { name: string; type: string; nullable: boolean; hasDefault: boolean };
const colCache = new Map<string, Map<string, Col>>();

async function columns(table: string): Promise<Map<string, Col>> {
  const hit = colCache.get(table);
  if (hit) return hit;
  const rows = await sql`
    select column_name, data_type, is_nullable, column_default
    from information_schema.columns
    where table_schema = 'public' and table_name = ${table}`;
  if (rows.length === 0) throw new Error(`Table "${table}" not found. Did you run the migrations?`);
  const map = new Map<string, Col>();
  for (const r of rows) {
    map.set(r.column_name as string, {
      name: r.column_name as string,
      type: r.data_type as string,
      nullable: r.is_nullable === "YES",
      hasDefault: r.column_default !== null,
    });
  }
  colCache.set(table, map);
  return map;
}

function q(id: string) {
  return '"' + id.replace(/"/g, '""') + '"';
}

/** Insert (or upsert on `conflict`). Returns true if a new row was created. */
async function writeRow(
  table: string,
  row: Record<string, unknown>,
  conflict?: string
): Promise<boolean> {
  const cols = await columns(table);
  const entries: [string, unknown][] = Object.entries(row).filter(
    ([k, v]) => cols.has(k) && v !== undefined
  );
  const idCol = cols.get("id");
  if (idCol && !idCol.hasDefault && !entries.some(([k]) => k === "id")) {
    entries.push(["id", randomUUID()]);
  }
  const missing = [...cols.values()].filter(
    (c) => !c.nullable && !c.hasDefault && !entries.some(([k]) => k === c.name)
  );
  if (missing.length) {
    throw new Error(`${table}: no value for required column(s): ${missing.map((m) => m.name).join(", ")}`);
  }

  const params: unknown[] = [];
  const placeholders: string[] = [];
  entries.forEach(([k, v], i) => {
    const col = cols.get(k)!;
    const isJson = col.type === "jsonb" || col.type === "json";
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      const o = v as Record<string, string>;
      params.push(isJson ? JSON.stringify(v) : [o.line1, o.city, o.state, o.zip].filter(Boolean).join(", "));
    } else if (isJson && v !== null) {
      params.push(JSON.stringify(v));
    } else {
      params.push(v);
    }
    placeholders.push(`$${i + 1}` + (isJson ? `::${col.type}` : ""));
  });

  let text = `insert into ${q(table)} (${entries.map(([k]) => q(k)).join(", ")}) values (${placeholders.join(", ")})`;
  if (conflict) {
    const upd = entries
      .map(([k]) => k)
      .filter((k) => k !== "id" && k !== conflict)
      .map((k) => `${q(k)} = excluded.${q(k)}`);
    if (cols.has("updated_at") && !entries.some(([k]) => k === "updated_at")) upd.push(`"updated_at" = now()`);
    text += upd.length
      ? ` on conflict (${q(conflict)}) do update set ${upd.join(", ")} returning (xmax = 0) as inserted`
      : ` on conflict (${q(conflict)}) do nothing returning true as inserted`;
  }
  const res = await sql.unsafe(text, params as any[]);
  return conflict ? Boolean(res[0]?.inserted) : true;
}

// ───────────────────────── NPI API ─────────────────────────

async function npiPage(params: Record<string, string>, skip: number): Promise<any[]> {
  const qs = new URLSearchParams({ version: "2.1", limit: String(PAGE), skip: String(skip), ...params });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${NPI_API}?${qs}`, {
        headers: { "User-Agent": UA, Accept: "application/json" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`NPI API HTTP ${res.status}`);
      const json: any = await res.json();
      if (json.Errors) throw new Error(`NPI API: ${JSON.stringify(json.Errors)}`);
      return json.results ?? [];
    } catch (err) {
      if (attempt >= 3) throw err;
      await sleep(2000 * attempt * attempt); // 2s, 8s
    }
  }
}

function mapLead(r: any, addressType: string) {
  const basic = r.basic ?? {};
  const isOrg = r.enumeration_type === "NPI-2";
  const addrs: any[] = r.addresses ?? [];
  const a = addrs.find((x) => x.address_purpose === addressType) ?? addrs[0] ?? {};
  const tax = (r.taxonomies ?? []).find((t: any) => t.primary) ?? (r.taxonomies ?? [])[0] ?? {};
  const zip = String(a.postal_code ?? "").slice(0, 5);

  const name = isOrg
    ? basic.organization_name
    : [basic.name_prefix, basic.first_name, basic.last_name].filter(Boolean).join(" ") +
      (basic.credential ? `, ${basic.credential}` : "");

  const official = isOrg
    ? [basic.authorized_official_first_name, basic.authorized_official_last_name].filter(Boolean).join(" ")
    : null;

  return {
    npi: String(r.number),
    kind: isOrg ? "org" : "individual",
    name: name || String(r.number),
    specialty: tax.desc ?? null,
    taxonomy_code: tax.code ?? null,
    address: { line1: a.address_1, city: a.city, state: a.state, zip },
    city: a.city ?? null,
    state: a.state ?? null,
    zip: zip || null,
    postal_code: zip || null,
    phone: a.telephone_number ?? null,
    fax: a.fax_number ?? null,
    decision_maker: official || (isOrg ? null : name),
    decision_maker_title: isOrg ? basic.authorized_official_title_or_position ?? null : null,
    enumerated_at: basic.enumeration_date ?? null,
    enumeration_date: basic.enumeration_date ?? null,
  };
}

// ───────────────────────── run execution ─────────────────────────

type Counters = { planned: number; done: number; fetched: number; added: number; updated: number };

const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).filter(Boolean) : v ? String(v).split(",").map((s) => s.trim()).filter(Boolean) : [];

async function saveProgress(runId: string, c: Counters) {
  await sql`update scrape_runs set queries_planned = ${c.planned}, queries_done = ${c.done},
            records_fetched = ${c.fetched}, leads_new = ${c.added}, leads_updated = ${c.updated}
            where id = ${runId}`;
}

async function fetchQuery(
  runId: string,
  params: Record<string, string>,
  addressType: string,
  c: Counters
): Promise<number> {
  let fetched = 0;
  for (let skip = 0; skip <= MAX_SKIP; skip += PAGE) {
    const rows = await npiPage(params, skip);
    for (const r of rows) {
      await writeRow("raw_records", { run_id: runId, external_id: String(r.number), payload: r, fetched_at: new Date() });
      const isNew = await writeRow("leads", mapLead(r, addressType), "npi");
      if (isNew) c.added++;
      else c.updated++;
    }
    fetched += rows.length;
    c.fetched += rows.length;
    await saveProgress(runId, c);
    await sleep(WAIT_MS);
    if (rows.length < PAGE) break;
  }
  return fetched;
}

async function runQuery(
  runId: string,
  params: Record<string, string>,
  addressType: string,
  c: Counters
): Promise<void> {
  const label = JSON.stringify(params);
  const fetched = await fetchQuery(runId, params, addressType, c);
  c.done++;
  console.log(`  ${label} -> ${fetched} records`);

  if (fetched < CAP) {
    await saveProgress(runId, c);
    return;
  }

  // Capped: split by ZIP.
  const zip = params.postal_code ?? "";
  const digits = zip.replace("*", "");
  if (digits.length >= 5) {
    console.warn(`  ! ${label} still hits the cap at 5-digit ZIP; some records may be missing.`);
    return;
  }
  const children: Record<string, string>[] = [];
  if (digits.length === 3) {
    for (let i = 0; i < 100; i++) children.push({ ...params, postal_code: digits + String(i).padStart(2, "0") });
  } else {
    const [lo, hi] = ZIP_RANGES[params.state] ?? [0, 999];
    for (let p = lo; p <= hi; p++) children.push({ ...params, postal_code: String(p).padStart(3, "0") + "*" });
  }
  c.planned += children.length;
  await saveProgress(runId, c);
  for (const child of children) await runQuery(runId, child, addressType, c);
}

async function execute(run: { id: string; source_id: string }) {
  console.log(`\n▶ run ${run.id}`);
  try {
    const [source] = await sql`select id, name, type, config from data_sources where id = ${run.source_id}`;
    if (!source) throw new Error("Data source not found");
    if (source.type !== "npi") throw new Error(`Source type "${source.type}" is not supported by the worker yet`);

    const cfg: any = typeof source.config === "string" ? JSON.parse(source.config) : source.config ?? {};
    const specialties = list(cfg.specialties ?? cfg.taxonomies ?? cfg.taxonomy);
    const states = list(cfg.states ?? cfg.state);
    const places = list(cfg.cities ?? cfg.cities_or_zips ?? cfg.zips ?? cfg.locations);
    const type = String(cfg.providerType ?? cfg.provider_type ?? cfg.kind ?? "").toLowerCase();
    const addressType = String(cfg.addressType ?? cfg.address_type ?? "").toLowerCase().includes("mail")
      ? "MAILING"
      : "LOCATION";

    if (specialties.length === 0) throw new Error("The source has no specialties. The NPI API needs more than a state to search.");
    if (states.length === 0) throw new Error("The source has no states.");

    const base: Record<string, string> = { address_purpose: addressType };
    if (type.includes("org") || type.includes("npi-2")) base.enumeration_type = "NPI-2";
    else if (type.includes("indiv") || type.includes("npi-1")) base.enumeration_type = "NPI-1";

    const queries: Record<string, string>[] = [];
    for (const sp of specialties) {
      for (const st of states) {
        const common = { ...base, taxonomy_description: sp, state: st };
        if (places.length === 0) queries.push(common);
        for (const p of places) {
          queries.push(/^\d/.test(p) ? { ...common, postal_code: p } : { ...common, city: p });
        }
      }
    }

    const c: Counters = { planned: queries.length, done: 0, fetched: 0, added: 0, updated: 0 };
    await saveProgress(run.id, c);
    console.log(`  source "${source.name}" — ${queries.length} planned queries`);

    for (const params of queries) await runQuery(run.id, params, addressType, c);

    await sql`update scrape_runs set status = 'done', finished_at = now() where id = ${run.id}`;
    await sql`update data_sources set last_run_at = now() where id = ${run.source_id}`;
    console.log(`✔ done: ${c.fetched} records, ${c.added} new leads, ${c.updated} updated`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`✖ failed: ${msg}`);
    await sql`update scrape_runs set status = 'failed', error = ${msg}, finished_at = now() where id = ${run.id}`;
  }
}

async function claim() {
  const rows = await sql`
    update scrape_runs set status = 'running', started_at = now()
    where id = (select id from scrape_runs where status = 'queued' order by started_at nulls first limit 1 for update skip locked)
    returning id, source_id`;
  return rows[0] as { id: string; source_id: string } | undefined;
}

async function main() {
  // Fail fast with a readable message if the schema is not what we expect.
  await columns("leads");
  await columns("raw_records");
  // A crash leaves runs in 'running'; re-queue them (the upsert makes a re-run safe).
  const stuck = await sql`update scrape_runs set status = 'queued' where status = 'running' returning id`;
  if (stuck.length) console.log(`Re-queued ${stuck.length} interrupted run(s).`);
  console.log("Worker ready. Waiting for queued runs… (Ctrl+C to stop)");

  let stop = false;
  process.on("SIGINT", () => {
    stop = true;
    console.log("\nStopping after the current page…");
    process.exit(0);
  });

  while (!stop) {
    const run = await claim();
    if (!run) {
      await sleep(3000);
      continue;
    }
    await execute(run);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});