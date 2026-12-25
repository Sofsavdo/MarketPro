"use client";

import { Check } from "lucide-react";

export type PaymentProvider = "tezcheck" | "click" | "payme";

export function PaymentProviderPicker({
  value,
  onChange,
  label,
  tezcheckAvailable = true,
}: {
  value: PaymentProvider;
  onChange: (provider: PaymentProvider) => void;
  label: string;
  tezcheckAvailable?: boolean;
}) {
  const providers = [
    ...(tezcheckAvailable ? [["tezcheck", "TezCheck · Click / Payme / Uzum", "#95c83d"] as const] : []),
    ["click", "CLICK", "#0a5ca8"] as const,
    ["payme", "Payme", "#23a768"] as const,
  ];
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-medium text-slate-400">{label}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label={label}>
        {providers.map(([provider, name, brandColor]) => {
          const selected = value === provider;
          return (
            <button
              key={provider}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(provider)}
              className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${selected ? "border-amber-300/70 bg-amber-300/[0.08] text-white shadow-sm shadow-amber-950/10" : "border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500"}`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: brandColor }} />
                <span className="truncate">{name}</span>
              </span>
              {selected && <Check className="h-4 w-4 shrink-0 text-amber-300" />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
