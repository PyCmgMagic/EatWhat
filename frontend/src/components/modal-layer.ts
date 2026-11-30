type ModalLayer = {
  dialog: HTMLDialogElement;
  returnFocus: Element | null;
};

const layers: ModalLayer[] = [];
let unlockScroll: (() => void) | undefined;

/** Open a native modal; all mounted layers share one scroll lock. */
export function openModalLayer(
  dialog: HTMLDialogElement,
  returnFocus?: HTMLElement | null,
) {
  const layer: ModalLayer = {
    dialog,
    returnFocus: returnFocus ?? document.activeElement,
  };
  const root = document.documentElement;
  const body = document.body;
  const gutter = () => window.innerWidth - root.clientWidth;
  const scrollbar = gutter();
  dialog.showModal();
  if (!layers.length) {
    const overflow = root.style.overflow;
    const padding = body.style.paddingRight;
    const existingPadding =
      Number.parseFloat(getComputedStyle(body).paddingRight) || 0;
    root.style.overflow = "hidden";
    // Some browsers drop the reserved scrollbar gutter when locking the root.
    const lost = scrollbar - gutter();
    if (lost > 0) body.style.paddingRight = `${existingPadding + lost}px`;
    unlockScroll = () => {
      root.style.overflow = overflow;
      body.style.paddingRight = padding;
    };
  }
  layers.push(layer);

  return () => {
    const index = layers.indexOf(layer);
    if (index < 0) return;
    const wasTop = index === layers.length - 1;
    layers.splice(index, 1);
    // Navigation can remove a lower dialog before its access prompt. Preserve
    // that prompt's route back to the original trigger, not a detached control.
    for (const remaining of layers) {
      if (remaining.returnFocus && dialog.contains(remaining.returnFocus))
        remaining.returnFocus = layer.returnFocus;
    }
    dialog.close();
    const top = layers.at(-1);
    if (!top) {
      unlockScroll?.();
      unlockScroll = undefined;
    }
    const target = layer.returnFocus;
    if (
      wasTop &&
      target instanceof HTMLElement &&
      target.isConnected &&
      (!top || top.dialog.contains(target))
    )
      target.focus({ preventScroll: true });
  };
}
