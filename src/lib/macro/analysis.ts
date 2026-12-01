import type { CotMarket } from "./load.server";
import { CATALOG, isStale, type SeriesId } from "./catalog";
import {
  addDays,
  addMonths,
  asOf,
  clip,
  diffN,
  exact,
  fmt,
  frDate,
  join,
  last,
  mean,
  monthPct,
  pctN,
  pearson,
  signed,
  upTo,
  type Series,
} from "./series";
import type { computeRisk, Data } from "./risk";
import type { Fed } from "./fed";

const s = (d: Data, id: SeriesId): Series => d[id] ?? [];

/* ───────── Obligations ───────── */
export const TENORS: { id: SeriesId; label: string }[] = [
  { id: "DGS3MO", label: "3M" },
  { id: "DGS2", label: "2A" },
  { id: "DGS5", label: "5A" },
  { id: "DGS10", label: "10A" },
  { id: "DGS30", label: "30A" },
];

export function computeBonds(d: Data, today: string) {
  const curve = TENORS.map(({ id, label }) => {
    const x = s(d, id);
    const p = last(x);
    return {
      label,
      now: p?.[1] ?? null,
      week: p ? (asOf(x, addDays(p[0], -7))?.[1] ?? null) : null,
      month: p ? (asOf(x, addDays(p[0], -30))?.[1] ?? null) : null,
    };
  });
  const d2 = diffN(s(d, "DGS2"), 20);
  const d10 = diffN(s(d, "DGS10"), 20);
  let regime = "Indisponible";
  let meaning = "";
  if (d2 !== null && d10 !== null) {
    const a = d2 * 100;
    const b = d10 * 100;
    const slope = b - a;
    const bull = a + b < 0;
    if (Math.abs(a) < 5 && Math.abs(b) < 5) {
      regime = "Stable";
      meaning = "Pas de réévaluation notable de la trajectoire des taux.";
    } else if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) >= 3) {
      regime = slope > 0 ? "Twist pentificateur" : "Twist aplatisseur";
      meaning =
        "Le court et le long terme divergent : le marché sépare la politique de la Fed des perspectives longues.";
    } else if (Math.abs(slope) <= 3) {
      regime = bull ? "Détente parallèle" : "Tension parallèle";
      meaning = bull
        ? "Tous les taux baissent ensemble : assouplissement anticipé ou demande de sécurité."
        : "Tous les taux montent ensemble : politique plus restrictive ou inflation anticipée.";
    } else if (slope > 0) {
      regime = bull ? "Bull steepener" : "Bear steepener";
      meaning = bull
        ? "Le court terme baisse plus vite : le marché anticipe des baisses de taux, souvent sur fond de ralentissement."
        : "Le long terme monte plus vite : inflation, offre de dette ou prime de terme en hausse.";
    } else {
      regime = bull ? "Bull flattener" : "Bear flattener";
      meaning = bull
        ? "Le long terme baisse plus vite : croissance ou inflation attendues plus faibles, recherche de sécurité."
        : "Le court terme monte plus vite : le marché anticipe une Fed plus restrictive.";
    }
  }
  const spread = (a: SeriesId, b: SeriesId) =>
    join(s(d, a), s(d, b)).map(([t, x, y]) => [t, x - y] as [string, number]);
  const t10y2y = spread("DGS10", "DGS2");
  const t10y3m = spread("DGS10", "DGS3MO");
  return { curve, d2, d10, regime, meaning, t10y2y, t10y3m, today };
}

/* ───────── Alertes ───────── */
export type Alert = {
  date: string;
  level: "haute" | "moyenne";
  area: "Obligations" | "Crédit" | "Volatilité" | "Immobilier" | "Régime";
  title: string;
  why: string;
};

export function computeAlerts(
  d: Data,
  today: string,
  risk: ReturnType<typeof computeRisk>,
): Alert[] {
  const out: Alert[] = [];
  const since = addDays(today, -14);
  const sd = (a: number[]) => {
    const m = mean(a);
    return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
  };
  for (const [id, name] of [
    ["DGS2", "2 ans"],
    ["DGS10", "10 ans"],
  ] as const) {
    const x = s(d, id);
    for (let i = Math.max(61, x.length - 10); i < x.length; i++) {
      if (x[i][0] < since) continue;
      const chg = x[i][1] - x[i - 1][1];
      const hist = [] as number[];
      for (let k = i - 60; k < i; k++) hist.push(x[k][1] - x[k - 1][1]);
      const big = Math.abs(chg) >= 0.0999 || Math.abs(chg) > 2 * sd(hist);
      if (!big || Math.abs(chg) < 0.05) continue;
      out.push({
        date: x[i][0],
        level: Math.abs(chg) >= 0.0999 ? "haute" : "moyenne",
        area: "Obligations",
        title: `Taux ${name} : ${signed(chg * 100, 0, " pb")} en une séance (${fmt(x[i][1], 2, " %")})`,
        why:
          chg > 0
            ? "Taux en hausse : Fed attendue plus restrictive ou inflation. Habituellement favorable au dollar, défavorable à l'or et aux actions de croissance."
            : "Taux en baisse : baisses de la Fed anticipées ou fuite vers la sécurité. Habituellement favorable à l'or, défavorable au dollar ; effet actions selon la cause.",
      });
    }
  }
  const b = computeBonds(d, today);
  const long = s(d, "DGS10");
  for (let i = Math.max(1, long.length - 20); i < long.length; i++) {
    const above = long[i][1] >= 5;
    if (above !== long[i - 1][1] >= 5 && long[i][0] >= addDays(today, -30))
      out.push({
        date: long[i][0],
        level: "haute",
        area: "Obligations",
        title: `Taux 10 ans ${above ? "repasse au-dessus" : "repasse sous"} de 5 % (${fmt(long[i][1], 2, " %")})`,
        why: above
          ? "Seuil surveillé : le coût de la dette de l'État et du crédit pèse davantage. Surveiller les annonces du Trésor et de la Fed et la réaction de la Bourse."
          : "La pression sur le coût de la dette se relâche ; vérifier si la baisse vient d'une peur boursière.",
      });
  }
  for (const [x, name] of [
    [b.t10y2y, "10A-2A"],
    [b.t10y3m, "10A-3M"],
  ] as const) {
    for (let i = Math.max(1, x.length - 20); i < x.length; i++) {
      if (x[i - 1][1] < 0 !== x[i][1] < 0 && x[i][0] >= addDays(today, -30))
        out.push({
          date: x[i][0],
          level: "haute",
          area: "Obligations",
          title: `Courbe ${name} ${x[i][1] < 0 ? "s'inverse" : "se désinverse"} (${signed(x[i][1] * 100, 0, " pb")})`,
          why:
            x[i][1] < 0
              ? "L'inversion a souvent précédé une récession de 12 à 18 mois, sans garantie."
              : "La désinversion arrive souvent quand le marché anticipe des baisses de taux ; surveiller l'emploi.",
        });
    }
  }
  const hy = s(d, "BAMLH0A0HYM2");
  const h5 = diffN(hy, 5);
  if (h5 !== null && h5 >= 0.25)
    out.push({
      date: last(hy)![0],
      level: "haute",
      area: "Crédit",
      title: `Écart High Yield : ${signed(h5 * 100, 0, " pb")} en 5 séances`,
      why: "Le crédit se tend : signal risk-off qui pousse la Fed vers la prudence ; pression sur les actions.",
    });
  const vix = s(d, "VIXCLS");
  for (let i = Math.max(1, vix.length - 10); i < vix.length; i++) {
    const [t, v] = vix[i];
    const p = vix[i - 1][1];
    if (t < since) continue;
    if (v - p >= 5 || (p < 20 && v >= 20) || (p < 30 && v >= 30))
      out.push({
        date: t,
        level: v >= 30 ? "haute" : "moyenne",
        area: "Volatilité",
        title: `VIX à ${fmt(v, 1)} (${signed(v - p, 1)} en une séance)`,
        why: "Montée de la peur : habituellement favorable à l'or, au dollar et aux obligations ; une liquidation générale peut d'abord faire baisser l'or.",
      });
  }
  const mort = s(d, "MORTGAGE30US");
  const m1 = diffN(mort, 1);
  if (m1 !== null && Math.abs(m1) >= 0.15)
    out.push({
      date: last(mort)![0],
      level: "moyenne",
      area: "Immobilier",
      title: `Taux hypothécaire 30 ans : ${signed(m1 * 100, 0, " pb")} en une semaine`,
      why:
        m1 > 0
          ? "Le crédit immobilier se renchérit : frein à la construction et aux ventes."
          : "Le crédit immobilier se détend : soutien à la demande de logements.",
    });
  for (const [id, seuil] of [
    ["PERMIT", 7],
    ["HOUST", 7],
    ["HSN1F", 7],
    ["EXHOSLUSM495S", 5],
  ] as const) {
    const x = s(d, id);
    const p = last(x);
    const c = p ? monthPct(x, p[0], 1) : null;
    if (p && c !== null && Math.abs(c) >= seuil && p[0] >= addDays(today, -100))
      out.push({
        date: p[0],
        level: "moyenne",
        area: "Immobilier",
        title: `${CATALOG[id].label} : ${signed(c, 1, " %")} sur un mois`,
        why:
          c > 0
            ? "L'immobilier accélère : activité plus solide, moins d'urgence à baisser les taux."
            : "L'immobilier ralentit : il réagit tôt aux taux et plaide pour la prudence de la Fed.",
      });
  }
  for (const c of risk.changes.filter((c) => c.date >= addDays(today, -30)))
    out.push({
      date: c.date,
      level: "haute",
      area: "Régime",
      title: `Régime : ${c.from} → ${c.to}`,
      why: c.drivers.join(" · ") || "Seuil de score franchi.",
    });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/* ───────── Dernières publications ───────── */
const PCT_SERIES: SeriesId[] = [
  "CPIAUCSL",
  "CPILFESL",
  "PCEPILFE",
  "PPIFIS",
  "RSAFS",
  "INDPRO",
  "CES0500000003",
];
export function latestPublications(d: Data) {
  const ids: SeriesId[] = [
    ...PCT_SERIES,
    "UNRATE",
    "PAYEMS",
    "ICSA",
    "GDPNOW",
    "A191RL1Q225SBEA",
    "MICH",
  ];
  return ids
    .map((id) => {
      const x = s(d, id);
      const p = last(x);
      const prev = x[x.length - 2] ?? null;
      let value = "Indisponible";
      let before = "—";
      if (p && prev) {
        if (PCT_SERIES.includes(id)) {
          value = `${signed(monthPct(x, p[0], 1), 2, " %")} m/m`;
          before = `${signed(monthPct(x, prev[0], 1), 2, " %")} m/m`;
        } else if (id === "PAYEMS") {
          value = signed(p[1] - (exact(x, addMonths(p[0], -1)) ?? NaN), 0, " k");
          before = signed(prev[1] - (exact(x, addMonths(prev[0], -1)) ?? NaN), 0, " k");
        } else {
          const unit = id === "ICSA" ? "" : " %";
          const dg = id === "ICSA" ? 0 : 1;
          value = fmt(p[1], dg, unit);
          before = fmt(prev[1], dg, unit);
        }
      }
      return { id, label: CATALOG[id].label, date: p?.[0] ?? null, value, before };
    })
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/* ───────── Immobilier ───────── */
export function computeHousing(d: Data) {
  const rows = (
    ["PERMIT", "HOUST", "HSN1F", "EXHOSLUSM495S", "MSACSR", "CSUSHPINSA"] as SeriesId[]
  ).map((id) => {
    const x = s(d, id);
    const p = last(x);
    return {
      id,
      label: CATALOG[id].label,
      date: p?.[0] ?? null,
      value: p?.[1] ?? null,
      mom: p ? monthPct(x, p[0], 1) : null,
      yoy: p ? monthPct(x, p[0], 12) : null,
    };
  });
  const mort = s(d, "MORTGAGE30US");
  const m = last(mort);
  const ten = m ? asOf(s(d, "DGS10"), m[0]) : null;
  return {
    rows,
    mortgage: m,
    mortgage4w: diffN(mort, 4),
    spread: m && ten ? m[1] - ten[1] : null,
    history: mort.slice(-104),
  };
}

/* ───────── COT ───────── */
export function cotSummary(m: CotMarket | undefined) {
  const rows = m?.rows ?? [];
  const p = rows[rows.length - 1];
  const q = rows[rows.length - 2];
  if (!p || !q) return null;
  const net = p.long - p.short;
  const dLong = p.long - q.long;
  const dShort = p.short - q.short;
  const dominant = net >= 0 ? "long" : "short";
  const reading =
    dominant === "long"
      ? dLong > 0
        ? "Les longs augmentent : signal haussier qui se renforce."
        : "Les longs reculent mais restent dominants : la hausse peut s'essouffler."
      : dShort > 0
        ? "Les shorts augmentent : pression baissière qui se renforce."
        : "Les shorts reculent mais restent dominants : la baisse peut s'essouffler.";
  return {
    date: p.date,
    long: p.long,
    short: p.short,
    net,
    dLong,
    dShort,
    dNet: dLong - dShort,
    openInterest: p.openInterest,
    reading,
    history: rows.map((r) => ({ date: r.date, net: r.long - r.short })),
  };
}

/* ───────── Or ───────── */
export type Driver = {
  label: string;
  raw: string;
  date: string | null;
  weight: number;
  points: number | null;
  rule: string;
};
export function computeGold(d: Data, fed: Fed, cot: CotMarket | undefined, today: string) {
  const ry = s(d, "DFII10");
  const usd = s(d, "DTWEXBGS");
  const vix = s(d, "VIXCLS");
  const c = cotSummary(cot);
  const dRy = diffN(ry, 20);
  const dUsd = pctN(usd, 20);
  const dVix = diffN(vix, 20);
  const fresh = c && c.date >= addDays(today, -16);
  const drivers: Driver[] = [
    {
      label: "Taux réel 10 ans, 20 séances",
      weight: 30,
      date: last(ry)?.[0] ?? null,
      raw:
        dRy === null
          ? "Indisponible"
          : `${fmt(last(ry)![1], 2, " %")} (${signed(dRy * 100, 0, " pb")})`,
      points: dRy === null ? null : clip(-dRy / 0.25),
      rule: "-x / 25 pb : taux réel en hausse = défavorable",
    },
    {
      label: "Dollar large, 20 séances",
      weight: 25,
      date: last(usd)?.[0] ?? null,
      raw: signed(dUsd, 2, " %"),
      points: dUsd === null ? null : clip(-dUsd / 1.5),
      rule: "-x / 1,5 %",
    },
    {
      label: "Indice de pression Fed",
      weight: 20,
      date: today,
      raw: fed.score === null ? "Indisponible" : `${signed(fed.score, 0)} (${fed.bias})`,
      points: fed.score === null ? null : clip(-fed.score / 50),
      rule: "-score / 50 : pression à la hausse = défavorable",
    },
    {
      label: "VIX, 20 séances",
      weight: 10,
      date: last(vix)?.[0] ?? null,
      raw: signed(dVix, 1, " pt"),
      points: dVix === null ? null : clip(dVix / 5),
      rule: "x / 5 : la peur soutient l'or",
    },
    {
      label: "COT : Managed Money, variation nette hebdo",
      weight: 15,
      date: c?.date ?? null,
      raw: c
        ? `net ${fmt(c.net, 0)} (${signed(c.dNet, 0)})${fresh ? "" : " · périmé, exclu"}`
        : "Indisponible",
      points: c && fresh ? clip(c.dNet / 15000) : null,
      rule: "variation / 15 000 contrats",
    },
  ];
  for (const [i, id] of [
    [0, "DFII10"],
    [1, "DTWEXBGS"],
    [3, "VIXCLS"],
  ] as const) {
    if (drivers[i].points !== null && isStale(d, id, today))
      drivers[i] = { ...drivers[i], points: null, raw: `${drivers[i].raw} · périmé, exclu` };
  }
  const w = drivers.reduce((a, x) => a + (x.points === null ? 0 : x.weight), 0);
  const score =
    w >= 60 && drivers[0].points !== null
      ? (drivers.reduce((a, x) => a + (x.points ?? 0) * x.weight, 0) / w) * 100
      : null;
  const bias =
    score === null
      ? "Indéterminé"
      : score >= 25
        ? "Haussier"
        : score <= -25
          ? "Baissier"
          : "Mitigé";
  const up = drivers.filter((x) => (x.points ?? 0) > 0.2).map((x) => x.label);
  const down = drivers.filter((x) => (x.points ?? 0) < -0.2).map((x) => x.label);
  return { drivers, score, bias, up, down };
}

/* ───────── Corrélations ───────── */
const VARS: { id: SeriesId; label: string; mode: "pct" | "diff" }[] = [
  { id: "SP500", label: "S&P 500", mode: "pct" },
  { id: "DGS10", label: "10 ans", mode: "diff" },
  { id: "DFII10", label: "Taux réel", mode: "diff" },
  { id: "BAMLH0A0HYM2", label: "Écart HY", mode: "diff" },
  { id: "DTWEXBGS", label: "Dollar", mode: "pct" },
  { id: "VIXCLS", label: "VIX", mode: "diff" },
];
export function computeCorrelations(d: Data, window = 60) {
  const maps = VARS.map((v) => new Map(s(d, v.id)));
  const dates = s(d, "SP500")
    .map((p) => p[0])
    .filter((t) => maps.every((m) => m.has(t)))
    .slice(-(window + 1));
  const changes = VARS.map((v, i) =>
    dates.slice(1).map((t, k) => {
      const a = maps[i].get(t)!;
      const b = maps[i].get(dates[k])!;
      return v.mode === "pct" ? a / b - 1 : a - b;
    }),
  );
  const matrix = VARS.map((_, i) => VARS.map((__, j) => pearson(changes[i], changes[j])));
  const rule = (a: number, b: number, sign: 1 | -1, text: string) => {
    const r = matrix[a][b];
    return {
      text,
      expected: sign > 0 ? "positive" : "négative",
      r,
      status:
        r === null
          ? "Indisponible"
          : r * sign > 0.1
            ? "Respectée"
            : r * sign < -0.1
              ? "Inversée"
              : "Faible",
    };
  };
  return {
    labels: VARS.map((v) => v.label),
    matrix,
    from: dates[1] ?? null,
    to: dates[dates.length - 1] ?? null,
    n: Math.max(0, dates.length - 1),
    rules: [
      rule(0, 5, -1, "Actions contre VIX"),
      rule(0, 3, -1, "Actions contre écart de crédit"),
      rule(2, 4, 1, "Taux réel et dollar"),
      rule(0, 1, -1, "Actions contre taux 10 ans"),
    ],
  };
}

/* ───────── Synthèse ───────── */
export function narrative(
  d: Data,
  risk: ReturnType<typeof computeRisk>,
  fed: Fed,
  bonds: ReturnType<typeof computeBonds>,
  gold: ReturnType<typeof computeGold>,
  today: string,
) {
  const score = (v: number | null) => (v === null ? "indisponible" : signed(v, 0));
  const inf = fed.components.find((c) => c.label.startsWith("PCE sous-jacent sur 12"))!;
  const job = fed.components.find((c) => c.label.startsWith("Créations"))!;
  const unrate = last(upTo(d.UNRATE ?? [], today));
  const contrib = [...risk.components]
    .filter((c) => c.contribution !== null)
    .sort((a, b) => Math.abs(b.contribution!) - Math.abs(a.contribution!));
  const sign = Math.sign(risk.score ?? 0);
  return {
    lines: [
      `Sentiment : ${risk.regime} (score ${score(risk.score)} sur 100, ${risk.available} % des données du score disponibles).`,
      `Fed : fourchette ${fed.range}. ${fed.bias} (indice ${score(fed.score)})${fed.meeting ? `, décision le ${frDate(fed.meeting)}, dans ${fed.daysToMeeting} jours` : ""}.`,
      `Économie : PCE sous-jacent ${inf.raw} sur 12 mois pour une cible de 2 % ; chômage ${unrate ? fmt(unrate[1], 1, " %") : "indisponible"} ; créations d'emplois (moyenne 3 mois) ${job.raw}.`,
      `Obligations : ${bonds.regime} sur 20 séances (2 ans ${signed(bonds.d2 === null ? null : bonds.d2 * 100, 0, " pb")}, 10 ans ${signed(bonds.d10 === null ? null : bonds.d10 * 100, 0, " pb")}). ${bonds.meaning}`,
      `Or : biais ${gold.bias.toLowerCase()} (score ${score(gold.score)}).${gold.up.length ? ` Soutiens : ${gold.up.join(", ")}.` : ""}${gold.down.length ? ` Freins : ${gold.down.join(", ")}.` : ""}`,
    ],
    drivers: contrib.slice(0, 3),
    contradictions: [
      ...contrib
        .filter((c) => sign !== 0 && Math.sign(c.contribution!) === -sign)
        .map((c) => `${c.label} va contre le score : ${c.raw}`),
      ...(risk.regime === "Risk-Off" && gold.bias === "Baissier"
        ? [
            "Risk-off mais biais or baissier : le dollar ou les taux réels dominent la demande de refuge.",
          ]
        : []),
      ...(gold.up.length && gold.down.length ? ["Les moteurs de l'or sont partagés."] : []),
    ],
  };
}
