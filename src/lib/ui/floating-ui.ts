/** Close every portaled dropdown/menu so only one floating layer is visible. */
export const CLOSE_FLOATING_UI_EVENT = "rac:close-floating-ui";

export function closeFloatingUi(exceptId?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(CLOSE_FLOATING_UI_EVENT, { detail: { exceptId: exceptId || "" } }),
  );
}
