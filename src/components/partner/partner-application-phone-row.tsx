"use client";

import { PhoneMessengerIcons } from "@/components/partner/phone-messenger-icons";
import { DialCodeSelect } from "@/components/partner/phone-country-field";
import type { PartnerSocialPlatform } from "@/lib/partner";
import { cn } from "@/lib/utils";

export function PartnerApplicationPhoneRow({
  label,
  iso2,
  onIso2Change,
  value,
  onChange,
  messengers,
  onMessengers,
  messengerLabels,
  invalid,
  messengersInvalid,
  hint,
}: {
  label: string;
  iso2: string;
  onIso2Change: (iso2: string) => void;
  value: string;
  onChange: (value: string) => void;
  messengers: PartnerSocialPlatform[];
  onMessengers: (next: PartnerSocialPlatform[]) => void;
  messengerLabels: Record<PartnerSocialPlatform, string>;
  /** Number missing or malformed: the whole row turns red. */
  invalid: boolean;
  /** No messenger picked: only the messenger logos turn red. */
  messengersInvalid: boolean;
  hint: string;
}) {
  return (
    <div data-invalid={invalid || messengersInvalid ? "true" : undefined}>
      <p className={cn("mb-1 text-sm font-semibold sm:mb-1.5 lg:mb-1", invalid ? "text-red-700" : "text-[#3a4553]")}>
        {label} <span className="text-[#e11d48]">*</span>
      </p>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 sm:flex sm:items-stretch max-sm:[&_button[aria-haspopup=listbox]]:min-h-11 max-sm:[&_button[aria-haspopup=listbox]]:w-auto max-sm:[&_button[aria-haspopup=listbox]]:rounded-lg lg:[&_[role=group]_button]:h-7 lg:[&_[role=group]_button]:w-7 lg:[&_button[aria-haspopup=listbox]]:min-h-10 lg:[&_button[aria-haspopup=listbox]]:w-[7.25rem]">
        <DialCodeSelect iso2={iso2} label={label} onChange={onIso2Change} invalid={invalid} />
        <div
          className={cn(
            "contents sm:flex sm:min-h-12 sm:min-w-0 sm:flex-1 sm:flex-wrap sm:items-center sm:gap-2 sm:rounded-xl sm:border sm:px-3 sm:py-1.5 lg:min-h-10 lg:py-0.5",
            invalid ? "sm:border-red-500 sm:bg-red-50" : "sm:border-[#c5ced8] sm:bg-white",
          )}
        >
          <input
            className={cn(
              "min-h-11 w-full min-w-0 flex-1 rounded-lg border px-3 text-base text-slate-900 outline-none sm:rounded-none sm:border-0 sm:bg-transparent sm:px-0 lg:min-h-9 lg:text-[15px]",
              invalid ? "border-red-500 bg-red-50" : "border-[#c5ced8] bg-white focus:border-sky-500",
            )}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            aria-label={label}
            aria-invalid={invalid || undefined}
            placeholder="555123456"
          />
          <div className="col-span-2 flex min-w-0 sm:contents max-sm:[&_[role=group]]:gap-2 max-sm:[&_[role=group]_button]:h-10 max-sm:[&_[role=group]_button]:w-14">
            <PhoneMessengerIcons
              selected={messengers}
              onChange={onMessengers}
              labels={messengerLabels}
              invalid={messengersInvalid}
            />
          </div>
        </div>
      </div>
      {invalid ? <p className="mt-1 text-sm font-semibold leading-snug text-red-700">{hint}</p> : null}
    </div>
  );
}
