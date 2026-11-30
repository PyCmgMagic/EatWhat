// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import DesktopSearch from "./DesktopSearch";

let root: Root, host: HTMLDivElement;
function LocationValue() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname + location.search}
    </output>
  );
}
async function mount() {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <DesktopSearch />
        <LocationValue />
      </MemoryRouter>,
    ),
  );
}
function input() {
  return host.querySelector<HTMLInputElement>(".pc-header-search input")!;
}
async function focusSearch() {
  await act(async () => input().focus());
}
async function enter(value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(input(), value);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function button(text: string) {
  return [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent === text || item.ariaLabel === text,
  )!;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

it("opens suggestions on focus and closes with Escape", async () => {
  await mount();
  expect(host.querySelector(".pc-header-search-panel")).toBeNull();
  await focusSearch();
  expect(host.querySelector(".pc-header-search-panel")).not.toBeNull();
  expect(input().getAttribute("aria-expanded")).toBe("true");
  await act(async () =>
    input().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );
  expect(host.querySelector(".pc-header-search-panel")).toBeNull();
});

it("submits a restaurant query from the header and stores recent searches", async () => {
  await mount();
  await focusSearch();
  await enter("云吞");
  await act(async () => button("店铺").click());
  await act(async () => button("搜索店铺").click());
  expect(host.querySelector('[data-testid="location"]')!.textContent).toBe(
    "/search?q=%E4%BA%91%E5%90%9E&type=shop",
  );
  expect(
    JSON.parse(localStorage.getItem("eatwhat-recent-searches-v1")!)[0],
  ).toEqual({ query: "云吞", kind: "shop" });
  input().blur();
  await focusSearch();
  expect(host.querySelector(".pc-header-search-panel")!.textContent).toContain(
    "最近搜索",
  );
});

it("submits a recent keyword without navigating to a separate search form", async () => {
  localStorage.setItem(
    "eatwhat-recent-searches-v1",
    JSON.stringify([{ query: "麻辣香锅", kind: "food" }]),
  );
  await mount();
  await focusSearch();
  await act(async () =>
    host.querySelector<HTMLButtonElement>(".pc-search-suggestion")!.click(),
  );
  expect(host.querySelector('[data-testid="location"]')!.textContent).toBe(
    "/search?q=%E9%BA%BB%E8%BE%A3%E9%A6%99%E9%94%85",
  );
});

it.each([1100, 1440])(
  "Escape restores the visible search entry at %ipx without reopening",
  async (width) => {
    vi.stubGlobal("innerWidth", width);
    await mount();
    await focusSearch();
    const suggestion = host.querySelector<HTMLButtonElement>(
      ".pc-search-suggestion",
    )!;
    suggestion.focus();
    await act(async () =>
      suggestion.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(host.querySelector(".pc-header-search-panel")).toBeNull();
    expect(document.activeElement).toBe(
      width > 1250 ? input() : host.querySelector(".pc-compact-search"),
    );
    expect(input().getAttribute("aria-expanded")).toBe("false");
  },
);

it("the focused wide search entry can reopen after Escape by click or ArrowDown", async () => {
  vi.stubGlobal("innerWidth", 1440);
  await mount();
  await focusSearch();
  const escape = () =>
    act(async () =>
      input().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
  await escape();
  await act(async () => input().click());
  expect(input().getAttribute("aria-expanded")).toBe("true");
  await escape();
  await act(async () =>
    input().dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    ),
  );
  expect(input().getAttribute("aria-expanded")).toBe("true");
  await act(
    async () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
  expect(document.activeElement).toBe(
    host.querySelector(".pc-search-suggestion"),
  );
});

it("an outside pointer dismissal preserves the clicked control's focus", async () => {
  await mount();
  await focusSearch();
  const outside = document.createElement("button");
  document.body.append(outside);
  await act(async () => {
    outside.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    outside.focus();
  });
  expect(host.querySelector(".pc-header-search-panel")).toBeNull();
  expect(document.activeElement).toBe(outside);
  outside.remove();
});

it("reopening during the closing motion cancels pending focus restoration", async () => {
  vi.stubGlobal("innerWidth", 1100);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const originalAnimate = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "animate",
  );
  Object.defineProperty(HTMLElement.prototype, "animate", {
    configurable: true,
    value() {
      let reject!: (reason: Error) => void;
      const finished = new Promise<Animation>((_resolve, fail) => {
        reject = fail;
      });
      return {
        finished,
        cancel: () => reject(new Error("cancelled")),
        currentTime: 0,
      };
    },
  });
  const rect = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue({
      x: 20,
      y: 20,
      left: 20,
      top: 20,
      right: 230,
      bottom: 62,
      width: 210,
      height: 42,
      toJSON: () => ({}),
    });
  try {
    await mount();
    await focusSearch();
    await act(async () =>
      input().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(
      host
        .querySelector(".pc-header-search-wrap")
        ?.getAttribute("data-closing"),
    ).toBe("true");
    await act(async () =>
      host.querySelector<HTMLButtonElement>(".pc-compact-search")!.click(),
    );
    await act(
      async () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    expect(input().getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(input());
    expect(
      host
        .querySelector(".pc-header-search-wrap")
        ?.getAttribute("data-closing"),
    ).toBe("false");
  } finally {
    rect.mockRestore();
    if (originalAnimate)
      Object.defineProperty(HTMLElement.prototype, "animate", originalAnimate);
    else Reflect.deleteProperty(HTMLElement.prototype, "animate");
  }
});
