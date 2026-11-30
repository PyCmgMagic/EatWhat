import { parseId } from "../api/models";
import type { FoodFilters } from "../api/service";
import { foodCategories } from "../api/v2-vocab";

export type CatalogMode = "food" | "shop";
type CatalogFilters = FoodFilters & { hubId?: number };
const categoryAliases: Record<string, string> = {
  cold_dish: "side_dish",
  hot_pot: "side_dish",
  grill: "side_dish",
  dessert: "drink",
};

/** Retired filters must neither appear applied nor affect a request's page. */
export function normalizeCatalogParams(
  params: URLSearchParams,
  mode: CatalogMode,
  favorites = false,
) {
  const next = new URLSearchParams(params);
  const allowed = favorites
    ? []
    : mode === "food"
      ? ["q", "category"]
      : ["type", "q", "hub"];
  let changedFilters = false;
  for (const key of [
    "type",
    "q",
    "category",
    "hub",
    "min",
    "max",
    "sort",
    "tag",
  ]) {
    if (next.has(key) && !allowed.includes(key)) {
      next.delete(key);
      changedFilters = true;
    }
  }
  if (next.has("q")) {
    const keyword = next.get("q")!.trim();
    if (keyword) next.set("q", keyword);
    else next.delete("q");
  }
  if (next.has("category")) {
    const previous = next.get("category")!;
    const category = categoryAliases[previous] ?? previous;
    if (foodCategories.some((item) => item.id === category))
      next.set("category", category);
    else next.delete("category");
    changedFilters ||= next.get("category") !== previous;
  }
  if (next.has("hub") && !parseId(next.get("hub") ?? undefined)) {
    next.delete("hub");
    changedFilters = true;
  }
  const page = Number(next.get("page"));
  if (changedFilters || !Number.isSafeInteger(page) || page <= 1)
    next.delete("page");
  return next;
}

/** Only supported, applied URL conditions enter a server query. */
export function catalogFilters(
  params: URLSearchParams,
  mode: CatalogMode,
): CatalogFilters {
  return {
    keyword: params.get("q")?.trim() || undefined,
    ...(mode === "food"
      ? { category: params.get("category") || undefined }
      : { hubId: parseId(params.get("hub") ?? undefined) }),
  };
}

export function changeCatalogMode(params: URLSearchParams, mode: CatalogMode) {
  const next = new URLSearchParams();
  const keyword = params.get("q");
  if (keyword) next.set("q", keyword);
  if (mode === "shop") {
    next.set("type", "shop");
    const hub = params.get("hub");
    if (hub) next.set("hub", hub);
  }
  return normalizeCatalogParams(next, mode);
}
