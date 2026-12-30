import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { Apple, Beef, Cookie, Croissant, CupSoda, Heart, Mic, Milk, PawPrint, Snowflake, Sparkles, Wheat, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { useCart } from "@/lib/ekonomka/context";
import { activeLocale, useT } from "@/lib/ekonomka/i18n";
import { listenOnce } from "@/lib/ekonomka/voice";
import { formatMoney, toBase } from "@/lib/ekonomka/money";
import { type CurrencyCode, type StockStatus, type Tone, type Unit } from "@/lib/ekonomka/types";
import { BrandMark } from "./brand-mark";
import { UnitPick } from "./qty-pill";

const ICONS = { milk: Milk, apple: Apple, wheat: Wheat, croissant: Croissant, beef: Beef, sparkles: Sparkles, heart: Heart, paw: PawPrint, cup: CupSoda, snow: Snowflake, cookie: Cookie };

export function categoryIcon(name: string) {
  return ICONS[name as keyof typeof ICONS] ?? Sparkles;
}

export function toneClass(tone: Tone) {
  switch (tone) {
    case "navy":
      return "bg-ink text-paper";
    case "teal":
      return "bg-primary text-paper";
    case "persimmon":
      return "bg-accent text-paper";
    case "sand":
      return "bg-accent-soft text-ink";
    default:
      return "bg-primary-soft text-ink";
  }
}

export function StatusPill({ status }: { status: StockStatus }) {
  const t = useT();
  return <span className={cn("inline-flex max-w-full rounded-full px-2.5 py-1 text-center text-sm leading-snug font-bold whitespace-normal", statusClass(status))}>{t(`status.${status}`)}</span>;
}

export function statusClass(status: StockStatus) {
  switch (status) {
    case "in_stock":
      return "bg-primary-soft text-primary";
    case "running_low":
      return "bg-accent-soft text-ink";
    case "empty":
      return "bg-alert-soft text-alert";
    default:
      return "bg-line text-muted";
  }
}


const MARK_SKIP = new Set(["для", "of", "the", "and", "и", "з", "de", "la", "le", "der", "die", "das"]);

export function markLetters(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const significant = words.filter((word) => !MARK_SKIP.has(word.toLowerCase()));
  const source = significant.length ? significant : words;
  if (source.length >= 2) return `${source[0][0] ?? ""}${source[source.length - 1][0] ?? ""}`.toUpperCase();
  return (source[0] ?? name).slice(0, 2).toUpperCase();
}

export function StoreMark({ name, tone, product }: { name: string; tone: Tone; product?: boolean }) {
  return <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-bold", toneClass(tone))}>{product ? markLetters(name) : name.slice(0, 2).toUpperCase()}</span>;
}

export function Cash({
  amount,
  currency,
  className,
}: {
  amount: number;
  currency?: CurrencyCode;
  className?: string;
}) {
  const { state } = useCart();
  const base = state.settings.currency;
  const shown = currency ? toBase(amount, currency, base) : amount;
  return <span className={cn("tabular-nums", className)}>{formatMoney(shown, base)}</span>;
}

export function BackButton({ fallback, label, className, onIntent }: { fallback: "/" | "/pantry" | "/settings" | "/list" | "/deals"; label: string; className?: string; onIntent?: () => void }) {
  const router = useRouter();
  const can = useCanGoBack();
  const classNames = cn("tap w-fit", className);
  if (!can) return <Link to={fallback} className={classNames} onClick={onIntent}>{label}</Link>;
  return (
    <button type="button" className={classNames} onClick={() => { onIntent?.(); router.history.back(); }}>
      {label}
    </button>
  );
}

export function PageHeader({ kicker, title, action, className }: { kicker?: string; title: string; action?: ReactNode; className?: string }) {
  const extra = kicker && kicker.trim().toLowerCase() !== "ekonomka" ? kicker : null;
  return (
    <div className={cn("flex min-w-0 items-center justify-between gap-3", className)}>
      <div className="min-w-0">
        <BrandMark />
        {extra ? <p className="text-sm font-bold tracking-wide text-muted uppercase">{extra}</p> : null}
        <h1 className="font-display text-3xl leading-none md:text-4xl">{title}</h1>
      </div>
      {action}
    </div>
  );
}

export const sheetPanel =
  "scroll-pane max-h-[min(88dvh,100%)] w-full max-w-full touch-pan-y rounded-t-card bg-paper pt-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(6.5rem+env(safe-area-inset-bottom))] shadow-phone md:mb-4 md:max-w-3xl md:rounded-card";

export function SheetFrame({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-label={title}
        className={sheetPanel}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">{title}</h2>
          <button type="button" className="grid size-11 place-items-center rounded-full border border-line bg-card text-ink active:bg-primary-soft" onClick={onClose} aria-label={t("common.close")}>
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function UnitSwitch({ value, categoryId, onChange }: { value: Unit; categoryId?: string | null; onChange: (unit: Unit) => void }) {
  return <UnitPick unit={value} categoryId={categoryId} onChange={onChange} />;
}

export const btnPrimary = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-center font-bold text-paper active:brightness-95 disabled:opacity-50";
export const btnSecondary = "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-primary bg-primary-soft px-4 text-center font-bold leading-snug text-ink active:brightness-95 disabled:opacity-50";
export const chipOn = "inline-flex min-h-11 max-w-full items-center justify-center rounded-full border border-primary bg-primary px-3 text-center text-base leading-snug font-bold text-paper";
export const chipOff = "inline-flex min-h-11 max-w-full items-center justify-center rounded-full border border-primary bg-primary-soft px-3 text-center text-base leading-snug font-bold text-ink";

export function TalkButton({ onText }: { onText: (text: string) => void }) {
  const t = useT();
  const [listening, setListening] = useState(false);
  const session = useRef<{ stop: () => void } | null>(null);

  function hold(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (session.current) return;
    const heard = listenOnce(activeLocale(), (text) => {
      const name = text.replace(/\s+/g, " ").trim();
      if (name) onText(name);
    }, () => setListening(false));
    if (!heard) {
      toast(t("voice.unsupported"));
      return;
    }
    session.current = heard;
    setListening(true);
  }

  function release() {
    session.current?.stop();
    session.current = null;
    setListening(false);
  }

  return (
    <button
      type="button"
      aria-label={listening ? t("voice.listening") : t("voice.hold")}
      aria-pressed={listening}
      onPointerDown={hold}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(event) => event.preventDefault()}
      className={`grid size-14 shrink-0 place-items-center rounded-full border-2 text-paper shadow-card touch-manipulation ${listening ? "scale-105 border-alert bg-alert" : "border-primary bg-primary active:brightness-95"}`}
    >
      <Mic className="size-6" />
    </button>
  );
}
export const fieldClass = "h-12 w-full rounded-2xl border border-line bg-card px-3 text-base";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      {label}
      {children}
    </label>
  );
}

export function buzz() {
  try {
    navigator.vibrate?.(12);
  } catch {
    /* ignore */
  }
}
