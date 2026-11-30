// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { AppContext, type AppState } from "../app/state";
import { LoginDialogProvider } from "../app/auth-dialog";
import { VerificationDialogProvider } from "../app/verification-dialog";
import { FoodRating } from "../features/FoodRating";

it("browser Back closes the rating and verification prompt and restores scrolling", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const showModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "showModal",
  );
  const closeModal = Object.getOwnPropertyDescriptor(
    HTMLDialogElement.prototype,
    "close",
  );
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host),
    cache = new QueryClient();
  const previousOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "auto";
  let back = () => {};
  function HistoryControl() {
    const navigate = useNavigate();
    back = () => {
      void navigate(-1);
    };
    return null;
  }
  const app = {
    session: { tokenName: "test", tokenValue: "test" },
    user: { id: 3, verified: false, banned: false },
    api: { remoteConfig: vi.fn().mockResolvedValue({}) },
    toast: vi.fn(),
  } as unknown as AppState;
  try {
    await act(async () =>
      root.render(
        <AppContext.Provider value={app}>
          <QueryClientProvider client={cache}>
            <MemoryRouter initialEntries={["/", "/foods/7"]}>
              <LoginDialogProvider>
                <VerificationDialogProvider>
                  <HistoryControl />
                  <Routes>
                    <Route path="/" element={<p>首页</p>} />
                    <Route
                      path="/foods/7"
                      element={<FoodRating food={{ id: 7, name: "云吞" }} />}
                    />
                  </Routes>
                </VerificationDialogProvider>
              </LoginDialogProvider>
            </MemoryRouter>
          </QueryClientProvider>
        </AppContext.Provider>,
      ),
    );
    await act(async () =>
      host.querySelector<HTMLButtonElement>(".food-rating-entry")!.click(),
    );
    await act(async () =>
      host.querySelector<HTMLButtonElement>('[aria-label="打 4 分"]')!.click(),
    );
    expect(document.querySelectorAll("dialog[open]")).toHaveLength(2);
    await act(async () => back());
    expect(host.textContent).toContain("首页");
    expect(document.querySelectorAll("dialog[open]")).toHaveLength(0);
    expect(document.documentElement.style.overflow).toBe("auto");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    cache.clear();
    document.documentElement.style.overflow = previousOverflow;
    vi.unstubAllGlobals();
    if (showModal)
      Object.defineProperty(
        HTMLDialogElement.prototype,
        "showModal",
        showModal,
      );
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    if (closeModal)
      Object.defineProperty(HTMLDialogElement.prototype, "close", closeModal);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  }
});
