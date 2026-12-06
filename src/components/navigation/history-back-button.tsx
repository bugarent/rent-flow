"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { navigateBack } from "@/lib/navigation/history-back";
import { cn } from "@/lib/utils";

/** In-app Back control that walks the browser history instead of jumping to a fixed route. */
export function HistoryBackButton({
  fallbackHref,
  className,
  children,
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  fallbackHref?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={cn(className)}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        navigateBack(router, fallbackHref);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
