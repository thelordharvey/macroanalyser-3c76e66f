import { createServerFn } from "@tanstack/react-start";
import { loadCot, loadFred } from "./macro/load.server";

export const fetchFred = createServerFn({ method: "GET" }).handler(async () => loadFred());
export const fetchCot = createServerFn({ method: "GET" }).handler(async () => loadCot());
