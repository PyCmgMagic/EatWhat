// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Modal } from "./ui";

let root: Root, host: HTMLDivElement;
const html = document.documentElement;

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  // A 15px classic scrollbar, kept while locked only if a gutter is reserved.
  Object.defineProperty(html, "clientWidth", {
    configurable: true,
    get: () =>
      html.style.overflow === "hidden" &&
      html.style.scrollbarGutter !== "stable"
        ? window.innerWidth
        : window.innerWidth - 15,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  html.style.scrollbarGutter = "";
  html.style.overflow = "";
  document.body.style.paddingRight = "";
  vi.unstubAllGlobals();
});

async function open(trigger?: HTMLElement) {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <Modal title="确认" onClose={() => {}} returnFocus={trigger}>
          <p>内容</p>
        </Modal>
      </MemoryRouter>,
    ),
  );
}

it("locks scrolling on <html> and keeps the reserved gutter, then restores", async () => {
  html.style.scrollbarGutter = "stable";
  const trigger = document.createElement("button");
  document.body.append(trigger);
  await open(trigger);
  expect(html.style.overflow).toBe("hidden");
  // The gutter stays reserved, so no padding is added and the page keeps its width.
  expect(document.body.style.paddingRight).toBe("");
  await act(async () => root.render(<></>));
  expect(html.style.overflow).toBe("");
  // Focus goes back to what opened the dialog, not to a page container.
  expect(document.activeElement).toBe(trigger);
  trigger.remove();
});

it("pads back the scrollbar width the lock removed (Safari)", async () => {
  await open();
  expect(document.body.style.paddingRight).toBe("15px");
  await act(async () => root.render(<></>));
  expect(document.body.style.paddingRight).toBe("");
});

it("closing a preview inside an edit form does not submit the form", async () => {
  const submit = vi.fn(),
    close = vi.fn();
  await act(async () =>
    root.render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Modal title="照片预览" onClose={close}>
          <p>预览内容</p>
        </Modal>
      </form>,
    ),
  );
  await act(async () =>
    host.querySelector<HTMLButtonElement>('[aria-label="关闭弹窗"]')!.click(),
  );
  expect(close).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
});

it("keeps scrolling locked and focus in the top dialog when the lower dialog disappears first", async () => {
  html.style.overflow = "auto";
  document.body.style.paddingRight = "7px";
  const trigger = document.createElement("button");
  document.body.append(trigger);
  let ratingAction: HTMLButtonElement | null = null;
  const renderLayers = (rating: boolean, verification: boolean) =>
    act(async () =>
      root.render(
        <>
          {rating && (
            <Modal
              key="rating"
              title="评分"
              returnFocus={trigger}
              onClose={() => {}}
            >
              <button
                type="button"
                ref={(node) => {
                  ratingAction = node;
                }}
              >
                打 4 分
              </button>
            </Modal>
          )}
          {verification && (
            <Modal
              key="verification"
              title="认证"
              returnFocus={ratingAction}
              onClose={() => {}}
            >
              <button type="button" data-verification>
                去认证
              </button>
            </Modal>
          )}
        </>,
      ),
    );
  await renderLayers(true, false);
  ratingAction!.focus();
  await renderLayers(true, true);
  const verificationAction = host.querySelector<HTMLButtonElement>(
    "[data-verification]",
  )!;
  verificationAction.focus();
  await renderLayers(false, true);
  expect(html.style.overflow).toBe("hidden");
  expect(document.activeElement).toBe(verificationAction);
  await renderLayers(false, false);
  expect(html.style.overflow).toBe("auto");
  expect(document.body.style.paddingRight).toBe("7px");
  expect(document.activeElement).toBe(trigger);
  trigger.remove();
});

it("releases a stack during Strict Mode teardown without retaining a scroll lock", async () => {
  html.style.overflow = "auto";
  document.body.style.paddingRight = "7px";
  await act(async () =>
    root.render(
      <StrictMode>
        <Modal title="评分" onClose={() => {}}>
          <p>评分内容</p>
        </Modal>
        <Modal title="认证" onClose={() => {}}>
          <p>认证内容</p>
        </Modal>
      </StrictMode>,
    ),
  );
  expect(html.style.overflow).toBe("hidden");
  expect(document.body.style.paddingRight).toBe("22px");
  await act(async () => root.render(<p>新页面</p>));
  expect(host.querySelector("dialog")).toBeNull();
  expect(html.style.overflow).toBe("auto");
  expect(document.body.style.paddingRight).toBe("7px");
});
