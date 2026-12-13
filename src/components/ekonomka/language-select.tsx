import { useMemo } from "react";
import { Check, Globe } from "lucide-react";
import { LANGUAGES } from "@/lib/ekonomka/catalog";
import { getLanguage, setActiveLanguage } from "@/lib/ekonomka/i18n";

/** Country flag for each language actually shipped. Fixed slot so a two-letter fallback stays aligned. */
const LANGUAGE_FLAGS: Record<string, string> = {
  bg: "🇧🇬",
  bs: "🇧🇦",
  cs: "🇨🇿",
  da: "🇩🇰",
  de: "🇩🇪",
  el: "🇬🇷",
  en: "🇬🇧",
  "en-CA": "🇨🇦",
  "en-US": "🇺🇸",
  es: "🇪🇸",
  et: "🇪🇪",
  fi: "🇫🇮",
  fr: "🇫🇷",
  ga: "🇮🇪",
  hr: "🇭🇷",
  hu: "🇭🇺",
  is: "🇮🇸",
  it: "🇮🇹",
  lb: "🇱🇺",
  lt: "🇱🇹",
  lv: "🇱🇻",
  mk: "🇲🇰",
  mt: "🇲🇹",
  nb: "🇳🇴",
  nl: "🇳🇱",
  pl: "🇵🇱",
  pt: "🇵🇹",
  ro: "🇷🇴",
  ru: "🇷🇺",
  sk: "🇸🇰",
  sl: "🇸🇮",
  sq: "🇦🇱",
  sr: "🇷🇸",
  sv: "🇸🇪",
  uk: "🇺🇦",
};

export const lightChoice = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-line bg-card px-4 text-base font-bold text-ink";

function FlagBadge({ flag }: { flag: string }) {
  return (
    <span className="inline-grid w-10 shrink-0 place-items-center text-base leading-none" aria-hidden>
      {flag}
    </span>
  );
}

export function LanguagePicker({
  id,
  open,
  onToggle,
  onSelect,
}: {
  id: string;
  open: boolean;
  onToggle: () => void;
  onSelect: (languageId: string) => void;
}) {
  const language = getLanguage();
  const languages = useMemo(
    () => [...LANGUAGES].sort((a, b) => a.native.localeCompare(b.native, "en", { sensitivity: "base" })),
    [],
  );
  const current = languages.find((item) => item.id === language) ?? languages[0];

  return (
    <div className="grid w-full min-w-0 gap-2">
      <button
        type="button"
        className={lightChoice}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={id}
        onClick={onToggle}
      >
        <Globe className="size-5 shrink-0" aria-hidden />
        <span className="min-w-0 truncate">Language · {current?.native ?? "English"}</span>
        <span className="shrink-0" aria-hidden>
          {open ? "▴" : "▾"}
        </span>
      </button>
      {open ? (
        <ul id={id} role="listbox" aria-label="Language" className="max-h-[min(18rem,45dvh)] w-full overflow-y-auto rounded-2xl border border-line bg-card p-1 shadow-card">
          {languages.map((item) => {
            const selected = item.id === language;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-base font-bold ${selected ? "bg-primary text-paper" : "text-ink"}`}
                  onClick={() => {
                    setActiveLanguage(item.id);
                    onSelect(item.id);
                  }}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <FlagBadge flag={LANGUAGE_FLAGS[item.id] ?? ""} />
                    <span className="min-w-0 break-words">{item.native}</span>
                  </span>
                  {selected ? <Check className="size-5 shrink-0" aria-hidden /> : <span className="size-5 shrink-0" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
