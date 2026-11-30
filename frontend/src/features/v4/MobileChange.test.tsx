// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "../../api/client";
import { AppContext, type AppState } from "../../app/state";
import { MobileChange } from "./Account";

let host: HTMLDivElement, root: Root, cache: QueryClient;
const api = {
  mobileChangeOldCode: vi.fn(),
  mobileChangeNewCode: vi.fn(),
  mobileChangeCommit: vi.fn(),
};
const toast = vi.fn(),
  refreshMe = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  for (const call of Object.values(api))
    call.mockReset().mockResolvedValue(null);
  toast.mockReset();
  refreshMe.mockReset();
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
  vi.useRealTimers();
});

async function open() {
  const app = {
    api,
    user: { id: 10, phone: "13800000010" },
    session: { tokenName: "t", tokenValue: "s" },
    toast,
    refreshMe,
  } as unknown as AppState;
  await act(() =>
    root.render(
      <AppContext.Provider value={app}>
        <QueryClientProvider client={cache}>
          <MemoryRouter initialEntries={["/settings/phone"]}>
            <MobileChange />
          </MemoryRouter>
        </QueryClientProvider>
      </AppContext.Provider>,
    ),
  );
}
const input = (index: number) =>
  host.querySelectorAll<HTMLInputElement>("form input")[index];
const button = (text: string) =>
  [...host.querySelectorAll("button")].find(
    (node) => node.textContent === text,
  )!;
async function fill(index: number, value: string) {
  await act(() => {
    const node = input(index);
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function sendNew() {
  await fill(0, "123456");
  await fill(1, "13800000011");
  await act(async () => button("发送新手机号验证码").click());
}

it("returns to old-phone verification when the server says it expired", async () => {
  api.mobileChangeCommit.mockRejectedValueOnce(
    new ApiError("请先验证当前手机号", 40002),
  );
  await open();
  await sendNew();
  await fill(2, "654321");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600_001);
  });
  await act(async () => button("确认更换手机号").click());
  expect(input(0).disabled).toBe(false);
  expect(input(0).value).toBe("");
  expect(input(1).disabled).toBe(false);
  expect(input(1).value).toBe("13800000011");
  expect(document.activeElement).toBe(input(0));
  expect(api.mobileChangeOldCode).not.toHaveBeenCalled();
  await act(async () => button("发送原手机号验证码").click());
  expect(api.mobileChangeOldCode).toHaveBeenCalledTimes(1);
  await sendNew();
  await fill(2, "222222");
  await act(async () => button("确认更换手机号").click());
  expect(api.mobileChangeCommit).toHaveBeenLastCalledWith(
    "13800000011",
    "222222",
  );
  expect(host.textContent).toContain("手机号已更换");
});

it("lets the user restart verification without sending an extra message", async () => {
  await open();
  await sendNew();
  await act(async () => button("重新验证原手机号").click());
  expect(input(0).disabled).toBe(false);
  expect(input(0).value).toBe("");
  expect(input(1).disabled).toBe(false);
  expect(api.mobileChangeOldCode).not.toHaveBeenCalled();
  expect(api.mobileChangeNewCode).toHaveBeenCalledTimes(1);
  await fill(1, "13800000012");
  expect(input(1).value).toBe("13800000012");
});

it("keeps the new-phone step after an incorrect new-phone code", async () => {
  api.mobileChangeCommit.mockRejectedValueOnce(new ApiError("验证码错误", 30005));
  await open();
  await sendNew();
  await fill(2, "654321");
  await act(async () => button("确认更换手机号").click());
  expect(input(0).disabled).toBe(true);
  expect(input(2).disabled).toBe(false);
  expect(button("确认更换手机号").disabled).toBe(false);
  expect(api.mobileChangeOldCode).not.toHaveBeenCalled();
});

it("reopens old-phone verification if resending discovers the old code was consumed", async () => {
  await open();
  await sendNew();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600_001);
  });
  api.mobileChangeNewCode.mockRejectedValueOnce(
    new ApiError("验证码错误", 30005),
  );
  await act(async () => button("重新发送新手机号验证码").click());
  expect(input(0).disabled).toBe(false);
  expect(input(0).value).toBe("");
  expect(button("发送原手机号验证码")).toBeDefined();
  expect(api.mobileChangeOldCode).not.toHaveBeenCalled();
});

it("blocks restarting and submitting while a new code is being sent", async () => {
  await open();
  await sendNew();
  await fill(2, "654321");
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60_001);
  });
  let finish!: () => void;
  api.mobileChangeNewCode.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await act(async () => button("重新发送新手机号验证码").click());
  expect(button("重新验证原手机号").disabled).toBe(true);
  expect(button("确认更换手机号").disabled).toBe(true);
  await act(async () => {
    host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(api.mobileChangeCommit).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(button("重新验证原手机号").disabled).toBe(false);
});
