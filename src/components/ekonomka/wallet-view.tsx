import { useMemo, useSyncExternalStore } from "react";
import { cardSpend } from "@/lib/ekonomka/analytics";
import { FREE_BANK_LIMIT, FREE_LOYALTY_LIMIT } from "@/lib/ekonomka/catalog";
import { useCart } from "@/lib/ekonomka/context";
import { removeBank, removeLoyalty } from "@/lib/ekonomka/mutate";
import { formatMoney } from "@/lib/ekonomka/money";
import { useT } from "@/lib/ekonomka/i18n";
import { isProActive } from "@/lib/ekonomka/upgrade";
import { getWalletTab, setWalletTab, subscribeWalletTab, type WalletTab } from "@/lib/ekonomka/nav";
import { useSheet } from "./sheet-context";
import { CouponsPanel } from "./coupons";
import { PageHeader, btnPrimary, chipOff, chipOn, toneClass } from "./ui";

export function WalletView() {
  const tab = useSyncExternalStore(subscribeWalletTab, getWalletTab, getWalletTab);
  const t = useT();
  return (
    <main className="mx-auto grid w-full gap-3 overflow-x-hidden px-4 pt-4 pb-32 sm:px-6 md:px-8">
      <PageHeader className="md:col-span-2" kicker={t("wallet.kicker")} title={t("wallet.title")} action={<span className="text-sm font-bold text-muted">{t("wallet.household")}</span>} />
      <div className="grid grid-cols-3 gap-1 rounded-full bg-card p-1">
        {(
          [
            ["cards", "wallet.cards"],
            ["banks", "wallet.banks"],
            ["coupons", "wallet.coupons"],
          ] as [WalletTab, string][]
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} className={`${tab === id ? chipOn : chipOff} w-full px-1 whitespace-normal`} onClick={() => setWalletTab(id)}>
            {t(label)}
          </button>
        ))}
      </div>
      {tab === "cards" ? <Cards /> : null}
      {tab === "banks" ? <Banks /> : null}
      {tab === "coupons" ? <CouponsPanel /> : null}
    </main>
  );
}

function Cards() {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const limit = isProActive(state.settings) ? t("common.all") : `${state.loyaltyCards.length}/${FREE_LOYALTY_LIMIT}`;
  return (
    <section className="grid gap-3">
      <p className="text-sm text-muted">{t("wallet.loyaltyHint", { count: limit })}</p>
      <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
        {state.loyaltyCards.map((card) => {
          const store = card.storeId ? state.stores.find((item) => item.id === card.storeId) : undefined;
          const name = store?.name ?? card.customStoreName ?? t("wallet.cards");
          return (
            <article key={card.id} className={`rounded-card p-4 ${toneClass(card.tone)}`}>
              <p className="text-sm font-bold opacity-80">{name}</p>
              <p className="mt-6 font-display text-2xl tracking-wide">{card.number}</p>
              <div className="mt-4 flex gap-2">
                <button type="button" className="h-11 flex-1 rounded-full border border-line bg-scan font-bold text-ink active:brightness-95" onClick={() => open({ id: "card", cardId: card.id })}>
                  {t("wallet.show")}
                </button>
                <button type="button" className="h-11 rounded-full border border-line bg-paper px-3 text-sm font-bold text-ink active:bg-primary-soft" onClick={() => update((current) => removeLoyalty(current, card.id))}>
                  {t("common.remove")}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {state.loyaltyCards.length === 0 ? <p className="text-sm text-muted">{t("wallet.noneCards")}</p> : null}
      <button type="button" className={btnPrimary} onClick={() => open({ id: "loyalty" })}>
        {t("wallet.addLoyalty")}
      </button>
    </section>
  );
}

function Banks() {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const now = useMemo(() => Date.now(), [state]);
  const limit = isProActive(state.settings) ? t("common.all") : `${state.bankCards.length}/${FREE_BANK_LIMIT}`;
  return (
    <section className="grid gap-3">
      <p className="text-sm text-muted">{t("wallet.bankHint", { count: limit })}</p>
      {state.bankCards.map((card) => (
        <article key={card.id} className={`rounded-card p-4 ${toneClass(card.tone)}`}>
          <p className="text-sm font-bold opacity-80">{card.bankName} · {card.network}</p>
          <p className="mt-4 font-display text-3xl">{card.alias}</p>
          <p className="mt-2 tracking-widest">···· {card.lastFour}</p>
          <p className="mt-3 text-sm font-bold">{t("wallet.spentPeriod", { amount: formatMoney(cardSpend(state, card.id, now), state.settings.currency) })}</p>
          <button type="button" className="mt-3 min-h-11 rounded-full border border-line bg-paper px-3 text-sm font-bold text-ink active:bg-primary-soft" onClick={() => update((current) => removeBank(current, card.id))}>
            {t("common.remove")}
          </button>
        </article>
      ))}
      {state.bankCards.length === 0 ? <p className="text-sm text-muted">{t("wallet.noneBanks")}</p> : null}
      <button type="button" className={btnPrimary} onClick={() => open({ id: "bank" })}>
        {t("wallet.addBank")}
      </button>
    </section>
  );
}

