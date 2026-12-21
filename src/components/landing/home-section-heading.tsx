import type { ReactNode } from "react";

/** Shared heading for homepage sections: small eyebrow, title, one-line subtitle, optional action. */
export function HomeSectionHeading({
  eyebrow,
  title,
  subtitle,
  action,
  tone = "light",
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <div className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0 max-w-2xl">
        {eyebrow ? (
          <p
            className={`mb-1.5 text-xs font-bold uppercase tracking-[0.14em] ${dark ? "text-sky-300" : "text-[#1d6fe8]"}`}
          >
            {eyebrow}
          </p>
        ) : null}
        <h2
          className={`break-words text-2xl font-extrabold leading-tight sm:text-3xl ${dark ? "text-white" : "text-[#0b1f4b]"}`}
        >
          {title}
        </h2>
        {subtitle ? (
          <p className={`mt-2 text-sm leading-relaxed sm:text-base ${dark ? "text-white/75" : "text-slate-600"}`}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
