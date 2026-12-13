import { createServerFn } from "@tanstack/react-start";
import { loadCot, loadFred } from "./macro/load.server";
import { loadNews, type NewsLang } from "./macro/news.server";

export const fetchFred = createServerFn({ method: "GET" }).handler(async () => loadFred());
export const fetchCot = createServerFn({ method: "GET" }).handler(async () => loadCot());
export const fetchNews = createServerFn({ method: "GET" })
  .validator((d: { lang: NewsLang }) => ({ lang: d?.lang === "fr" ? ("fr" as const) : ("en" as const) }))
  .handler(async ({ data }) => loadNews(data.lang));
