// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppProvider } from "../app/context";
import { writeSession } from "../app/runtime";
import ProfileSpaceHeader from "./ProfileSpaceHeader";

let host: HTMLDivElement;
let root: Root;
let resolveFoods: (response: Response) => void;
let readCoverData: () => unknown;
let clearCache: () => void;
const ok = (data: unknown) => new Response(JSON.stringify({ code: 0, data }));
function CoverDataProbe() {
  const cache = useQueryClient();
  readCoverData = () => cache.getQueryState(["foods", "mine", 1]);
  clearCache = () => cache.clear();
  return null;
}

async function spin(condition: () => boolean) {
  for (let i = 0; i < 70 && !condition(); i++)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  expect(condition(), "test setup condition").toBe(true);
}

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  sessionStorage.clear();
  writeSession({ tokenName: "satoken", tokenValue: "profile-cover" });
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const path = String(input).split("?")[0];
      if (path.endsWith("/user/info"))
        return Promise.resolve(
          ok({ id: 11, displayName: "食友甲", verified: true, banned: false }),
        );
      if (path.endsWith("/foods/my"))
        return new Promise<Response>((resolve) => {
          resolveFoods = resolve;
        });
      return Promise.resolve(ok({ items: [], hasNext: false }));
    }),
  );
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <AppProvider>
        <CoverDataProbe />
        <MemoryRouter initialEntries={["/me"]}>
          <ProfileSpaceHeader />
        </MemoryRouter>
      </AppProvider>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  writeSession(null);
  vi.unstubAllGlobals();
});

it("uses a neutral loading stage before applying the real cover color", async () => {
  await spin(() => !!host.querySelector(".profile-overview-hero"));
  const hero = host.querySelector<HTMLElement>(".profile-overview-hero")!;
  expect(hero.getAttribute("aria-busy")).toBe("true");
  expect(hero.style.getPropertyValue("--profile-stage")).toBe("#E8E1D8");
  expect(host.querySelector(".profile-overview-cover img")).toBeNull();
  await spin(() => typeof resolveFoods === "function");
  await act(async () => {
    resolveFoods(
      ok({
        items: [
          {
            id: 71,
            name: "真实菜品",
            pictureUrls: ["https://cdn.example.com/real-cover.jpg"],
            stageColor: "porcelain",
          },
        ],
        hasNext: false,
      }),
    );
  });
  expect(readCoverData()).toMatchObject({
    status: "success",
    data: { items: [{ id: 71, stageColor: "porcelain" }] },
  });
  await spin(
    () => hero.style.getPropertyValue("--profile-stage") === "#9DB8D9",
  );
  expect(hero.style.getPropertyValue("--profile-stage")).toBe("#9DB8D9");
  expect(
    host.querySelector(".profile-overview-cover img")?.getAttribute("src"),
  ).toBe("https://cdn.example.com/real-cover.jpg");
});

it("uses the cover from the public profile without listing my dishes", async () => {
  await act(async () => clearCache());
  await act(async () => root.unmount());
  const paths: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const path = String(input).split("?")[0];
      paths.push(path);
      if (path.endsWith("/user/info"))
        return Promise.resolve(
          ok({ id: 11, displayName: "食友甲", verified: true, banned: false }),
        );
      if (path.endsWith("/user/userInfo"))
        return Promise.resolve(
          ok({
            id: 11,
            displayName: "食友甲",
            coverFoodId: null,
            coverUrl: "https://cdn.example.com/latest.jpg",
          }),
        );
      return Promise.resolve(ok({ items: [], hasNext: false }));
    }),
  );
  root = createRoot(host);
  await act(async () =>
    root.render(
      <AppProvider>
        <MemoryRouter initialEntries={["/me"]}>
          <ProfileSpaceHeader />
        </MemoryRouter>
      </AppProvider>,
    ),
  );
  await spin(
    () =>
      host.querySelector(".profile-overview-cover img")?.getAttribute("src") ===
      "https://cdn.example.com/latest.jpg",
  );
  expect(
    host.querySelector(".profile-overview-cover")?.getAttribute("data-cover-kind"),
  ).toBe("photo");
  expect(paths.some((path) => path.endsWith("/foods/my"))).toBe(false);
});
