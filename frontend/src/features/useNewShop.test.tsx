// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppContext, type AppState } from "../app/state";
import { useNewShop } from "./useNewShop";

const { mobile } = vi.hoisted(() => ({
  mobile: { draft: {}, setShopId: vi.fn(), setDraft: vi.fn() },
}));
vi.mock("../mobile/ui", () => ({
  useMobile: () => mobile,
  DesignIcon: () => null,
}));
vi.mock("../app/area", () => ({ useArea: () => ({ area: { hubId: 1 } }) }));

let root: Root, host: HTMLDivElement, cache: QueryClient;
let flow: ReturnType<typeof useNewShop>;
const createRestaurant = vi.fn();
const point = { gcjLng: 117.14, gcjLat: 36.667 };
const place = {
  id: "baidu-poi-123",
  poi: "baidu-poi-123",
  name: "地图上的店名",
  address: "软件园1号",
  point,
};

function Form() {
  flow = useNewShop();
  const location = useLocation();
  return (
    <form
      ref={flow.formRef}
      onSubmit={(e) => {
        e.preventDefault();
        flow.submit();
      }}
    >
      <output>{location.pathname}</output>
      <button disabled={!flow.canSubmit}>添加并继续</button>
    </form>
  );
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  createRestaurant.mockReset().mockResolvedValue({ id: 9 });
  mobile.setShopId.mockReset();
  mobile.setDraft.mockReset();
  const app = {
    api: { createRestaurant },
    user: { id: 10 },
    toast: vi.fn(),
  } as unknown as AppState;
  await act(async () =>
    root.render(
      <AppContext.Provider value={app}>
        <QueryClientProvider client={cache}>
          <MemoryRouter initialEntries={["/restaurants/new"]}>
            <Form />
          </MemoryRouter>
        </QueryClientProvider>
      </AppContext.Provider>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  cache.clear();
  host.remove();
  vi.unstubAllGlobals();
});

async function submit() {
  await act(async () =>
    host.querySelector<HTMLFormElement>("form")!.requestSubmit(),
  );
  expect(createRestaurant).toHaveBeenCalledOnce();
  expect(mobile.setShopId).toHaveBeenCalledWith(9);
  return createRestaurant.mock.calls[0][0];
}

it("preserves a selected map POI when the user edits its display name", async () => {
  await act(async () => flow.select(place));
  expect(host.textContent).toContain("/restaurants/new/details");
  await act(async () => flow.update({ name: "同一家店的简称" }));
  expect(await submit()).toMatchObject({
    name: "同一家店的简称",
    POI: place.poi,
    ...point,
  });
});

it("does not associate a manually relocated shop with the earlier map POI", async () => {
  await act(async () => flow.select(place));
  await act(async () =>
    flow.update({ point: { gcjLng: 117.15, gcjLat: 36.68 } }),
  );
  expect(await submit()).not.toHaveProperty("POI");
});

it("never sends a synthetic search result identity as a POI", async () => {
  await act(async () =>
    flow.select({
      id: "117.14,36.667:店铺",
      name: place.name,
      address: place.address,
      point,
    }),
  );
  expect(await submit()).not.toHaveProperty("POI");
});

it("still creates a shop from a manually selected location", async () => {
  await act(async () => flow.setKeyword("手动添加的店"));
  await act(async () => flow.select());
  await act(async () => flow.update({ point, address: "食堂2楼" }));
  expect(await submit()).toMatchObject({
    name: "手动添加的店",
    address: "食堂2楼",
    ...point,
  });
});
