import { CATALOG, RELEASES, SERIES_IDS, type SeriesId } from "./catalog";
import { addDays, addMonths, iso, type Series } from "./series";

const TTL = 15 * 60 * 1000;
const cache = new Map<string, { at: number; value: unknown }>();

/** GET JSON avec délai maximal et une nouvelle tentative. Les erreurs ne contiennent jamais l'URL (clé API). */
async function getJson<T>(url: string): Promise<T> {
  let reason = "erreur réseau";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, {
        signal: AbortSignal.timeout(12_000),
        headers: { accept: "application/json" },
      });
      if (r.ok) return (await r.json()) as T;
      reason = `HTTP ${r.status}`;
      if (r.status !== 429 && r.status < 500) break;
    } catch {
      reason = "erreur réseau ou délai dépassé";
    }
    await new Promise((res) => setTimeout(res, 1200));
  }
  throw new Error(reason);
}

async function cached<T>(
  key: string,
  load: () => Promise<T>,
): Promise<{ value: T; fetchedAt: string }> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL)
    return { value: hit.value as T, fetchedAt: new Date(hit.at).toISOString() };
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return { value, fetchedAt: new Date().toISOString() };
}

async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>) {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

export type Release = { date: string; id: number; name: string };

export async function loadFred() {
  const key = process.env["FRED_API_KEY"];
  const series: Partial<Record<SeriesId, Series>> = {};
  const errors: Record<string, string> = {};
  let fetchedAt = null as string | null;
  if (!key)
    return {
      series,
      errors: { FRED: "FRED_API_KEY manquante" },
      releases: [] as Release[],
      fetchedAt,
    };
  const today = iso(Date.now());

  await pool(SERIES_IDS, 6, async (id) => {
    try {
      const start = addMonths(today, -12 * CATALOG[id].years);
      const r = await cached(`fred:${id}`, async () => {
        const j = await getJson<{ observations: { date: string; value: string }[] }>(
          `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&observation_start=${start}&api_key=${key}&file_type=json&sort_order=asc`,
        );
        const s: Series = j.observations
          .filter((o) => o.value !== "." && o.value !== "")
          .map((o) => [o.date, Number(o.value)]);
        if (!s.length) throw new Error("série vide");
        return s;
      });
      series[id] = r.value;
      if (!fetchedAt || r.fetchedAt < fetchedAt) fetchedAt = r.fetchedAt;
    } catch (e) {
      errors[id] = e instanceof Error ? e.message : "erreur";
    }
  });

  let releases: Release[] = [];
  try {
    const r = await cached(`releases:${today}`, async () => {
      const out: Release[] = [];
      const horizon = addDays(today, 45);
      // 3 pages au maximum : le calendrier FRED mélange des centaines de publications.
      for (let page = 0; page < 3; page++) {
        const j = await getJson<{
          release_dates: { release_id: number; release_name: string; date: string }[];
        }>(
          `https://api.stlouisfed.org/fred/releases/dates?api_key=${key}&file_type=json&include_release_dates_with_no_data=true&realtime_start=${today}&realtime_end=9999-12-31&sort_order=asc&limit=1000&offset=${page * 1000}`,
        );
        for (const d of j.release_dates) {
          const match = RELEASES.find(([re]) => re.test(d.release_name));
          if (
            match &&
            d.date >= today &&
            d.date <= horizon &&
            !out.some((x) => x.date === d.date && x.name === match[1])
          )
            out.push({ date: d.date, id: d.release_id, name: match[1] });
        }
        const lastDate = j.release_dates[j.release_dates.length - 1]?.date;
        if (j.release_dates.length < 1000 || !lastDate || lastDate > horizon) break;
      }
      return out;
    });
    releases = r.value;
  } catch (e) {
    errors["CALENDRIER"] = e instanceof Error ? e.message : "erreur";
  }
  return { series, errors, releases, fetchedAt };
}

export type CotRow = { date: string; long: number; short: number; openInterest: number };
export type CotMarket = { rows: CotRow[]; error: string | null };

async function cot(
  dataset: string,
  code: string,
  longKeys: string[],
  shortKeys: string[],
): Promise<CotMarket> {
  try {
    const r = await cached(`cot:${dataset}:${code}`, async () => {
      const q = new URLSearchParams({
        cftc_contract_market_code: code,
        $order: "report_date_as_yyyy_mm_dd DESC",
        $limit: "60",
      });
      const j = await getJson<Record<string, string>[]>(
        `https://publicreporting.cftc.gov/resource/${dataset}.json?${q}`,
      );
      const pick = (row: Record<string, string>, keys: string[]) => {
        const k = keys.find((x) => row[x] !== undefined);
        return k ? Number(row[k]) : NaN;
      };
      const rows = j
        .map((row) => ({
          date: String(row["report_date_as_yyyy_mm_dd"]).slice(0, 10),
          long: pick(row, longKeys),
          short: pick(row, shortKeys),
          openInterest: Number(row["open_interest_all"]),
        }))
        .filter((x) => Number.isFinite(x.long) && Number.isFinite(x.short))
        .reverse();
      if (!rows.length) throw new Error("aucune ligne");
      return rows;
    });
    return { rows: r.value, error: null };
  } catch (e) {
    return { rows: [], error: e instanceof Error ? e.message : "erreur" };
  }
}

export async function loadCot() {
  const [gold, bitcoin] = await Promise.all([
    cot(
      "72hh-3qpy",
      "088691",
      ["m_money_positions_long_all", "m_money_positions_long"],
      ["m_money_positions_short_all", "m_money_positions_short"],
    ),
    cot(
      "gpe5-46if",
      "133741",
      ["lev_money_positions_long", "lev_money_positions_long_all"],
      ["lev_money_positions_short", "lev_money_positions_short_all"],
    ),
  ]);
  return { gold, bitcoin };
}
