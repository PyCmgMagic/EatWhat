// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Link, MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppContext, type AppState } from "../app/state";
import { writeAdminState } from "../app/admin-state";
import Restaurants from "./modules/Restaurants";

vi.mock("../app/runtime", () => ({ isDemo: false }));

let host: HTMLDivElement, root: Root, cache: QueryClient;
const adminRestaurants = vi.fn();
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  sessionStorage.clear();
  adminRestaurants.mockReset().mockResolvedValue({
    items: [{ id: 9, name: "一口面馆" }],
    totalItems: 21,
    totalPages: 3,
    hasNext: true,
  });
  cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => root.unmount());
  cache.clear();
  host.remove();
  vi.unstubAllGlobals();
});

async function open(path: string) {
  const app = {
    user: { id: 10, role: "admin" },
    api: { adminRestaurants },
  } as unknown as AppState;
  await act(() =>
    root.render(
      <AppContext.Provider value={app}>
        <QueryClientProvider client={cache}>
          <MemoryRouter initialEntries={[path]}>
            <Link to="/admin/restaurants?keyword=饺子铺">处理另一家店铺</Link>
            <Restaurants />
          </MemoryRouter>
        </QueryClientProvider>
      </AppContext.Provider>,
    ),
  );
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
}

it("starts a feedback-linked shop search on page one instead of the saved browse page", async () => {
  writeAdminState(10, "restaurants.page", 3);
  await open("/admin/restaurants?keyword=一口面馆");
  expect(adminRestaurants).toHaveBeenLastCalledWith(1, "一口面馆");
  await act(() =>
    [...host.querySelectorAll("button")]
      .find((button) => button.textContent === "下一页")!
      .click(),
  );
  expect(adminRestaurants).toHaveBeenLastCalledWith(2, "一口面馆");
  await act(() => host.querySelector<HTMLAnchorElement>("a")!.click());
  expect(adminRestaurants).toHaveBeenLastCalledWith(1, "饺子铺");
});

it("retains the ordinary restaurant browse page", async () => {
  writeAdminState(10, "restaurants.page", 3);
  await open("/admin/restaurants");
  expect(adminRestaurants).toHaveBeenLastCalledWith(3, "");
});
