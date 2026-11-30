// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createApi, type Api } from "../api/service";
import { bridgeToV2 } from "../api/v2-bridge";
import { writeAdminState } from "../app/admin-state";
import { Catalog } from "./Catalog";
import { UserFoods } from "./ApiV2";
import AdminFoods from "../admin/modules/Foods";

const app = vi.hoisted(() => ({ api: null as unknown as Api }));
vi.mock("../app/state", async (original) => ({
  ...(await original<object>()),
  useApp: () => ({
    api: app.api,
    user: { id: 3, verified: true, role: "admin" },
    session: { tokenValue: "t" },
    toast: vi.fn(),
  }),
}));
vi.mock("../app/area", () => ({
  useArea: () => ({ area: { name: "软件园", hubId: 2 } }),
}));
vi.mock("../mobile/ui", async (original) => ({
  ...(await original<object>()),
  useMobile: () => ({ openPanel: vi.fn(), confirm: vi.fn() }),
}));
vi.mock("./access", () => ({ useActionAccess: () => () => true }));
vi.mock("../motion/hooks", () => ({ useContentMotion: vi.fn() }));

let root: Root, host: HTMLDivElement, cache: QueryClient;
let sent: { path: string; query: Record<string, unknown> }[];
beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  sessionStorage.clear();
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  }));
  sent = [];
  app.api = createApi(
    bridgeToV2(async (path, options) => {
      sent.push({ path, query: options.query ?? {} });
      return {
        code: 0,
        data: {
          items: [],
          currentPage: options.query?.page ?? 1,
          totalItems: 30,
          totalPages: 3,
          hasNext: true,
        },
      };
    }),
  );
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  cache.clear();
  host.remove();
  vi.unstubAllGlobals();
});
function Address() {
  const loc = useLocation();
  return <output data-testid="address">{loc.pathname + loc.search}</output>;
}
async function render(path: string, view: React.ReactNode) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <MemoryRouter initialEntries={[path]}>
          {view}
          <Address />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
}

it("opens old favorites filter links as the first unfiltered page without ineffective controls", async () => {
  await render(
    "/favorites?q=不存在&category=soup&max=5&hub=2&tag=99&sort=PRICE_ASC&page=3",
    <Catalog favorites />,
  );
  expect(host.querySelector('[data-testid="address"]')?.textContent).toBe(
    "/favorites",
  );
  expect(
    host.querySelector(
      'input[name="q"], [aria-label="收藏排序"], .favorites-filter-toggle',
    ),
  ).toBeNull();
  expect(host.textContent).toContain("全部收藏");
  expect(sent.filter((r) => r.path === "/foods/favorites")).toEqual([
    { path: "/foods/favorites", query: { page: 1, pageSize: 12 } },
  ]);
});

it("keeps supported dish keyword/category search and normalizes retired sort/budget links", async () => {
  await render(
    "/search?q=牛肉&category=staple&sort=POPULAR&max=20&page=4",
    <Catalog />,
  );
  const address = host.querySelector('[data-testid="address"]')!.textContent!;
  expect(
    Object.fromEntries(new URLSearchParams(address.split("?")[1])),
  ).toEqual({ q: "牛肉", category: "staple" });
  expect(host.querySelector('[aria-label="菜品分类"]')).not.toBeNull();
  expect(
    host.querySelector(
      'option[value="POPULAR"], option[value="PRICE_ASC"], option[value="PRICE_DESC"]',
    ),
  ).toBeNull();
  expect(sent.filter((r) => r.path === "/foods/list")).toEqual([
    {
      path: "/foods/list",
      query: {
        restaurantId: undefined,
        page: 1,
        pageSize: 12,
        keyword: "牛肉",
        category: "主食",
      },
    },
  ]);
});

it("returns an empty later favorites page to the first page", async () => {
  await render("/favorites?page=2", <Catalog favorites />);
  expect(host.textContent).toContain("这一页没有收藏");
  const first = [...host.querySelectorAll("button")].find(
    (button) => button.textContent === "返回第一页",
  )!;
  expect(first).toBeDefined();
  await act(async () => first.click());
  expect(host.querySelector('[data-testid="address"]')?.textContent).toBe(
    "/favorites",
  );
  expect(
    sent.filter((request) => request.path === "/foods/favorites").at(-1)?.query
      .page,
  ).toBe(1);
});

it("preserves restaurant keyword and hub when removing old dish-only conditions", async () => {
  await render(
    "/search?type=shop&q=面馆&hub=2&min=10&category=staple&sort=POPULAR&page=4",
    <Catalog />,
  );
  const address = host.querySelector('[data-testid="address"]')!.textContent!;
  expect(
    Object.fromEntries(new URLSearchParams(address.split("?")[1])),
  ).toEqual({ type: "shop", q: "面馆", hub: "2" });
  expect(sent.filter((r) => r.path === "/restaurant/browse")).toEqual([
    {
      path: "/restaurant/browse",
      query: { page: 1, pageSize: 12, keyword: "面馆", hubId: 2 },
    },
  ]);
  const allAreas = [...host.querySelectorAll("button")].find(
    (button) => button.textContent === "全部区域",
  )!;
  expect(allAreas).toBeDefined();
  await act(async () => allAreas.click());
  expect(
    sent.filter((request) => request.path === "/restaurant/browse").at(-1)
      ?.query.hubId,
  ).toBeUndefined();
  const region = host.querySelector<HTMLInputElement>('input[name="region"]')!;
  region.checked = true;
  await act(async () =>
    region
      .closest("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(
    sent.filter((request) => request.path === "/restaurant/browse").at(-1)
      ?.query.hubId,
  ).toBe(2);
});

it("pages through a user's shares without advertising unsupported search or sorting", async () => {
  await render("/users/4", <UserFoods userId={4} heading="分享的菜" />);
  expect(
    host.querySelector('form[role="search"], [aria-label="搜索和筛选分享"]'),
  ).toBeNull();
  const next = [...host.querySelectorAll("button")].find(
    (b) => b.textContent === "下一页",
  )!;
  await act(async () => next.click());
  expect(
    sent.filter((r) => r.path === "/foods/by-user/4").at(-1)?.query,
  ).toEqual({ page: 2, pageSize: 12 });
});

it("normalizes saved admin sort and sends the supported menu order", async () => {
  writeAdminState(3, "foods.filters", {
    keyword: "面",
    restaurantId: 9,
    sort: "PRICE_ASC",
  });
  writeAdminState(3, "foods.page", 3);
  await render("/admin/foods", <AdminFoods />);
  expect(
    host.querySelector('option[value="PRICE_ASC"], option[value="POPULAR"]'),
  ).toBeNull();
  expect(sent.find((r) => r.path === "/admin/foods/list")?.query).toMatchObject(
    { page: 1, keyword: "面", restaurantId: 9, sort: "NEWEST" },
  );
  const sort = host.querySelector<HTMLSelectElement>('select[name="sort"]')!;
  expect([...sort.options].map((o) => o.value)).toEqual(["NEWEST", "MENU"]);
  sort.value = "MENU";
  await act(async () =>
    host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  expect(
    sent.filter((r) => r.path === "/admin/foods/list").at(-1)?.query.sort,
  ).toBe("MENU");
});
