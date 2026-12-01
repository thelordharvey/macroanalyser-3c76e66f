import {
  computeAlerts,
  computeBonds,
  computeCorrelations,
  computeGold,
  computeHousing,
  cotSummary,
  latestPublications,
  narrative,
} from "@/lib/macro/analysis";
import { computeTransmission, upcomingEvents } from "@/lib/macro/decision";
import { computeDebt } from "@/lib/macro/debt";
import { computeForecasts } from "@/lib/macro/forecast";
import { computeFed } from "@/lib/macro/fed";
import { computeRisk, type Data } from "@/lib/macro/risk";
import type { CotMarket, Release } from "@/lib/macro/load.server";

export function buildModel(
  data: Data,
  releases: Release[],
  cot: { gold: CotMarket; bitcoin: CotMarket } | undefined,
  today: string,
) {
  const risk = computeRisk(data, today);
  const fed = computeFed(data, today);
  const bonds = computeBonds(data, today);
  const gold = computeGold(data, fed, cot?.gold, today);
  return {
    data,
    today,
    risk,
    fed,
    bonds,
    gold,
    transmission: computeTransmission(data, today),
    calendarOk: releases.length > 0,
    forecasts: computeForecasts(data, releases, today),
    debt: computeDebt(data, today),
    events: upcomingEvents(releases, today),
    alerts: computeAlerts(data, today, risk),
    publications: latestPublications(data),
    housing: computeHousing(data),
    correlations: computeCorrelations(data),
    cot: {
      gold: cotSummary(cot?.gold),
      bitcoin: cotSummary(cot?.bitcoin),
      goldError: cot?.gold.error ?? null,
      bitcoinError: cot?.bitcoin.error ?? null,
    },
    story: narrative(data, risk, fed, bonds, gold, today),
  };
}
export type Model = ReturnType<typeof buildModel>;
