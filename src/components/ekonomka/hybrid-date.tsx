import { useEffect, useId, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { datePatternHint, formatDayKeyLocal, parseLocalDayKey } from "@/lib/ekonomka/money";
import { getLanguage, useT } from "@/lib/ekonomka/i18n";
import { fieldClass } from "./ui";

export function HybridDateField({
  label,
  value,
  language,
  region,
  country,
  onChange,
}: {
  label: string;
  value: string;
  language: string;
  region?: string;
  country?: string;
  onChange: (dayKey: string | null, raw: string) => void;
}) {
  const t = useT();
  const pickerId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const lang = language || getLanguage();
  const hint = datePatternHint(lang, region, country);
  const [text, setText] = useState(() => formatDayKeyLocal(value, lang, region, country));
  const parsed = parseLocalDayKey(text, lang, region, country);
  const invalid = text.trim().length > 0 && !parsed;

  useEffect(() => {
    setText(formatDayKeyLocal(value, lang, region, country));
  }, [value, lang, region, country]);

  function commit(raw: string) {
    setText(raw);
    const next = parseLocalDayKey(raw, lang, region, country);
    onChange(next, raw);
  }

  return (
    <div className="grid gap-1">
      <label className="grid gap-1 text-sm font-bold" htmlFor={`${pickerId}-text`}>
        {label}
        <span className="flex min-w-0 items-stretch gap-2">
          <input
            id={`${pickerId}-text`}
            className={fieldClass}
            inputMode="numeric"
            autoComplete="off"
            placeholder={hint}
            value={text}
            aria-invalid={invalid}
            onChange={(event) => commit(event.target.value)}
          />
          <button
            type="button"
            className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-card text-ink"
            aria-label={t("bill.datePick")}
            onClick={() => {
              const input = picker.current;
              if (!input) return;
              try {
                if (typeof input.showPicker === "function") input.showPicker();
                else input.click();
              } catch {
                input.click();
              }
            }}
          >
            <CalendarDays className="size-5" />
          </button>
        </span>
      </label>
      <input
        ref={picker}
        id={pickerId}
        className="sr-only"
        type="date"
        tabIndex={-1}
        value={parsed ?? value}
        onChange={(event) => {
          const next = event.target.value;
          if (!next) return;
          setText(formatDayKeyLocal(next, lang, region, country));
          onChange(next, formatDayKeyLocal(next, lang, region, country));
        }}
      />
      <p className="text-sm text-muted">{t("bill.dateHint", { format: hint })}</p>
      {invalid ? <p className="text-sm font-bold text-alert">{t("bill.dateInvalid", { format: hint })}</p> : null}
    </div>
  );
}
