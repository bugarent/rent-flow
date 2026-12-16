"use client";

import { useState } from "react";
import { useSurfaceDictionary } from "@/components/providers/use-surface-dictionary";
import {
  loadPartnerApplicationForm,
  loadPartnerDirectionModal,
  PartnerApplicationForm,
  PartnerDirectionModal,
} from "@/components/layout/lazy-modals";
import { preload } from "@/lib/client/preload";
import type { PartnerBusinessSector } from "@/lib/partners/business-sectors";

export function BecomePartnerCta({
  className = "inline-flex h-10 items-center rounded-md bg-[#22c55e] px-4 text-sm font-bold text-white hover:bg-[#16a34a]",
  label,
}: {
  className?: string;
  label?: string;
}) {
  const { dictionary } = useSurfaceDictionary();
  const [directionOpen, setDirectionOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [sector, setSector] = useState<PartnerBusinessSector | null>(null);

  const closeAll = () => {
    setDirectionOpen(false);
    setFormOpen(false);
    setSector(null);
    setMounted(false);
  };

  const warmModals = () => {
    preload(loadPartnerDirectionModal);
    preload(loadPartnerApplicationForm);
  };

  return (
    <>
      <button
        type="button"
        className={className}
        onPointerEnter={warmModals}
        onTouchStart={warmModals}
        onFocus={warmModals}
        onClick={() => {
          setMounted(true);
          setFormOpen(false);
          setSector(null);
          setDirectionOpen(true);
        }}
      >
        {label ?? dictionary.partner.applyCta}
      </button>
      {mounted ? (
        <>
          <PartnerDirectionModal
            open={directionOpen}
            onClose={closeAll}
            onSelect={(chosen) => {
              setSector(chosen);
              setDirectionOpen(false);
              setFormOpen(true);
            }}
          />
          {sector ? (
            <PartnerApplicationForm
              open={formOpen}
              initialSector={sector}
              onClose={closeAll}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
