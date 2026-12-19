"use client";

import { useEffect, useRef } from "react";
import {
  applyUnreadAlertFavicon,
  restoreDocumentIcons,
  snapshotDocumentIcons,
  yellowUnreadFaviconHref,
} from "@/lib/unread-tab-blink";

const BLINK_MS = 900;

/**
 * Alternates a yellow favicon and alert title while `active` is true.
 * Restores the original tab chrome and clears timers on stop or unmount.
 */
export function UnreadTabBlink({
  active,
  alertTitle,
}: {
  active: boolean;
  alertTitle: string;
}) {
  const originalTitleRef = useRef("");
  const iconSnapshotRef = useRef<ReturnType<typeof snapshotDocumentIcons>>([]);

  useEffect(() => {
    if (!active) return;

    originalTitleRef.current = document.title;
    iconSnapshotRef.current = snapshotDocumentIcons();
    const yellowHref = yellowUnreadFaviconHref();
    let showingAlert = false;

    const showAlert = () => {
      showingAlert = true;
      document.title = alertTitle;
      applyUnreadAlertFavicon(yellowHref);
    };
    const showOriginal = () => {
      showingAlert = false;
      if (document.title !== alertTitle) {
        originalTitleRef.current = document.title;
      }
      document.title = originalTitleRef.current;
      restoreDocumentIcons(iconSnapshotRef.current);
    };

    showAlert();
    const timer = window.setInterval(() => {
      if (showingAlert) showOriginal();
      else showAlert();
    }, BLINK_MS);

    const onTitleDrift = () => {
      if (!showingAlert && document.title !== alertTitle) {
        originalTitleRef.current = document.title;
      }
    };
    const titleObserver = new MutationObserver(onTitleDrift);
    const titleNode = document.querySelector("title");
    if (titleNode) titleObserver.observe(titleNode, { childList: true, characterData: true, subtree: true });

    return () => {
      window.clearInterval(timer);
      titleObserver.disconnect();
      restoreDocumentIcons(iconSnapshotRef.current);
      if (document.title === alertTitle && originalTitleRef.current) {
        document.title = originalTitleRef.current;
      }
    };
  }, [active, alertTitle]);

  return null;
}
