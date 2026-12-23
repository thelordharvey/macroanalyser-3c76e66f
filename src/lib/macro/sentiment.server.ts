// Sentiment des traders particuliers (Myfxbook Community Outlook). Aucune valeur inventée :
// si la source est indisponible, on renvoie une erreur explicite.
export type SentimentRow = {
  symbol: string;
  short: number;
  long: number;
  shortLots?: number;
  longLots?: number;
  shortPositions?: number;
  longPositions?: number;
};
export type SentimentResult = {
  rows: SentimentRow[];
  at: number;
  via: "api" | "page" | null;
  error?: string;
};

export const SENTIMENT_SYMBOLS = ["XAUUSD", "EURUSD", "GBPUSD", "USDJPY"] as const;
const UA = "Mozilla/5.0 (compatible; MacroAnalyser/1.0)";
const TTL = 15 * 60 * 1000; // Myfxbook limite l'API à 1 appel / 15 min
let cache: { at: number; data: SentimentResult } | null = null;
let session: string | null = null;

async function get(url: string): Promise<Response> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 12000);
  try {
    return await fetch(url, { signal: c.signal, headers: { "user-agent": UA } });
  } finally {
    clearTimeout(t);
  }
}

const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : undefined;
};

async function viaApi(email: string, password: string): Promise<SentimentRow[]> {
  const fetchOutlook = async () => {
    if (!session) {
      const l = await (
        await get(
          `https://www.myfxbook.com/api/login.json?email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`,
        )
      ).json();
      if (l?.error || !l?.session) throw new Error(`login Myfxbook : ${l?.message ?? "échec"}`);
      session = String(l.session);
    }
    return (
      await get(
        `https://www.myfxbook.com/api/get-community-outlook.json?session=${encodeURIComponent(session)}`,
      )
    ).json();
  };
  let j = await fetchOutlook();
  if (j?.error) {
    session = null; // session expirée : une seule reconnexion
    j = await fetchOutlook();
  }
  if (j?.error || !Array.isArray(j?.symbols)) throw new Error(`API Myfxbook : ${j?.message ?? "réponse vide"}`);
  const rows: SentimentRow[] = [];
  for (const s of j.symbols) {
    const symbol = String(s.name ?? "").toUpperCase();
    if (!symbol) continue;
    const long = num(s.longPercentage);
    const short = num(s.shortPercentage);
    if (long === undefined || short === undefined) continue;
    rows.push({
      symbol,
      long,
      short,
      longLots: num(s.longVolume),
      shortLots: num(s.shortVolume),
      longPositions: num(s.longPositions),
      shortPositions: num(s.shortPositions),
    });
  }
  return rows;
}

async function viaPage(): Promise<SentimentRow[]> {
  const r = await get("https://www.myfxbook.com/community/outlook");
  if (!r.ok) throw new Error(`page Myfxbook HTTP ${r.status}`);
  const html = await r.text();
  const text = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ");
  const rows: SentimentRow[] = [];
  // Chaque symbole (ex. EURUSD) ouvre un bloc qui va jusqu'au symbole suivant.
  const starts = [...text.matchAll(/>\s*([A-Z]{3,7}|[A-Z0-9.]{3,12})\s*</g)]
    .filter((m) => /^(?=.*[A-Z])[A-Z0-9.]{3,12}$/.test(m[1]))
    .map((m) => ({ sym: m[1], i: m.index ?? 0 }));
  const seen = new Set<string>();
  for (let k = 0; k < starts.length; k++) {
    const { sym, i } = starts[k];
    if (seen.has(sym)) continue;
    const seg = text
      .slice(i, Math.min(i + 2500, starts[k + 1]?.i ?? i + 2500))
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ");
    const pick = (side: "Short" | "Long") =>
      seg.match(new RegExp(`${side}\\s+(\\d{1,3})\\s*%\\s+([\\d,.]+)\\s*lots\\s+([\\d,]+)`, "i"));
    const sh = pick("Short");
    const lg = pick("Long");
    if (!sh || !lg) continue;
    seen.add(sym);
    rows.push({
      symbol: sym,
      short: Number(sh[1]),
      long: Number(lg[1]),
      shortLots: num(sh[2]),
      longLots: num(lg[2]),
      shortPositions: num(sh[3]),
      longPositions: num(lg[3]),
    });
  }
  return rows;
}

export async function loadSentiment(): Promise<SentimentResult> {
  if (cache && Date.now() - cache.at < TTL) return cache.data;
  const email = process.env.MYFXBOOK_EMAIL;
  const password = process.env.MYFXBOOK_PASSWORD;
  const errs: string[] = [];
  let rows: SentimentRow[] = [];
  let via: SentimentResult["via"] = null;
  if (email && password) {
    try {
      rows = await viaApi(email, password);
      via = "api";
    } catch (e) {
      errs.push(e instanceof Error ? e.message : String(e));
    }
  }
  if (!rows.length) {
    try {
      rows = await viaPage();
      via = "page";
    } catch (e) {
      errs.push(e instanceof Error ? e.message : String(e));
    }
  }
  const sane = rows.filter((r) => r.long + r.short >= 98 && r.long + r.short <= 102);
  const data: SentimentResult = { rows: sane, at: Date.now(), via: sane.length ? via : null };
  if (!sane.length) data.error = errs.join(" · ") || "aucune donnée lisible";
  if (sane.length) cache = { at: Date.now(), data };
  return data;
}
