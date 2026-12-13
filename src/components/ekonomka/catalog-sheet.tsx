import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { QUICK_GROUPS, QUICK_ITEMS, type QuickGroup, type QuickItem } from "@/lib/ekonomka/quick-catalog";
import { useT } from "@/lib/ekonomka/i18n";
import type { Unit } from "@/lib/ekonomka/types";
import { TalkButton, UnitSwitch, chipOff, chipOn } from "./ui";

export function CatalogSheet({
  open,
  recent,
  quantities,
  itemCount,
  onClose,
  onAdd,
  onCustom,
  onBasket,
}: {
  open: boolean;
  recent: string[];
  quantities: Record<string, number>;
  itemCount: number;
  onClose: () => void;
  onAdd: (item: QuickItem, unit?: Unit) => void;
  onCustom: (name: string) => void;
  onBasket: () => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<QuickGroup | "recent">("recent");
  const [picked, setPicked] = useState<Record<string, Unit>>({});
  const q = query.trim().toLowerCase();
  const items = useMemo(() => {
    if (q) return QUICK_ITEMS.filter((item) => t(`quick.item.${item.id}`).toLowerCase().includes(q));
    if (group === "recent") return recent.flatMap((id) => QUICK_ITEMS.filter((item) => item.id === id));
    return QUICK_ITEMS.filter((item) => item.group === group);
  }, [q, group, recent, t]);
  const exact = Boolean(q) && items.some((item) => t(`quick.item.${item.id}`).toLowerCase() === q);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center" onClick={onClose} role="presentation">
      <div
        role="dialog"
        aria-label={t("list.addItem")}
        className="flex max-h-[min(85dvh,760px)] w-full max-w-3xl flex-col rounded-t-3xl bg-paper px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("quick.search")}
            className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-card px-3"
          />
          <TalkButton onText={(text) => onCustom(text)} />
          <button type="button" className="grid size-12 shrink-0 place-items-center rounded-full border border-line bg-card text-ink active:bg-primary-soft" onClick={onClose} aria-label={t("common.close")}>
            <X className="size-5" />
          </button>
        </div>
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
          <Chip active={!q && group === "recent"} onClick={() => { setGroup("recent"); setQuery(""); }}>
            {t("quick.recent")}
          </Chip>
          {QUICK_GROUPS.map((id) => (
            <Chip key={id} active={!q && group === id} onClick={() => { setGroup(id); setQuery(""); }}>
              {t(`quick.cat.${id}`)}
            </Chip>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {q && !exact ? (
            <button type="button" className="mb-2 flex min-h-12 w-full items-center rounded-2xl border border-primary bg-primary px-3 text-left font-bold text-paper active:brightness-95" onClick={() => onCustom(query.trim())}>
              {t("quick.custom", { name: query.trim() })}
            </button>
          ) : null}
          {!q && group === "recent" && items.length === 0 ? <p className="px-1 py-6 text-sm text-muted">{t("quick.emptyRecent")}</p> : null}
          <ul className="grid gap-1 pb-2">
            {items.map((item) => {
              const count = quantities[item.id] ?? quantities[item.productId ?? ""] ?? 0;
              const unit = picked[item.id] ?? item.unit;
              return (
                <li key={item.id} className="grid gap-1">
                  <button type="button" className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-line bg-card px-3 text-left font-bold text-ink active:bg-primary-soft" onClick={() => onAdd(item, unit)}>
                    <span className="min-w-0 flex-1 truncate font-bold">{t(`quick.item.${item.id}`)}</span>
                    <span className="text-sm text-muted">{t(`unit.${unit}`)}</span>
                    {count > 0 ? (
                      <span className="grid min-w-7 place-items-center rounded-full bg-primary px-1.5 text-sm font-bold text-paper tabular-nums">{trimQty(count)}</span>
                    ) : (
                      <span className="w-7 text-center text-lg font-bold text-primary">+</span>
                    )}
                  </button>
                  <UnitSwitch value={unit} onChange={(next) => setPicked((current) => ({ ...current, [item.id]: next }))} />
                </li>
              );
            })}
          </ul>
        </div>
        <button type="button" className="mt-2 flex h-12 w-full shrink-0 items-center justify-between gap-3 rounded-full bg-ink px-4 text-base font-bold text-paper" onClick={onBasket}>
          <span className="min-w-0 truncate text-left">{t("list.now")}</span>
          <span className="grid min-w-7 shrink-0 place-items-center rounded-full bg-paper px-2 text-sm text-ink tabular-nums">{itemCount}</span>
        </button>
      </div>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`${active ? chipOn : chipOff} shrink-0`}>
      {children}
    </button>
  );
}

function trimQty(value: number) {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}
