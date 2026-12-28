import { BRAND_LOGO_WEBP } from "@/lib/brand-logo";

/**
 * First document load only. The node stays in the tree so hydration matches;
 * an inline script hides it as soon as the page HTML is ready, and client
 * navigations never show it again because `html.rac-ready` remains set.
 * Layout is inline so the mark is centered even before the stylesheet arrives.
 */
export function BootSplash() {
  return (
    <>
      <style>{`
        #boot-splash{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:#fff;animation:rac-boot-hide .01s linear 1.25s forwards}
        html.rac-ready #boot-splash{display:none}
        @keyframes rac-boot-hide{to{visibility:hidden;opacity:0;pointer-events:none}}
        @keyframes rac-boot-spin{to{transform:rotate(360deg)}}
        #boot-splash .rac-boot-mark{position:relative;display:flex;align-items:center;justify-content:center;width:176px;height:176px}
        #boot-splash .rac-boot-arc{position:absolute;inset:0;border-radius:999px;border:3px solid rgba(0,168,107,.18);border-top-color:#00c853;border-right-color:#b8c4ce;animation:rac-boot-spin .75s linear infinite;pointer-events:none}
        @media (min-width:640px){#boot-splash .rac-boot-mark{width:192px;height:192px}}
      `}</style>
      <div id="boot-splash" aria-hidden>
        <div className="rac-boot-mark">
          <span className="rac-boot-arc" />
          <img
            src={BRAND_LOGO_WEBP}
            alt=""
            width={148}
            height={148}
            style={{ width: 148, height: 148, objectFit: "contain" }}
          />
        </div>
      </div>
    </>
  );
}
