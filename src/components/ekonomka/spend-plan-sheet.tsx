import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { formatMoney, fromMinor, parseAmountMinor, parseDayKey } from "@/lib/ekonomka/money";
import { addPlannedSpend } from "@/lib/ekonomka/mutate";
import { useT } from "@/lib/ekonomka/i18n";
import { useSheet } from "./sheet-context";
import { SheetFrame, btnPrimary, buzz, fieldClass } from "./ui";

export function SpendPlanSheet({ date }: { date: string }) {
  const { state, update } = useCart();
  const { close } = useSheet();
  const t = useT();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(parseDayKey(date) ? date : date);

  function save(event: FormEvent) {
    event.preventDefault();
    const name = title.trim();
    const minor = parseAmountMinor(amount, state.settings.currency);
    if (!name || minor == null || minor <= 0 || !parseDayKey(day)) {
      toast(t("cal.needSpend"));
      return;
    }
    update((current) =>
      addPlannedSpend(current, {
        title: name,
        amountMinor: minor,
        currency: current.settings.currency,
        dateKey: day,
      }),
    );
    buzz();
    toast(t("cal.spendSaved"));
    close();
  }

  const preview = parseAmountMinor(amount, state.settings.currency);

  return (
    <SheetFrame title={t("cal.planSpend")} onClose={close}>
      <form className="grid gap-3" onSubmit={save}>
        <input className={fieldClass} value={title} placeholder={t("cal.spendTitle")} onChange={(event) => setTitle(event.target.value)} />
        <input className={fieldClass} inputMode="decimal" value={amount} placeholder={t("bill.amount")} onChange={(event) => setAmount(event.target.value)} />
        <label className="grid gap-1 text-sm font-bold">
          {t("bill.pickDate")}
          <input className={fieldClass} type="date" value={day} onChange={(event) => setDay(event.target.value)} />
        </label>
        {preview != null ? (
          <p className="text-sm font-bold text-muted">{formatMoney(fromMinor(preview, state.settings.currency), state.settings.currency)}</p>
        ) : null}
        <button type="submit" className={btnPrimary}>{t("common.save")}</button>
      </form>
    </SheetFrame>
  );
}
