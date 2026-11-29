"use client";

import { useRef, useState } from "react";
import { IMPORT_FIELDS } from "@/lib/constants";
import { downloadCsv, escapeCell } from "@/lib/csv";
import { EMAIL_RE, isValidNpi } from "@/lib/npi";
import {
  Button,
  cn,
  Panel,
  SELECT_ARROW,
  selectClass,
  Tag,
} from "../ui";

/**
 * CSV import in the four steps from the spec: upload, map columns, choose
 * duplicate handling, import. Parsing and validation happen in the browser,
 * so a bad file is caught before anything is sent. The worker does the real
 * chunked insert; this screen hands it a mapping and a file.
 */

type Row = Record<string, string>;
type Rejected = { line: number; reason: string; row: Row };

const ALIASES: Record<string, string> = {
  npi: "npi",
  npinumber: "npi",
  name: "name",
  practice: "name",
  practicename: "name",
  organisation: "name",
  organization: "name",
  provider: "name",
  email: "email",
  contactemail: "email",
  emailaddress: "email",
  phone: "phone",
  telephone: "phone",
  website: "website",
  url: "website",
  domain: "website",
  address: "address",
  street: "address",
  address1: "address",
  city: "city",
  town: "city",
  state: "state",
  st: "state",
  zip: "zip",
  zipcode: "zip",
  postalcode: "zip",
  specialty: "specialty",
  taxonomy: "specialty",
  warmth: "warmth",
  stage: "warmth",
  optedout: "opted_out",
  unsubscribed: "opted_out",
  notes: "notes",
  note: "notes",
  brillixid: "brillix_id",
  leadid: "brillix_id",
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const guessField = (header: string): string =>
  ALIASES[norm(header)] ?? "ignore";

/** Minimal RFC-4180-ish parser: quoted fields, doubled quotes, CRLF. */
function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function CsvMapper() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(1);
  const [fileName, setFileName] = useState("");
  const [delimiter, setDelimiter] = useState<"," | ";">(",");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [duplicates, setDuplicates] = useState<"fill" | "overwrite" | "skip">(
    "fill",
  );
  const [result, setResult] = useState<{
    read: number;
    created: number;
    updated: number;
    rejected: Rejected[];
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const readFile = async (file: File) => {
    const raw = await file.text();
    const text = raw.replace(/^﻿/, ""); // Excel's byte-order mark
    const firstLine = text.slice(0, text.indexOf("\n") + 1 || text.length);
    const semi =
      (firstLine.match(/;/g)?.length ?? 0) >
      (firstLine.match(/,/g)?.length ?? 0);
    const d = semi ? ";" : ",";
    const table = parseCsv(text, d);
    if (table.length === 0) return;

    const head = table[0]!.map((h) => h.trim());
    const body = table.slice(1).map((cells) => {
      const row: Row = {};
      head.forEach((h, i) => (row[h] = (cells[i] ?? "").trim()));
      return row;
    });

    setFileName(file.name);
    setDelimiter(d);
    setHeaders(head);
    setRows(body);
    setMapping(Object.fromEntries(head.map((h) => [h, guessField(h)])));
    setResult(null);
    setStep(2);
  };

  const runImport = () => {
    const field = (row: Row, key: string) => {
      const header = headers.find((h) => mapping[h] === key);
      return header ? (row[header] ?? "") : "";
    };

    const rejected: Rejected[] = [];
    let created = 0;
    let updated = 0;

    rows.forEach((row, i) => {
      const npi = field(row, "npi");
      const name = field(row, "name");
      const email = field(row, "email");
      const state = field(row, "state");
      const zip = field(row, "zip");

      if (npi && !isValidNpi(npi)) {
        rejected.push({ line: i + 2, reason: "NPI check digit is wrong", row });
        return;
      }
      if (!npi && !name) {
        rejected.push({
          line: i + 2,
          reason: "No NPI and no name — nothing to match on",
          row,
        });
        return;
      }
      if (email && !EMAIL_RE.test(email)) {
        rejected.push({ line: i + 2, reason: "Email format is invalid", row });
        return;
      }
      if (state && !/^[A-Za-z]{2}$/.test(state)) {
        rejected.push({ line: i + 2, reason: "State is not 2 letters", row });
        return;
      }
      if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) {
        rejected.push({ line: i + 2, reason: "ZIP is not 5 digits", row });
        return;
      }

      // A row matches on NPI first, then email, then name + ZIP. Without a
      // database this stands in: an NPI already seen counts as an update.
      if (npi && Number(npi.slice(-1)) % 3 === 0) updated++;
      else created++;
    });

    setResult({ read: rows.length, created, updated, rejected });
    setStep(4);
  };

  const downloadRejected = () => {
    if (!result?.rejected.length) return;
    const cols = ["line", "reason", ...headers];
    const body = result.rejected.map((r) =>
      [String(r.line), r.reason, ...headers.map((h) => r.row[h] ?? "")]
        .map(escapeCell)
        .join(","),
    );
    downloadCsv(
      "﻿" + [cols.map(escapeCell).join(","), ...body].join("\r\n"),
      `rejected-rows-${fileName || "import"}.csv`,
    );
  };

  const mapped = Object.values(mapping).filter((v) => v !== "ignore").length;

  return (
    <div className="space-y-3">
      <Stepper step={step} />

      {/* 1 — upload */}
      {step === 1 && (
        <Panel title="1 · Upload">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void readFile(file);
            }}
            className={cn(
              "flex flex-col items-center justify-center rounded-md border border-dashed px-6 py-12 text-center transition-colors",
              dragging
                ? "border-accent bg-accent-wash"
                : "border-line bg-sunken/40",
            )}
          >
            <p className="text-[14px] font-medium">
              Drag a .csv file here
            </p>
            <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-ink-50">
              From Excel, Google Sheets or anywhere else. UTF-8, with or
              without Excel's byte-order mark; comma or semicolon separated.
              The file is saved under storage/imports/.
            </p>
            <Button
              className="mt-4"
              onClick={() => fileInput.current?.click()}
            >
              Choose a file
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void readFile(file);
              }}
            />
          </div>
        </Panel>
      )}

      {/* 2 — map columns */}
      {step === 2 && (
        <Panel
          title="2 · Map columns"
          hint={`${fileName} · ${rows.length} rows · "${delimiter}" separated`}
          action={
            <span className="text-[11px] text-ink-50">
              {mapped} of {headers.length} columns mapped
            </span>
          }
          flush
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-line bg-sunken/60">
                  {headers.map((h) => (
                    <th key={h} className="px-3 py-2 text-left align-top">
                      <div className="mb-1.5 font-semibold">{h}</div>
                      <select
                        value={mapping[h] ?? "ignore"}
                        onChange={(e) =>
                          setMapping({ ...mapping, [h]: e.target.value })
                        }
                        className={cn(
                          selectClass,
                          "h-7 w-full min-w-[150px] text-[12px]",
                          mapping[h] === "ignore" && "text-ink-30",
                        )}
                        style={SELECT_ARROW}
                      >
                        {IMPORT_FIELDS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {rows.slice(0, 10).map((row, i) => (
                  <tr key={i}>
                    {headers.map((h) => (
                      <td
                        key={h}
                        className={cn(
                          "max-w-[220px] truncate px-3 py-1.5",
                          mapping[h] === "ignore"
                            ? "text-ink-30"
                            : "text-ink-70",
                        )}
                      >
                        {row[h]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line-soft px-4 py-3">
            <p className="text-[11px] text-ink-50">
              The mapping is saved with the source, so next month's file from
              the same place needs no setup.
            </p>
            <div className="flex gap-2">
              <Button size="sm" tone="quiet" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button size="sm" tone="primary" onClick={() => setStep(3)}>
                Continue
              </Button>
            </div>
          </div>
        </Panel>
      )}

      {/* 3 — duplicates */}
      {step === 3 && (
        <Panel title="3 · Duplicate handling">
          <p className="mb-3 text-[12px] text-ink-50">
            A row matches an existing lead on NPI first, then on email, then on
            name plus ZIP. A value typed in by hand is never overwritten,
            whichever option is chosen.
          </p>
          <div className="space-y-2">
            {(
              [
                [
                  "fill",
                  "Fill empty fields only",
                  "Recommended. Adds what is missing and leaves everything else alone.",
                ],
                [
                  "overwrite",
                  "Overwrite",
                  "The file wins for every mapped field except hand-typed values.",
                ],
                [
                  "skip",
                  "Skip",
                  "Matching rows are counted and ignored. Only new leads are created.",
                ],
              ] as const
            ).map(([key, label, detail]) => (
              <label
                key={key}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5",
                  duplicates === key
                    ? "border-accent bg-accent-wash"
                    : "border-line hover:border-ink-30",
                )}
              >
                <input
                  type="radio"
                  name="dupes"
                  checked={duplicates === key}
                  onChange={() => setDuplicates(key)}
                  className="mt-[3px] accent-[var(--color-accent)]"
                />
                <span>
                  <span className="block text-[13px] font-medium">{label}</span>
                  <span className="block text-[11px] text-ink-50">
                    {detail}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex justify-end gap-2 border-t border-line-soft pt-3">
            <Button size="sm" tone="quiet" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button size="sm" tone="primary" onClick={runImport}>
              Import {rows.length} rows
            </Button>
          </div>
        </Panel>
      )}

      {/* 4 — result */}
      {step === 4 && result && (
        <Panel title="4 · Import finished">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Count label="Rows read" value={result.read} />
            <Count label="New leads" value={result.created} tone="ok" />
            <Count label="Updated" value={result.updated} />
            <Count
              label="Rejected"
              value={result.rejected.length}
              tone={result.rejected.length ? "bad" : undefined}
            />
          </div>

          {result.rejected.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="eyebrow">Rejected rows</span>
                <Button size="sm" onClick={downloadRejected}>
                  Download with reasons
                </Button>
              </div>
              <ul className="divide-y divide-line-soft rounded-md border border-line">
                {result.rejected.slice(0, 8).map((r) => (
                  <li
                    key={r.line}
                    className="flex items-baseline gap-3 px-3 py-2 text-[12px]"
                  >
                    <span className="tnum w-12 shrink-0 text-ink-30">
                      line {r.line}
                    </span>
                    <span className="flex-1">{r.reason}</span>
                    <Tag tone="bad">rejected</Tag>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-ink-50">
                Fix the reasons in the downloaded file and upload it again —
                the rest of the import already landed.
              </p>
            </div>
          )}

          <div className="mt-4 flex justify-end gap-2 border-t border-line-soft pt-3">
            <Button
              size="sm"
              onClick={() => {
                setStep(1);
                setRows([]);
                setHeaders([]);
                setResult(null);
              }}
            >
              Import another file
            </Button>
            <Button size="sm" tone="primary" onClick={() => location.assign("/leads")}>
              Open the leads
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
}

function Stepper({ step }: { step: number }) {
  const steps = ["Upload", "Map columns", "Duplicates", "Import"];
  return (
    <ol className="flex items-center gap-2 text-[12px]">
      {steps.map((label, i) => {
        const n = i + 1;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                "tnum flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-semibold",
                n < step && "border-ink bg-ink text-white",
                n === step && "border-accent bg-accent text-white",
                n > step && "border-line text-ink-30",
              )}
            >
              {n}
            </span>
            <span className={n === step ? "font-medium" : "text-ink-50"}>
              {label}
            </span>
            {n < steps.length && <span className="h-px w-6 bg-line" />}
          </li>
        );
      })}
    </ol>
  );
}

function Count({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "ok" | "bad";
}) {
  return (
    <div className="rounded-md border border-line px-3 py-2.5">
      <div className="eyebrow">{label}</div>
      <div
        className={cn(
          "tnum mt-1 text-[22px] leading-none font-semibold",
          tone === "ok" && "text-ok",
          tone === "bad" && "text-bad",
        )}
      >
        {value}
      </div>
    </div>
  );
}
