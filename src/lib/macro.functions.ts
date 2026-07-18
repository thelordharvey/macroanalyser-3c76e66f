import { createServerFn } from "@tanstack/react-start";

type Obs = { date: string; value: string };

async function fredSeries(seriesId: string, limit = 25): Promise<Obs[]> {
  const key = process.env.FRED_API_KEY;
  if (!key) throw new Error("FRED_API_KEY missing");
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${seriesId}&api_key=${key}&file_type=json&sort_order=desc&limit=${limit}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`FRED ${seriesId} ${r.status}`);
  const j = (await r.json()) as { observations: Obs[] };
  return j.observations.filter((o) => o.value !== ".");
}

function latest(obs: Obs[]) {
  return obs[0] ? { date: obs[0].date, value: parseFloat(obs[0].value) } : null;
}

export const fetchMacro = createServerFn({ method: "GET" }).handler(async () => {
  const [cpi, unrate, payems, dff, dgs2, dgs10, gdpc1] = await Promise.all([
    fredSeries("CPIAUCSL", 15),
    fredSeries("UNRATE", 3),
    fredSeries("PAYEMS", 3),
    fredSeries("DFF", 3),
    fredSeries("DGS2", 5),
    fredSeries("DGS10", 5),
    fredSeries("A191RL1Q225SBEA", 3),
  ]);

  // CPI Y/Y and M/M from CPIAUCSL index
  const cpiNums = cpi.map((o) => ({ date: o.date, v: parseFloat(o.value) }));
  const cpiYoY = cpiNums[0] && cpiNums[12] ? ((cpiNums[0].v / cpiNums[12].v - 1) * 100) : null;
  const cpiMoM = cpiNums[0] && cpiNums[1] ? ((cpiNums[0].v / cpiNums[1].v - 1) * 100) : null;

  // NFP monthly change (thousands)
  const nfp = payems[0] && payems[1]
    ? parseFloat(payems[0].value) - parseFloat(payems[1].value)
    : null;

  const l = (o: Obs[]) => latest(o);
  return {
    asOf: new Date().toISOString(),
    cpiYoY: cpiYoY !== null ? +cpiYoY.toFixed(2) : null,
    cpiMoM: cpiMoM !== null ? +cpiMoM.toFixed(2) : null,
    cpiDate: cpiNums[0]?.date ?? null,
    unemployment: l(unrate),
    nfp: nfp !== null ? +nfp.toFixed(0) : null,
    nfpDate: payems[0]?.date ?? null,
    fedRate: l(dff),
    us2y: l(dgs2),
    us10y: l(dgs10),
    gdp: l(gdpc1),
  };
});