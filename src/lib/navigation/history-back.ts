"use client";

type BackRouter = {
  back: () => void;
  push: (href: string) => void;
  replace?: (href: string) => void;
};

/**
 * Prefer the real browser history stack (step-by-step back).
 * Only jump to `fallbackHref` when this tab has nowhere meaningful to go.
 */
export function navigateBack(router: BackRouter, fallbackHref?: string) {
  if (typeof window !== "undefined") {
    const hist = window.history.length;
    // New tab / direct open often reports length 1 or 2 with no prior app page.
    if (hist > 1) {
      router.back();
      return;
    }
  }
  const fallback = String(fallbackHref || "").trim();
  if (fallback) {
    router.push(fallback);
    return;
  }
  router.back();
}

/**
 * Finish a form/detail flow: replace the current entry so Back skips the form
 * and returns to whatever was open before it was opened.
 */
export function finishAndGo(router: BackRouter, href: string) {
  const next = String(href || "").trim() || "/";
  if (router.replace) {
    router.replace(next);
    return;
  }
  router.push(next);
}
