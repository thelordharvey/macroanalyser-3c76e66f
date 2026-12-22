import {
  diffN,
  frDate,
  ageDays,
  avgLast,
  clip,
  fmt,
  join,
  last,
  pctN,
  pearson,
  signed,
  type Series,
} from "./series";
import { FOMC_DECISIONS, isStale } from "./catalog";
import type { computeRisk, Data } from "./risk";
import type { Fed } from "./fed";
import type { computeGold } from "./analysis";
import type { Release } from "./load.server";

export type Dir = 1 | 0 | -1;
export const dirOf = (v: number | null, t = 0.2): Dir | null =>
  v === null ? null : v >= t ? 1 : v <= -t ? -1 : 0;
export const dirWord = (d: Dir | null) =>
  d === null ? "Indisponible" : d > 0 ? "Haussier" : d < 0 ? "Baissier" : "Neutre";

/* ───────── Des taux vers la Bourse, l'or et le dollar ───────── */
export function computeTransmission(d: Data, today: string) {
  const get = (id: keyof Data): Series => (isStale(d, id, today) ? [] : (d[id] ?? []));
  const bp = (v: number | null) => (v === null ? null : v * 100);
  const ten = bp(diffN(get("DGS10"), 20));
  const real = bp(diffN(get("DFII10"), 20));
  const infl = bp(diffN(get("T10YIE"), 20));
  const sp = pctN(get("SP500"), 20);
  const hy = bp(diffN(get("BAMLH0A0HYM2"), 20));
  const usd = pctN(get("DTWEXBGS"), 20);
  const pairs = join(get("SP500"), get("DGS10")).slice(-61);
  const x = pairs.slice(1).map((p, i) => p[1] / pairs[i][1] - 1);
  const y = pairs.slice(1).map((p, i) => p[2] - pairs[i][2]);
  const corr = x.length >= 40 ? pearson(x, y) : null;

  type Verdict = { title: string; plain: string; stocks: Dir; gold: Dir; dollar: Dir };
  let verdict: Verdict | null = null;
  if (ten !== null && real !== null && infl !== null && sp !== null && hy !== null) {
    if (Math.abs(ten) < 10)
      verdict = {
        title: "Taux calmes",
        plain:
          "Le taux à 10 ans a peu bougé sur 20 séances : en ce moment, les taux ne sont pas le moteur principal.",
        stocks: 0,
        gold: 0,
        dollar: 0,
      };
    else if (ten > 0 && Math.abs(real) >= Math.abs(infl)) {
      verdict =
        sp > 0 && hy <= 0
          ? {
              title: "Hausse des taux absorbée",
              plain:
                "Les taux montent, mais la Bourse monte aussi et le crédit reste détendu : le marché y voit surtout de la croissance. À surveiller si la hausse s'accélère.",
              stocks: 0,
              gold: -1,
              dollar: 1,
            }
          : {
              title: "Hausse du taux réel : vent contraire",
              plain:
                "Le rendement après inflation monte. Les obligations deviennent plus attractives et les bénéfices futurs valent moins aujourd'hui : pression sur les actions et sur l'or, soutien au dollar.",
              stocks: -1,
              gold: -1,
              dollar: 1,
            };
    } else if (ten > 0)
      verdict = {
        title: "Hausse portée par l'inflation",
        plain:
          "Les taux montent surtout parce que le marché attend plus d'inflation : la Fed risque d'être plus dure. Défavorable aux actions ; l'or est partagé entre protection contre l'inflation et taux plus élevés.",
        stocks: -1,
        gold: 0,
        dollar: 0,
      };
    else if (sp < 0 && hy > 0)
      verdict = {
        title: "Fuite vers la sécurité",
        plain:
          "Les taux baissent pendant que la Bourse recule et que le crédit se tend : les investisseurs achètent des obligations par peur. Climat risk-off, souvent favorable à l'or.",
        stocks: -1,
        gold: 1,
        dollar: 0,
      };
    else
      verdict = {
        title: "Détente des taux",
        plain:
          "Les taux baissent sans signe de panique : le crédit coûte moins cher. Habituellement favorable aux actions et à l'or, défavorable au dollar.",
        stocks: 1,
        gold: 1,
        dollar: -1,
      };
  }
  const corrText =
    corr === null
      ? "Corrélation indisponible."
      : corr > 0.2
        ? "Sur 60 séances, Bourse et taux montent et baissent plutôt ensemble : le marché lit les taux comme un signal de croissance."
        : corr < -0.2
          ? "Sur 60 séances, Bourse et taux évoluent plutôt à l'opposé : quand les taux montent, la Bourse a tendance à souffrir."
          : "Sur 60 séances, le lien entre taux et Bourse est faible : ne pas tirer de conclusion des taux seuls.";
  return {
    ten,
    real,
    infl,
    sp,
    hy,
    usd,
    corr,
    corrText,
    verdict,
    fast: ten !== null && Math.abs(ten) >= 25,
    date: last(get("DGS10"))?.[0] ?? null,
  };
}
export type Transmission = ReturnType<typeof computeTransmission>;

/* ───────── Catalyseurs ───────── */
const MAJOR = [
  "Inflation CPI",
  "Rapport emploi (NFP)",
  "Revenus et inflation PCE",
  "Décision de la Fed (FOMC)",
];
export type Event = { date: string; name: string; major: boolean; days: number };
export function upcomingEvents(releases: Release[], today: string): Event[] {
  const all = [
    ...releases.map((r) => ({ date: r.date, name: r.name })),
    ...FOMC_DECISIONS.map((date) => ({ date, name: "Décision de la Fed (FOMC)" })),
  ];
  return all
    .filter((e) => e.date >= today && ageDays(today, e.date) <= 45)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ ...e, major: MAJOR.includes(e.name), days: ageDays(today, e.date) }));
}

/* ───────── Décision T-S-C ───────── */
export type Asset = "gold" | "stocks" | "dollar";
export const ASSET_LABEL: Record<Asset, string> = {
  gold: "Or (XAU/USD)",
  stocks: "Bourse US (S&P 500)",
  dollar: "Dollar US",
};
export type PriceView = "up" | "down" | "flat" | null;
export type Step = { dir: Dir | null; facts: string[] };

export function steps(
  asset: Asset,
  today: string,
  d: Data,
  risk: ReturnType<typeof computeRisk>,
  fed: Fed,
  gold: ReturnType<typeof computeGold>,
  tr: Transmission,
): { theme: Step; structure: Step } {
  if (asset === "gold") {
    const pick = (idx: number[], required: number[]) => {
      const list = idx.map((i) => gold.drivers[i]);
      const ok = list.filter((x) => x.points !== null);
      const w = ok.reduce((a, x) => a + x.weight, 0);
      const complete = required.every((i) => gold.drivers[i].points !== null);
      const value = complete && w ? ok.reduce((a, x) => a + x.points! * x.weight, 0) / w : null;
      const effect = (p: number | null) =>
        p === null
          ? "indisponible"
          : p > 0.2
            ? "soutient l'or"
            : p < -0.2
              ? "freine l'or"
              : "neutre";
      return {
        dir: dirOf(value),
        facts: list.map((x) => `${x.label} : ${x.raw} → ${effect(x.points)}`),
      };
    };
    return { theme: pick([0, 2], [0, 2]), structure: pick([1, 4, 3], [1, 4]) };
  }
  if (asset === "stocks") {
    const base: Dir | null =
      risk.regime === "Indéterminé"
        ? null
        : risk.regime === "Risk-On"
          ? 1
          : risk.regime === "Risk-Off"
            ? -1
            : 0;
    const rates = tr.verdict?.stocks ?? 0;
    const theme: Dir | null = base === null ? null : base !== 0 && rates === -base ? 0 : base;
    const sp = risk.components.find((c) => c.key === "sp")!;
    const hy = risk.components.find((c) => c.key === "hy")!;
    const vals = [sp.points, hy.points].filter((v): v is number => v !== null);
    return {
      theme: {
        dir: theme,
        facts: [
          `Sentiment de marché : ${risk.regime} (score ${risk.score === null ? "indisponible" : signed(risk.score, 0)})`,
          `Effet des taux : ${tr.verdict?.title ?? "indisponible"}`,
        ],
      },
      structure: {
        dir: vals.length === 2 ? dirOf((vals[0] + vals[1]) / 2, 0.4) : null,
        facts: [`${sp.label} : ${sp.raw}`, `${hy.label} : ${hy.raw}`],
      },
    };
  }
  const usd = isStale(d, "DTWEXBGS", today) ? [] : (d.DTWEXBGS ?? []);
  const p = last(usd);
  const ma = avgLast(usd, 50);
  const two = isStale(d, "DGS2", today) ? null : diffN(d.DGS2 ?? [], 20);
  const sVal =
    p && ma !== null && two !== null ? (Math.sign(p[1] - ma) + clip(two / 0.15)) / 2 : null;
  return {
    theme: {
      dir: fed.score === null ? null : fed.score >= 25 ? 1 : fed.score <= -25 ? -1 : 0,
      facts: [
        `Pression sur la Fed : ${fed.bias} (${fed.score === null ? "indisponible" : signed(fed.score, 0)} sur 100)`,
      ],
    },
    structure: {
      dir: dirOf(sVal, 0.4),
      facts: [
        p && ma !== null
          ? `Dollar large ${fmt(p[1], 2)} contre moyenne 50 séances ${fmt(ma, 2)} (au ${frDate(p[0])})`
          : "Dollar : indisponible",
        two === null
          ? "Taux 2 ans : indisponible"
          : `Taux 2 ans sur 20 séances : ${signed(two * 100, 0, " pb")}`,
      ],
    },
  };
}

export type Decision = {
  tone: "good" | "bad" | "warn" | "off";
  title: string;
  why: string;
  next: string;
};
export function decide(
  theme: Dir | null,
  structure: Dir | null,
  price: PriceView,
  events: Event[],
  calendarOk: boolean,
): Decision {
  const soon = events.find((e) => e.major && e.days <= 1);
  if (theme === null || structure === null)
    return {
      tone: "off",
      title: "Pas de décision : données insuffisantes",
      why: "Une des étapes ne peut pas être calculée.",
      next: "Revenir quand les données sont disponibles (onglet Vérifier).",
    };
  if (theme === 0 || structure === 0)
    return {
      tone: "warn",
      title: "ATTENDRE",
      why:
        theme === 0
          ? "Le thème macro ne donne pas de direction claire."
          : "La structure du marché ne confirme aucune direction.",
      next: "Ne rien faire tant que le thème et la structure ne pointent pas dans le même sens.",
    };
  if (theme !== structure)
    return {
      tone: "warn",
      title: "ATTENDRE",
      why: `Contradiction : thème ${dirWord(theme).toLowerCase()}, structure ${dirWord(structure).toLowerCase()}.`,
      next: "La méthode T-S-C interdit d'agir quand les étapes se contredisent.",
    };
  const side = theme > 0 ? "haussier" : "baissier";
  const want: PriceView = theme > 0 ? "up" : "down";
  if (price === null)
    return {
      tone: "warn",
      title: `Biais ${side} : à confirmer sur le graphique`,
      why: "Le thème et la structure sont d'accord.",
      next: "Regardez le graphique et indiquez la tendance du prix à l'étape 2.",
    };
  if (price !== want)
    return {
      tone: "warn",
      title: "ATTENDRE",
      why: `Le biais macro est ${side}, mais le prix ne le confirme pas.`,
      next: "Attendre que le prix aille dans le sens du thème.",
    };
  if (soon)
    return {
      tone: "warn",
      title: "ATTENDRE la publication",
      why: `${soon.name} ${soon.days === 0 ? "aujourd'hui" : "demain"} : le résultat peut renverser le mouvement.`,
      next: "Lire le résultat face aux attentes, puis revenir sur cette page.",
    };
  if (!calendarOk)
    return {
      tone: "warn",
      title: "ATTENDRE : calendrier indisponible",
      why: "Impossible de savoir si une publication majeure est imminente.",
      next: "Vérifier le calendrier économique avant toute décision.",
    };
  return {
    tone: theme > 0 ? "good" : "bad",
    title: theme > 0 ? "Scénario ACHAT possible" : "Scénario VENTE possible",
    why: "Thème, structure et prix sont alignés, sans publication majeure sous 48 h.",
    next: "Fixer à l'avance le niveau où vous avez tort (stop) et ne risquer qu'une petite part du capital.",
  };
}

export const SCENARIOS: Record<Asset, [string, string, string][]> = {
  gold: [
    ["Inflation (CPI, PCE)", "Baisse probable", "Hausse probable"],
    ["Emploi (NFP)", "Baisse probable", "Hausse probable"],
    ["Fed plus dure / plus souple", "Baisse probable", "Hausse probable"],
  ],
  stocks: [
    ["Inflation (CPI, PCE)", "Baisse probable", "Hausse probable"],
    [
      "Emploi (NFP)",
      "Ambigu : croissance ou Fed plus dure",
      "Ambigu : Fed plus souple ou récession",
    ],
    [
      "Fed plus dure / plus souple",
      "Baisse probable",
      "Hausse probable, sauf si la Fed agit par peur d'une récession",
    ],
  ],
  dollar: [
    ["Inflation (CPI, PCE)", "Hausse probable", "Baisse probable"],
    ["Emploi (NFP)", "Hausse probable", "Baisse probable"],
    ["Fed plus dure / plus souple", "Hausse probable", "Baisse probable"],
  ],
};

/* ───────── Sentiment retail (module 4.4 de la formation) : signal contrarien ───────── */
export const RETAIL_EXTREME = 80; // formation : 80 % d'un côté = trade surpeuplé
export type RetailPair = { symbol: string; long: number; short: number };
export type RetailRead = { dir: Dir | null; extreme: boolean; text: string };

/** Lecture contrarienne d'une paire : dir = sens de l'actif (haussier/baissier) suggéré par la foule inversée. */
export function retailPair(r: RetailPair): RetailRead {
  const side = r.long >= RETAIL_EXTREME ? "long" : r.short >= RETAIL_EXTREME ? "short" : null;
  if (side === "long")
    return { dir: -1, extreme: true, text: `${r.long} % des particuliers sont acheteurs : trade surpeuplé, plutôt chercher la vente` };
  if (side === "short")
    return { dir: 1, extreme: true, text: `${r.short} % des particuliers sont vendeurs : vendeurs épuisés, plutôt chercher l'achat` };
  if (Math.abs(r.long - r.short) < 20)
    return { dir: 0, extreme: false, text: `Particuliers partagés (${r.long} % long / ${r.short} % short) : aucun signal, attendre d'autres confirmations` };
  return { dir: 0, extreme: false, text: `Particuliers penchent ${r.long > r.short ? "acheteurs" : "vendeurs"} (${Math.max(r.long, r.short)} %) mais sans excès (seuil ${RETAIL_EXTREME} %) : pas de signal` };
}

/** Sentiment retail utile à la décision sur l'actif choisi (null = pas de lecture possible). */
export function retailForAsset(asset: Asset, rows: RetailPair[]): { dir: Dir | null; extreme: boolean; facts: string[] } | null {
  const get = (sym: string) => rows.find((x) => x.symbol === sym);
  if (asset === "stocks") return null;
  if (asset === "gold") {
    const r = get("XAUUSD");
    if (!r) return null;
    const v = retailPair(r);
    return { dir: v.dir, extreme: v.extreme, facts: [`XAUUSD : ${v.text}`] };
  }
  // Dollar : EURUSD / GBPUSD dans le sens inverse du dollar, USDJPY dans le même sens.
  const parts = [
    ["EURUSD", -1],
    ["GBPUSD", -1],
    ["USDJPY", 1],
  ] as const;
  let sum = 0;
  let n = 0;
  const facts: string[] = [];
  for (const [sym, k] of parts) {
    const r = get(sym);
    if (!r) continue;
    const v = retailPair(r);
    n++;
    sum += (v.dir ?? 0) * k;
    facts.push(`${sym} : ${v.text}`);
  }
  if (!n) return null;
  return { dir: sum > 0 ? 1 : sum < 0 ? -1 : 0, extreme: sum !== 0, facts };
}

/** Ajoute le sentiment retail à la conclusion T-S-C : il confirme ou freine, jamais ne déclenche seul. */
export function withRetail(
  d: Decision,
  theme: Dir | null,
  retail: ReturnType<typeof retailForAsset>,
): { decision: Decision; note: string } {
  if (!retail || retail.dir === null)
    return { decision: d, note: "Sentiment retail indisponible : conclusion basée sur Thème, Structure et Catalyseur seulement." };
  const open = d.tone === "good" || d.tone === "bad";
  if (!open || theme === null || theme === 0) {
    return {
      decision: d,
      note: retail.extreme
        ? "Le sentiment retail est extrême, mais il ne suffit jamais seul : attendre l'accord Thème + Structure + Catalyseur."
        : "Sentiment retail sans signal extrême : ne pas l'utiliser seul.",
    };
  }
  if (!retail.extreme)
    return { decision: d, note: "Sentiment retail sans signal extrême : ni confirmation ni blocage." };
  if (retail.dir === theme)
    return { decision: d, note: "Le sentiment retail (foule à contre-sens) confirme le scénario : conviction renforcée." };
  return {
    decision: {
      tone: "warn",
      title: "ATTENDRE : la foule est déjà du même côté",
      why: `Thème et structure vont dans le sens ${theme > 0 ? "haussier" : "baissier"}, mais le retail est extrême du même côté : le trade est surpeuplé et la liquidité risque d'être chassée.`,
      next: "Attendre un repli ou une purge, ou une nouvelle confirmation, avant d'agir.",
    },
    note: "Le sentiment retail contredit le scénario (trade surpeuplé).",
  };
}
