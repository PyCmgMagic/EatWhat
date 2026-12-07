// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { AppProvider } from "../app/context";
import { writeSession } from "../app/runtime";
import ProfileGrowth from "./ProfileGrowth";

const ok = (data: unknown) => new Response(JSON.stringify({ code: 0, data }));

it("shows the equipped title with its rarity next to the level on my profile", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const path = String(input).split("?")[0];
      if (path.endsWith("/user/info"))
        return Promise.resolve(ok({ id: 11, verified: true, banned: false }));
      if (path.endsWith("/user/level"))
        return Promise.resolve(
          ok({ level: 4, experience: 320, title: "端水大师", titleRarity: "RARE" }),
        );
      return Promise.resolve(ok({ items: [], hasNext: false }));
    }),
  );
  writeSession({ tokenName: "satoken", tokenValue: "profile-growth-title" });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <AppProvider>
          <MemoryRouter>
            <ProfileGrowth compact />
          </MemoryRouter>
        </AppProvider>,
      ),
    );
    for (let i = 0; i < 70 && !host.querySelector(".user-title-badge"); i++)
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    const badge = host.querySelector(".user-title-badge");
    expect(badge?.textContent).toBe("端水大师");
    expect(badge?.getAttribute("data-rarity")).toBe("RARE");
    expect(host.querySelector(".profile-growth")?.getAttribute("aria-label")).toContain(
      "称号 端水大师",
    );
  } finally {
    await act(async () => root.unmount());
    host.remove();
    writeSession(null);
    vi.unstubAllGlobals();
  }
});
