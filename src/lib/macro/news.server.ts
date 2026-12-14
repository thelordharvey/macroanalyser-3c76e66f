// Flux d'actualités pour le terminal : lus côté serveur, jamais inventés.
// Sources : Réserve fédérale, Bloomberg, CNN, BBC, CNBC, MarketWatch, Yahoo Finance (flux RSS publics : titres + lien), GDELT (index d'articles de presse mondial).
// Chaque source qui échoue est signalée telle quelle ; aucune valeur de remplacement.

export type NewsLang = "en" | "fr";
export type NewsCat = "fed" | "inflation" | "emploi" | "chine" | "geo" | "marches";
export type NewsItem = {
  id: string;
  title: string;
  url: string;
  source: string;
  ts: number; // ms epoch
  cat: NewsCat;
  impact: 1 | 2 | 3;
  region: "us" | "chine" | "monde";
};
export type NewsResult = {
  items: NewsItem[];
  fetchedAt: string;
  sources: { name: string; ok: boolean; count: number; error?: string }[];
};

const UA = "Mozilla/5.0 (compatible; MacroAnalyser/1.0)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string, ms = 9000): Promise<string> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { "user-agent": UA, accept: "*/*" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
}

type Raw = { title: string; url: string; source: string; ts: number; hint?: string };

function parseRss(xml: string, source: string): Raw[] {
  const out: Raw[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const b = m[0];
    const title = tag(b, "title");
    const url = tag(b, "link") || tag(b, "guid");
    const ts = Date.parse(tag(b, "pubDate"));
    if (title && url && Number.isFinite(ts)) {
      out.push({ title, url, source, ts, hint: `${tag(b, "category")} ${tag(b, "description")}` });
    }
  }
  return out;
}

function parseGdelt(txt: string): Raw[] {
  const j = JSON.parse(txt) as {
    articles?: { url: string; title: string; seendate: string; domain: string }[];
  };
  const out: Raw[] = [];
  for (const a of j.articles ?? []) {
    const m = a.seendate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    if (!m || !a.title || !a.url) continue;
    const ts = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    out.push({ title: a.title.replace(/\s+/g, " ").trim(), url: a.url, source: a.domain, ts });
  }
  return out;
}

// --- Classement : thème + niveau d'impact (règles lisibles, pas de boîte noire) ---
const RULES: { cat: NewsCat; re: RegExp; base: 1 | 2 | 3 }[] = [
  {
    cat: "fed",
    base: 3,
    re: /\b(fed|fomc|powell|warsh|federal reserve|rate (hike|cut|decision)|interest rates?|basis points?|dot plot|waller|bowman|cook|jefferson|taux directeurs?|réserve fédérale|banque centrale américaine)\b/i,
  },
  {
    cat: "chine",
    base: 3,
    re: /\b(china|chinese|beijing|xi jinping|yuan|renminbi|taiwan|rare earths?|tariffs?|trade war|trade truce|export controls?|chine|chinois|pékin|droits de douane|guerre commerciale|terres rares|taïwan)\b/i,
  },
  {
    cat: "inflation",
    base: 2,
    re: /\b(inflation|cpi|ppi|pce|consumer prices?|producer prices?|prix à la consommation|indice des prix)\b/i,
  },
  {
    cat: "emploi",
    base: 2,
    re: /\b(jobs?|payrolls?|unemployment|jobless|labor market|labour market|emploi|chômage|créations? d'emplois)\b/i,
  },
  {
    cat: "geo",
    base: 2,
    re: /\b(iran|israel|gaza|ukraine|russia|sanctions?|missile|strait of hormuz|hormuz|opec|oil|crude|war|ceasefire|nato|guerre|pétrole|cessez-le-feu|russie|israël)\b/i,
  },
  {
    cat: "marches",
    base: 1,
    re: /\b(gold|treasury|treasuries|yields?|dollar|dxy|stocks?|wall street|s&p|nasdaq|bond|or\b|rendements?|obligations?|bourse)\b/i,
  },
];
const BOOST =
  /\b(emergency|surprise|unexpected|raises?|hikes?|cuts?|slash|sanctions?|ban|retaliat\w*|escalat\w*|plunge\w*|surge\w*|soar\w*|crash\w*|default|shutdown|record|collapse|urgence|surprise|relève|baisse|relèvement|escalade|chute|flambée)\b/i;
const CN = /\b(china|chinese|beijing|chine|chinois|pékin|yuan|taiwan|taïwan)\b/i;
// Ne garde que ce qui touche vraiment la Fed, les États-Unis, la Chine ou le marché.
const RELEVANT =
  /\b(u\.?s\.?|united states|american|america|washington|trump|white house|treasury|fed|fomc|wall street|dollar|états-unis|américain|etats-unis|maison blanche|china|chinese|beijing|chine|chinois|pékin|tariffs?|droits de douane|gold|or\b)\b/i;

export function classify(r: Raw): NewsItem | null {
  const text = `${r.title} ${r.hint ?? ""}`;
  const rule = RULES.find((x) => x.re.test(text));
  if (!rule) return null;
  if (!RELEVANT.test(text) && rule.cat !== "fed" && rule.cat !== "geo" && rule.cat !== "marches") return null;
  let impact = rule.base as number;
  if (BOOST.test(r.title)) impact += 1;
  if (rule.cat === "marches" && !BOOST.test(r.title)) impact = 1;
  const region = CN.test(text) ? "chine" : /\b(u\.?s\.?|american|fed|fomc|trump|treasury|états-unis|américain)\b/i.test(text) ? "us" : "monde";
  return {
    id: `${r.source}|${r.ts}|${r.title.slice(0, 60)}`,
    title: r.title,
    url: r.url,
    source: r.source.replace(/^www\./, ""),
    ts: r.ts,
    cat: rule.cat,
    impact: Math.max(1, Math.min(3, impact)) as 1 | 2 | 3,
    region,
  };
}

const GD = "https://api.gdeltproject.org/api/v2/doc/doc";
const gdelt = (q: string, lang: NewsLang) =>
  `${GD}?query=${encodeURIComponent(`${q} sourcelang:${lang === "fr" ? "french" : "english"}`)}&mode=artlist&format=json&maxrecords=60&sort=datedesc&timespan=1d`;

const QUERIES: Record<NewsLang, string[]> = {
  en: [
    '("Federal Reserve" OR FOMC OR "Treasury yields" OR "rate hike" OR "US inflation" OR "US jobs")',
    '(("US China" OR "China tariffs" OR "trade truce" OR "rare earths" OR Beijing) OR (Iran OR Hormuz OR sanctions OR OPEC))',
  ],
  fr: [
    '("Réserve fédérale" OR Fed OR "taux directeurs" OR "inflation américaine" OR "emploi américain")',
    '(("États-Unis Chine" OR "droits de douane" OR "terres rares" OR Pékin) OR (Iran OR Ormuz OR sanctions OR OPEP))',
  ],
};

let cache: { at: number; lang: NewsLang; data: NewsResult } | null = null;
let lastGdelt = 0;

export async function loadNews(lang: NewsLang): Promise<NewsResult> {
  if (cache && cache.lang === lang && Date.now() - cache.at < 55_000) return cache.data;
  const sources: NewsResult["sources"] = [];
  const raw: Raw[] = [];

  const gn = (q: string) =>
    `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:2d")}&hl=en-US&gl=US&ceid=US:en`;
  // [nom affiché, URL, domaine/source, titre à nettoyer ("- Bloomberg")]
  const rss: [string, string, string][] = [
    ["Réserve fédérale · communiqués", "https://www.federalreserve.gov/feeds/press_all.xml", "federalreserve.gov"],
    ["Réserve fédérale · discours", "https://www.federalreserve.gov/feeds/speeches_and_testimony.xml", "federalreserve.gov"],
    ["Bloomberg · marchés", "https://feeds.bloomberg.com/markets/news.rss", "bloomberg.com"],
    ["Bloomberg · économie", "https://feeds.bloomberg.com/economics/news.rss", "bloomberg.com"],
    ["Bloomberg · politique", "https://feeds.bloomberg.com/politics/news.rss", "bloomberg.com"],
    ["Bloomberg · via Google News", gn("site:bloomberg.com (Fed OR China OR tariffs OR Treasury OR inflation OR oil OR markets)"), "bloomberg.com"],
    ["CNN · économie", "http://rss.cnn.com/rss/money_news_economy.rss", "cnn.com"],
    ["CNN · marchés", "http://rss.cnn.com/rss/money_markets.rss", "cnn.com"],
    ["CNN · via Google News", gn("site:cnn.com (Fed OR China OR tariffs OR economy OR markets OR Iran OR oil)"), "cnn.com"],
    ["BBC · économie", "https://feeds.bbci.co.uk/news/business/rss.xml", "bbc.com"],
    ["BBC · monde", "https://feeds.bbci.co.uk/news/world/rss.xml", "bbc.com"],
    ["CNBC · économie", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258", "cnbc.com"],
    ["CNBC · finance", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664", "cnbc.com"],
    ["MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories", "marketwatch.com"],
    ["Yahoo Finance", "https://finance.yahoo.com/news/rssindex", "finance.yahoo.com"],
  ];
  const rssJob = Promise.all(
    rss.map(async ([name, url, dom]) => {
      try {
        const items = parseRss(await get(url, 10000), dom).map((x) => ({
          ...x,
          title: x.title.replace(/\s+[-–|]\s+(Bloomberg(\.com)?|CNN( Business)?|CNBC|BBC News)$/i, ""),
        }));
        raw.push(...items);
        sources.push({ name, ok: items.length > 0, count: items.length, error: items.length ? undefined : "flux vide" });
      } catch (e) {
        sources.push({ name, ok: false, count: 0, error: e instanceof Error ? e.message : String(e) });
      }
    }),
  );

  // GDELT limite à ~1 requête / 5 s : on les espace, en parallèle des flux RSS.
  const gdeltJob = (async () => {
    for (const [i, q] of QUERIES[lang].entries()) {
      const name = `GDELT · requête ${i + 1}`;
      try {
        const wait = lastGdelt + 5200 - Date.now();
        if (wait > 0) await sleep(wait);
        lastGdelt = Date.now();
        const items = parseGdelt(await get(gdelt(q, lang), 12000));
        raw.push(...items);
        sources.push({ name, ok: true, count: items.length });
      } catch (e) {
        sources.push({ name, ok: false, count: 0, error: e instanceof Error ? e.message : String(e) });
      }
    }
  })();
  await Promise.all([rssJob, gdeltJob]);

  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const r of raw.sort((a, b) => b.ts - a.ts)) {
    if (r.ts > Date.now() + 5 * 60_000) continue;
    const it = classify(r);
    if (!it) continue;
    const k = it.title.toLowerCase().replace(/[^a-z0-9àâçéèêëîïôûùüÿ]+/g, " ").slice(0, 70);
    if (seen.has(k)) continue;
    seen.add(k);
    items.push(it);
  }
  const data: NewsResult = {
    items: items.slice(0, 120),
    fetchedAt: new Date().toISOString(),
    sources,
  };
  if (sources.some((s) => s.ok)) cache = { at: Date.now(), lang, data };
  return data;
}
