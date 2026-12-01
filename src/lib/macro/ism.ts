/**
 * ISM : aucun flux gratuit ne les fournit (FRED ne les diffuse plus).
 * Ce relevé est mis à jour À LA MAIN à partir des communiqués ISM. Chaque chiffre est daté,
 * et le site signale dès qu'une publication plus récente est attendue.
 * Il n'entre dans aucun score ni aucune décision.
 */
import type { Series } from "./series";

export const ISM_CHECKED = "2026-12-01";

export type IsmIndex = {
  id: "ism-manufacturier" | "ism-services";
  label: string;
  /** Date du communiqué le plus récent repris ici. */
  released: string;
  /** Date à partir de laquelle un chiffre plus récent doit être sorti. */
  next: string;
  nextText: string;
  /** Mois mesuré → valeur de l'indice principal. */
  history: Series;
  source: string;
  sourceLabel: string;
};

const monthly = (from: [number, number], values: number[]): Series =>
  values.map((v, i) => [
    new Date(Date.UTC(from[0], from[1] - 1 + i, 1)).toISOString().slice(0, 10),
    v,
  ]);

export const ISM: IsmIndex[] = [
  {
    id: "ism-manufacturier",
    label: "ISM Manufacturier",
    released: "2026-12-01",
    next: "2027-01-04",
    nextText: "4 ou 5 janvier 2027 (date à confirmer)",
    history: monthly(
      [2025, 11],
      [48.0, 47.9, 52.6, 52.4, 52.7, 52.7, 54.0, 53.3, 55.6, 54.6, 54.5, 55.5, 55.4],
    ),
    source: "https://stockanalysis.com/news/ism-manufacturing-november-2026/",
    sourceLabel: "communiqués ISM (novembre repris par StockAnalysis)",
  },
  {
    id: "ism-services",
    label: "ISM Services",
    released: "2026-11-04",
    next: "2026-12-03",
    nextText: "le 03/12/2026 à 10 h à New York (16 h à Cotonou)",
    history: monthly(
      [2025, 11],
      [52.4, 53.8, 53.8, 56.1, 54.0, 53.6, 54.5, 54.0, 54.1, 55.4, 54.9, 54.5],
    ),
    source:
      "https://www.morningstar.com/news/pr-newswire/20261104la87158/services-pmi-at-545-october-2026-ism-services-pmi-report",
    sourceLabel: "communiqué ISM d'octobre 2026",
  },
];

export type IsmStatus = "à jour" | "sort aujourd'hui" | "à vérifier";

export const ismStatus = (index: IsmIndex, today: string): IsmStatus =>
  today < index.next ? "à jour" : today === index.next ? "sort aujourd'hui" : "à vérifier";
