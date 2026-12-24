import { createServerFn } from "@tanstack/react-start";
import { loadCot, loadFred } from "./macro/load.server";
import { loadNews, type NewsLang } from "./macro/news.server";
import { loadApVideos } from "./macro/videos.server";
import { loadRevisions } from "./macro/revisions.server";
import { loadSentiment } from "./macro/sentiment.server";

export const fetchFred = createServerFn({ method: "GET" }).handler(async () => loadFred());
export const fetchCot = createServerFn({ method: "GET" }).handler(async () => loadCot());
export const fetchNews = createServerFn({ method: "GET" })
  .validator((d: { lang: NewsLang }) => ({ lang: d?.lang === "fr" ? ("fr" as const) : ("en" as const) }))
  .handler(async ({ data }) => loadNews(data.lang));
export const fetchApVideos = createServerFn({ method: "GET" }).handler(async () => loadApVideos());
export const fetchSentiment = createServerFn({ method: "GET" }).handler(async () => loadSentiment());
export const fetchRevisions = createServerFn({ method: "GET" }).handler(async () => loadRevisions());
