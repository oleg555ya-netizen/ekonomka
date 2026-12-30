import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { bumpQty, retargetMeasure } from "@/lib/ekonomka/amount";
import { useCartShell } from "@/lib/ekonomka/context";
import { activeLocale, useT } from "@/lib/ekonomka/i18n";
import type { Unit } from "@/lib/ekonomka/types";
import { asUnit, unitMarketOf, unitsForPicker } from "@/lib/ekonomka/units";

export function shownQty(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "1";
  const rounded = Math.round(value * 1_000_000) / 1_000_000;
  return rounded.toLocaleString(activeLocale(), { maximumFractionDigits: 6 });
}

export function UnitPick({
  unit,
  categoryId,
  onChange,
}: {
  unit: Unit;
  categoryId?: string | null;
  onChange: (unit: Unit) => void;
}) {
  const t = useT();
  const { state } = useCartShell();
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; maxH: number } | null>(null);
  const safeUnit = asUnit(unit) ?? "pcs";
  const market = unitMarketOf(state?.settings.country, state?.settings.region);
  const units = unitsForPicker(market, categoryId, safeUnit);
  const shown = moreOpen ? [...units.primary, ...units.more] : units.primary;

  function placeMenu() {
    const el = root.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(240, window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const gap = 4;
    const spaceBelow = window.innerHeight - rect.bottom - gap - 8;
    const spaceAbove = rect.top - gap - 8;
    const up = spaceBelow < 196 && spaceAbove > spaceBelow;
    const maxH = Math.max(132, up ? spaceAbove : spaceBelow);
    setPos(up
      ? { bottom: window.innerHeight - rect.top + gap, left, maxH }
      : { top: rect.bottom + gap, left, maxH });
  }

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      setMoreOpen(false);
      return;
    }
    placeMenu();
    function onWin() {
      placeMenu();
    }
    window.addEventListener("resize", onWin);
    window.addEventListener("scroll", onWin, true);
    return () => {
      window.removeEventListener("resize", onWin);
      window.removeEventListener("scroll", onWin, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (root.current?.contains(target) || menu.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative inline-flex min-w-0" data-unit-menu={open ? "" : undefined}>
      <button
        type="button"
        className="unit-switch"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${t("list.changeUnit")}: ${t(`unit.${safeUnit}`)}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="max-w-[5.75rem] truncate">{t(`unit.${safeUnit}`)}</span>
        <ChevronDown className="size-3.5 shrink-0" aria-hidden />
      </button>
      {open && pos ? createPortal(
        <div
          ref={menu}
          className="fixed z-[80] grid w-60 max-w-[calc(100vw-2rem)] grid-cols-2 gap-1 overflow-y-auto rounded-2xl border border-line bg-card p-2 shadow-card"
          style={{ top: pos.top, bottom: pos.bottom, left: pos.left, maxHeight: pos.maxH }}
          role="listbox"
          aria-label={t("list.changeUnit")}
        >
          {shown.map((item) => (
            <button
              key={item}
              type="button"
              role="option"
              aria-selected={item === safeUnit}
              className={`min-h-11 min-w-0 break-words rounded-2xl border px-2 py-1 text-xs font-bold leading-tight ${item === safeUnit ? "border-primary bg-primary text-paper" : "border-line bg-paper text-ink"}`}
              onClick={() => {
                onChange(item);
                setOpen(false);
              }}
            >
              {t(`unit.${item}`)}
            </button>
          ))}
          {units.more.length > 0 && !moreOpen ? (
            <button
              type="button"
              className="col-span-2 min-h-11 rounded-2xl border border-line bg-paper px-2 text-xs font-bold text-ink"
              onClick={() => setMoreOpen(true)}
            >
              {t("list.allUnits")}
            </button>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

export function QtyPill({
  quantity,
  unit,
  categoryId,
  onChange,
}: {
  quantity: number;
  unit: Unit;
  categoryId?: string | null;
  onChange: (next: { quantity: number; unit: Unit }) => void;
}) {
  const t = useT();
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
  const safeUnit = asUnit(unit) ?? "pcs";

  return (
    <div className="relative inline-flex h-11 min-w-0 max-w-full shrink items-center rounded-full border border-line bg-paper">
      <button
        type="button"
        className="grid size-11 shrink-0 place-items-center text-lg font-bold"
        aria-label={t("list.qty")}
        onClick={() => onChange({ quantity: bumpQty(safeQty, safeUnit, -1), unit: safeUnit })}
      >
        −
      </button>
      <span className="min-w-5 shrink-0 px-0.5 text-center text-sm font-bold tabular-nums">{shownQty(safeQty)}</span>
      <UnitPick
        unit={safeUnit}
        categoryId={categoryId}
        onChange={(next) => {
          const converted = retargetMeasure({ quantity: safeQty, unit: safeUnit }, next);
          onChange({ quantity: converted.quantity, unit: converted.unit });
        }}
      />
      <button
        type="button"
        className="grid size-11 shrink-0 place-items-center text-lg font-bold"
        aria-label={t("list.qty")}
        onClick={() => onChange({ quantity: bumpQty(safeQty, safeUnit, 1), unit: safeUnit })}
      >
        +
      </button>
    </div>
  );
}
