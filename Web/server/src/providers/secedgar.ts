// SEC EDGAR — insider transactions (Form 4), straight from the primary source.
// Free, no key, no rate-limit games (SEC just asks for an identifying User-Agent
// and stays under ~10 req/s, both trivially satisfied here).
import { XMLParser } from "fast-xml-parser";
import { inflateRawSync } from "node:zlib";
import { mapWithConcurrency } from "../concurrency.js";

// SEC rejects requests whose User-Agent doesn't look like "<app/company> <contact-email>" —
// a bare product name or URL gets a flat 403, so this exact shape matters. SEC uses it to
// reach whoever's operating a deployment if their traffic misbehaves, so self-hosters should
// set SEC_EDGAR_CONTACT to their own email; this default is just enough to pass the check.
const UA = `OpenTerminal ${process.env.SEC_EDGAR_CONTACT ?? "ertassellireplay@gmail.com"}`;
const parser = new XMLParser({ ignoreAttributes: false });

async function edgarFetch(url: string): Promise<any> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`sec edgar ${res.status} for ${url}`);
  return res.json();
}

let tickerMap: Map<string, string> | null = null;

/** Ticker -> zero-padded 10-digit CIK, from SEC's full company list (cached in-process). */
async function resolveCik(symbol: string): Promise<string | null> {
  if (!tickerMap) {
    const data = await edgarFetch("https://www.sec.gov/files/company_tickers.json");
    tickerMap = new Map();
    for (const row of Object.values(data) as Array<{ ticker: string; cik_str: number }>) {
      tickerMap.set(row.ticker.toUpperCase(), String(row.cik_str).padStart(10, "0"));
    }
  }
  return tickerMap.get(symbol.toUpperCase()) ?? null;
}

export type InsiderTransaction = {
  filingDate: string; // ISO
  transactionDate: string; // ISO
  ownerName: string;
  ownerTitle: string | null;
  isDirector: boolean;
  isOfficer: boolean;
  isTenPercentOwner: boolean;
  transactionCode: string;
  acquiredDisposed: "A" | "D" | null;
  shares: number | null;
  pricePerShare: number | null;
  value: number | null;
  sharesOwnedAfter: number | null;
};

type FilingRef = { accessionNumber: string; filingDate: string; primaryDocument: string };

async function recentForm4Filings(cik: string, limit: number): Promise<FilingRef[]> {
  const data = await edgarFetch(`https://data.sec.gov/submissions/CIK${cik}.json`);
  const recent = data?.filings?.recent;
  if (!recent) return [];
  const out: FilingRef[] = [];
  for (let i = 0; i < recent.form.length && out.length < limit; i++) {
    if (recent.form[i] !== "4") continue;
    out.push({
      accessionNumber: recent.accessionNumber[i],
      filingDate: recent.filingDate[i],
      primaryDocument: recent.primaryDocument[i],
    });
  }
  return out;
}

function num(v: unknown): number | null {
  const n = Number(v);
  return isFinite(n) ? n : null;
}

async function parseForm4(cik: string, filing: FilingRef): Promise<InsiderTransaction[]> {
  const accessionNoDashes = filing.accessionNumber.replace(/-/g, "");
  // primaryDocument is the XSLT-rendered viewer path (e.g. "xslF345X06/form4.xml") —
  // the raw data XML sits at the accession folder root under its own filename.
  const filename = filing.primaryDocument.split("/").pop();
  const url = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accessionNoDashes}/${filename}`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return [];
  const xml = await res.text();
  const doc = parser.parse(xml)?.ownershipDocument;
  if (!doc) return [];

  const owner = doc.reportingOwner;
  const ownerName: string = owner?.reportingOwnerId?.rptOwnerName ?? "Unknown";
  const rel = owner?.reportingOwnerRelationship ?? {};
  const isDirector = rel.isDirector === "1" || rel.isDirector === true;
  const isOfficer = rel.isOfficer === "1" || rel.isOfficer === true;
  const isTenPercentOwner = rel.isTenPercentOwner === "1" || rel.isTenPercentOwner === true;
  const ownerTitle: string | null = rel.officerTitle || null;

  // Open-market buys/sells only (nonDerivativeTable) — grants/option exercises live in
  // derivativeTable and are routine compensation, not the signal people watch this for.
  const raw = doc.nonDerivativeTable?.nonDerivativeTransaction;
  if (!raw) return [];
  const rows = Array.isArray(raw) ? raw : [raw];

  return rows.map((r: any): InsiderTransaction => {
    const shares = num(r.transactionAmounts?.transactionShares?.value);
    const price = num(r.transactionAmounts?.transactionPricePerShare?.value);
    return {
      filingDate: filing.filingDate,
      transactionDate: r.transactionDate?.value ?? filing.filingDate,
      ownerName,
      ownerTitle,
      isDirector,
      isOfficer,
      isTenPercentOwner,
      transactionCode: r.transactionCoding?.transactionCode ?? "?",
      acquiredDisposed: r.transactionAmounts?.transactionAcquiredDisposedCode?.value ?? null,
      shares,
      pricePerShare: price,
      value: shares !== null && price !== null ? shares * price : null,
      sharesOwnedAfter: num(r.postTransactionAmounts?.sharesOwnedFollowingTransaction?.value),
    };
  });
}

// Bounds how many of a single request's Form 4 filings are fetched from
// sec.gov at once, so one call to insiderTransactions() can't burst past the
// ~10 req/s SEC asks callers to stay under (see file header).
const SEC_FETCH_CONCURRENCY = 5;

/** Most recent open-market insider transactions for a symbol, newest first. */
export async function insiderTransactions(symbol: string, filingLimit = 20): Promise<InsiderTransaction[]> {
  const cik = await resolveCik(symbol);
  if (!cik) return [];
  const filings = await recentForm4Filings(cik, filingLimit);
  const parsed = await mapWithConcurrency(filings, SEC_FETCH_CONCURRENCY, (f) => parseForm4(cik, f).catch(() => []));
  return parsed.flat().sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
}

export type SecEarningsQuarter = {
  fiscalQuarterEnding: string;
  dateReported: number;
  eps: number | null;
  consensusForecast: number | null;
  surprisePercent: number | null;
  revenue: number | null;
  dayAfterChangePercent: number | null;
};

/** Official SEC EDGAR XBRL quarterly EPS & Revenue facts (free, reliable fallback). */
export async function earningsFacts(symbol: string): Promise<SecEarningsQuarter[]> {
  const cik = await resolveCik(symbol);
  if (!cik) return [];
  const data = await edgarFetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`);
  const usGaap = data?.facts?.["us-gaap"];
  if (!usGaap) return [];

  const epsUnits =
    usGaap?.EarningsPerShareDiluted?.units?.["USD/shares"] ??
    usGaap?.EarningsPerShareBasic?.units?.["USD/shares"] ??
    [];
  const revUnits =
    usGaap?.RevenueFromContractWithCustomerExcludingAssessedTax?.units?.USD ??
    usGaap?.Revenues?.units?.USD ??
    usGaap?.SalesRevenueNet?.units?.USD ??
    [];

  const revByEnd = new Map<string, number>();
  for (const r of revUnits as Array<any>) {
    if ((r.form === "10-Q" || r.form === "10-K") && typeof r.val === "number" && r.end) {
      revByEnd.set(String(r.end), r.val);
    }
  }

  const seen = new Set<string>();
  const rows: SecEarningsQuarter[] = [];
  const filtered = (epsUnits as Array<any>)
    .filter((x) => (x.form === "10-Q" || x.form === "10-K") && typeof x.val === "number" && x.end && x.filed)
    .sort((a, b) => String(b.end).localeCompare(String(a.end)));

  for (const x of filtered) {
    const key = `${x.end}-${x.fp ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const filedTs = Math.floor(new Date(String(x.filed) + "T00:00:00Z").getTime() / 1000);
    rows.push({
      fiscalQuarterEnding: String(x.end),
      dateReported: Number.isFinite(filedTs) ? filedTs : 0,
      eps: Number(x.val),
      consensusForecast: null,
      surprisePercent: null,
      revenue: revByEnd.get(String(x.end)) ?? null,
      dayAfterChangePercent: null,
    });
    if (rows.length >= 8) break;
  }
  return rows;
}

export type CongressFiling = {
  docId: string;
  year: number;
  filingDate: string;
  representative: string;
  stateDistrict: string;
  filingType: string;
  pdfUrl: string;
};

/** Extract the first .xml file from a standard ZIP archive using Node's built-in zlib. */
function extractXmlFromZip(buf: Buffer): string | null {
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const compression = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const fileNameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const fileName = buf.subarray(nameStart, nameStart + fileNameLen).toString("utf8");
    const dataStart = nameStart + fileNameLen + extraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buf.length) break;
    if (fileName.toLowerCase().endsWith(".xml")) {
      const slice = buf.subarray(dataStart, dataEnd);
      if (compression === 0) return slice.toString("utf8");
      if (compression === 8) return inflateRawSync(slice).toString("utf8");
    }
    offset = dataEnd;
  }
  return null;
}

/** Official US House Clerk Periodic Transaction Reports (STOCK Act stock trades by Congress members). */
export async function houseCongressFilings(limit = 120): Promise<CongressFiling[]> {
  const nowYear = new Date().getUTCFullYear();
  const years = [nowYear, nowYear - 1];
  const results: CongressFiling[] = [];

  for (const year of years) {
    if (results.length >= limit) break;
    try {
      const res = await fetch(
        `https://disclosures-clerk.house.gov/public_disc/financial-pdfs/${year}FD.zip`,
        { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      const xml = extractXmlFromZip(buf);
      if (!xml) continue;
      const parsed = parser.parse(xml);
      const members = parsed?.FinancialDisclosure?.Member;
      const list = Array.isArray(members) ? members : members ? [members] : [];
      const ptrs = list
        .filter((m: any) => String(m?.FilingType ?? "").toUpperCase() === "P" && m?.DocID)
        .map((m: any) => {
          const first = String(m.First ?? "").trim();
          const last = String(m.Last ?? "").trim();
          const docId = String(m.DocID).trim();
          const rawDate = String(m.FilingDate ?? "").trim();
          return {
            docId,
            year,
            filingDate: rawDate,
            representative: `${first} ${last}`.trim() || "Member of Congress",
            stateDistrict: String(m.StateDst ?? "").trim(),
            filingType: "Periodic Transaction Report (PTR)",
            pdfUrl: `https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/${year}/${docId}.pdf`,
          };
        })
        .sort((a: CongressFiling, b: CongressFiling) => {
          const ta = Date.parse(a.filingDate) || 0;
          const tb = Date.parse(b.filingDate) || 0;
          return tb - ta;
        });
      results.push(...ptrs);
    } catch {
      // try previous year
    }
  }
  return results.slice(0, limit);
}
