/** Tab favicon + title flash for unread cabinet messages. Client-only. */

const ALERT_LINK_ATTR = "data-rac-unread-favicon";

let cachedYellowHref = "";

export function yellowUnreadFaviconHref(): string {
  if (cachedYellowHref) return cachedYellowHref;
  if (typeof document === "undefined") return "";
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.clearRect(0, 0, 64, 64);
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fillStyle = "#facc15";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#854d0e";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(32, 32, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#0b1f4b";
  ctx.fill();
  cachedYellowHref = canvas.toDataURL("image/png");
  return cachedYellowHref;
}

type IconSnapshot = { href: string; type: string };

function iconLinks(): HTMLLinkElement[] {
  return [...document.querySelectorAll<HTMLLinkElement>("link[rel*='icon']")].filter(
    (link) => !link.hasAttribute(ALERT_LINK_ATTR),
  );
}

export function snapshotDocumentIcons(): IconSnapshot[] {
  return iconLinks().map((link) => ({
    href: link.getAttribute("href") || "",
    type: link.getAttribute("type") || "",
  }));
}

export function applyUnreadAlertFavicon(href: string) {
  if (!href) return;
  const links = iconLinks();
  if (!links.length) {
    const link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/png";
    link.href = href;
    link.setAttribute(ALERT_LINK_ATTR, "1");
    document.head.appendChild(link);
    return;
  }
  for (const link of links) {
    link.type = "image/png";
    link.href = href;
  }
}

export function restoreDocumentIcons(snapshot: IconSnapshot[]) {
  document.querySelectorAll(`link[${ALERT_LINK_ATTR}]`).forEach((node) => node.remove());
  const links = iconLinks();
  links.forEach((link, index) => {
    const saved = snapshot[index];
    if (!saved) return;
    if (saved.type) link.type = saved.type;
    else link.removeAttribute("type");
    if (saved.href) link.href = saved.href;
  });
}

export function pageIsAwayFromCabinet(): boolean {
  if (typeof document === "undefined") return false;
  return document.hidden || document.visibilityState !== "visible" || !document.hasFocus();
}
