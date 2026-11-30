import { describe, expect, it } from "vitest";
import {
  catalogFilters,
  changeCatalogMode,
  normalizeCatalogParams,
} from "./catalog-state";

describe("catalog server capabilities", () => {
  it("removes historical favorites conditions and their old page", () => {
    const next = normalizeCatalogParams(
      new URLSearchParams(
        "q=面&category=staple&min=0&max=20&hub=3&tag=101&sort=POPULAR&page=4",
      ),
      "food",
      true,
    );
    expect(next.toString()).toBe("");
  });
  it("preserves valid pagination when there are no retired filters", () => {
    expect(
      normalizeCatalogParams(
        new URLSearchParams("page=2"),
        "food",
        true,
      ).toString(),
    ).toBe("page=2");
    for (const page of ["-2", "NaN", "2.5", "Infinity", "1"])
      expect(
        normalizeCatalogParams(new URLSearchParams({ page }), "food", true).has(
          "page",
        ),
      ).toBe(false);
  });
  it("keeps dish keyword/category and translates the old dessert category", () => {
    const next = normalizeCatalogParams(
      new URLSearchParams("q=甜品&category=dessert&sort=PRICE_ASC&page=4"),
      "food",
    );
    expect(catalogFilters(next, "food")).toEqual({
      keyword: "甜品",
      category: "drink",
    });
    expect(next.has("page")).toBe(false);
  });
  it("keeps restaurant keyword and area when discarding dish-only conditions", () => {
    const next = normalizeCatalogParams(
      new URLSearchParams("type=shop&q=面馆&hub=3&min=-1&tag=101&page=3"),
      "shop",
    );
    expect(Object.fromEntries(next)).toEqual({
      type: "shop",
      q: "面馆",
      hub: "3",
    });
    expect(catalogFilters(next, "shop")).toEqual({ keyword: "面馆", hubId: 3 });
  });
  it("switches modes keeping the keyword, without carrying unsupported dish location filters", () => {
    expect(
      Object.fromEntries(
        changeCatalogMode(
          new URLSearchParams("q=面&hub=3&category=staple&page=4"),
          "shop",
        ),
      ),
    ).toEqual({ q: "面", type: "shop", hub: "3" });
    expect(
      Object.fromEntries(
        changeCatalogMode(
          new URLSearchParams("type=shop&q=面&hub=3&page=4"),
          "food",
        ),
      ),
    ).toEqual({ q: "面" });
  });
});
