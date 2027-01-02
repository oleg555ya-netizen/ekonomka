import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { budgetSnapshot, categoryNet, categoryReceiptRows, inflationIndex, periodSpendBy, savingsByStore, topSavedProducts, visibleLedger } from "@/lib/ekonomka/analytics";
import { useCart } from "@/lib/ekonomka/context";
import { dayKey, formatMoney, startOfDay } from "@/lib/ekonomka/money";
import { removeLedgerEntry, setHouseholdView, toggleLedgerHidden } from "@/lib/ekonomka/mutate";
import { useT } from "@/lib/ekonomka/i18n";
import { catalogCategory, categoryIconName, categoryName, usedCategoryIds } from "@/lib/ekonomka/categories";
import { HIDEABLE_SPEND } from "@/lib/ekonomka/types";
import { fromCents, toCents } from "@/lib/ekonomka/ids";
import { formatMinor, periodMandatoryMinor } from "@/lib/ekonomka/recurring";
import { canUse, isProActive } from "@/lib/ekonomka/upgrade";
import { PeriodPanel } from "./calendar";
import { useSheet } from "./sheet-context";
import { CategoryMark } from "./category-mark";
import { PageHeader, chipOff, chipOn } from "./ui";
import { IncomeInsights, IncomeReconcileLine } from "./income-insights";

const COLORS = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)", "var(--color-chart-4)", "var(--color-chart-5)"];

const ANALYTICS_TABS = ["category", "store", "savings", "card", "income"] as const;
type AnalyticsTab = (typeof ANALYTICS_TABS)[number];

const TAB_LABEL: Record<AnalyticsTab, string> = {
  category: "ins.byCategory",
  store: "ins.byShop",
  savings: "ins.savedByShop",
  card: "ins.byCard",
  income: "inc.title",
};

function listName(products: { id: string; name: string }[], id: string, t: (key: string) => string) {
  const product = products.find((item) => item.id === id);
  if (!product) return id;
  const key = `item.${product.id}`;
  const label = t(key);
  return label === key ? product.name : label;
}

const TAB_CHIP = "inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-primary px-2.5 text-center text-sm leading-snug font-bold whitespace-nowrap";

function DonutBlock({
  rows,
  currency,
}: {
  rows: { id: string; name: string; value: number }[];
  currency: Parameters<typeof formatMoney>[1];
}) {
  const slices = rows
    .map((row) => ({ ...row, cents: Math.max(0, toCents(row.value, currency)) }))
    .filter((row) => row.cents > 0);
  const totalCents = slices.reduce((sum, row) => sum + row.cents, 0);
  if (!slices.length) return null;
  return (
    <div className="grid gap-3">
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={slices} dataKey="cents" nameKey="name" innerRadius={48} outerRadius={76}>
              {slices.map((entry, index) => (
                <Cell key={entry.id} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(value) => formatMoney(fromCents(Number(value), currency), currency)} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="grid gap-2">
        {slices.map((row, index) => {
          const share = totalCents > 0 ? Math.round((row.cents * 100) / totalCents) : 0;
          return (
            <li key={row.id} className="grid gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm font-semibold">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: COLORS[index % COLORS.length] }} aria-hidden />
                  <span className="min-w-0 truncate">{row.name}</span>
                </span>
                <span className="shrink-0 font-sans tabular-nums">{formatMoney(fromCents(row.cents, currency), currency)}</span>
              </div>
              <p className="pl-4 text-sm font-sans text-muted tabular-nums">{share}%</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function InsightsView() {
  const { state, update } = useCart();
  const { open } = useSheet();
  const t = useT();
  const now = useMemo(() => Date.now(), [state, state.settings.budgetSpan, state.settings.budgetAnchor, state.settings.budgetRangeEnd, state.settings.budgetStartDay]);
  const snap = budgetSnapshot(state, now);
  const categories = periodSpendBy(state, now, "category").map((row) => {
    const name = categoryName(state, catalogCategory(row.id), t);
    return { id: row.id, name, value: row.value, count: row.count };
  });
  const stores = periodSpendBy(state, now, "store");
  const cards = periodSpendBy(state, now, "card");
  const savedStores = savingsByStore(state, now);
  const savedProducts = topSavedProducts(state, now);
  const inflation = isProActive(state.settings) ? inflationIndex(state, now) : null;
  const household = state.settings.householdView;
  const [asMember, setAsMember] = useState(false);
  const [openSpend, setOpenSpend] = useState<string | null>(null);
  const [showAllCats, setShowAllCats] = useState(false);
  const [tab, setTab] = useState<AnalyticsTab>("category");
  const [includeSubs, setIncludeSubs] = useState(false);
  const [planDay, setPlanDay] = useState(() => dayKey(startOfDay(new Date())));
  const mandatory = periodMandatoryMinor(state, snap.start, snap.end, state.settings.currency, includeSubs);
  const conceal = household && asMember;
  const visibleSpend = usedCategoryIds(state).filter((id) => state.settings.spendVisible[id] !== false);
  const visibleSpendCents = visibleSpend.reduce((sum, id) => sum + toCents(categoryNet(state, id, now, conceal), state.settings.currency), 0);
  const activeSpend = visibleSpend.filter((id) => toCents(categoryNet(state, id, now, conceal), state.settings.currency) !== 0);
  const listedSpend = !showAllCats && activeSpend.length ? activeSpend : visibleSpend;
  const canFold = activeSpend.length > 0 && activeSpend.length < visibleSpend.length;
  const shownSpent = conceal ? fromCents(visibleSpendCents, state.settings.currency) : snap.spent;
  const categoryTotal = categories.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  const savingsTotal = savedStores.reduce((sum, row) => sum + row.value, 0);

  return (
    <main className="mx-auto grid w-full gap-4 overflow-x-hidden px-4 pt-4 pb-32 sm:px-6 md:grid-cols-2 md:px-8 lg:grid-cols-3">
      <PageHeader
        className="md:col-span-2 lg:col-span-3"
        kicker={t("ins.kicker")}
        title={t("ins.title")}
        action={
          <Link to="/settings" className="tap">
            {t("common.settings")}
          </Link>
        }
      />
      <section className="grid grid-cols-2 gap-2">
        <article className="rounded-card bg-card p-3 shadow-card">
          <p className="text-sm font-bold text-muted">{t("ins.spent")}</p>
          <p className="font-display text-2xl">{formatMoney(shownSpent, state.settings.currency)}</p>
        </article>
        <article className="rounded-card bg-primary-soft p-3">
          <p className="text-sm font-bold text-primary">{t("ins.saved")}</p>
          <p className="font-display text-2xl">{formatMoney(snap.saved + state.settings.closedNetSavingsAmount, state.settings.currency)}</p>
        </article>
      </section>
      {mandatory.total > 0 ? (
        <section className="rounded-card bg-card p-3 shadow-card md:col-span-2 lg:col-span-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-bold text-muted">{t("bill.budgetLine")}</p>
            <p className="font-sans font-bold tabular-nums">{t("bill.factShort")} {formatMoney(formatMinor(mandatory.paid, state.settings.currency), state.settings.currency)} · {t("bill.planShort")} {formatMoney(formatMinor(mandatory.due, state.settings.currency), state.settings.currency)}</p>
          </div>
          <p className="mt-1 text-sm text-muted">{t("bill.budgetHint")}</p>
          <button type="button" className={`${includeSubs ? chipOn : chipOff} mt-2`} onClick={() => setIncludeSubs((value) => !value)}>
            {includeSubs ? t("bill.hideSubs") : t("bill.showSubs")}
          </button>
        </section>
      ) : null}
      <section className="rounded-card bg-card p-3 shadow-card md:col-span-2 lg:col-span-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("ins.calendar")}</h2>
          <div className="flex min-w-0 flex-wrap justify-end gap-2">
            <button type="button" className="tap max-w-full whitespace-normal" onClick={() => open({ id: "day", date: planDay })}>
              {t("cal.plan")}
            </button>
            <button type="button" className="tap" onClick={() => open({ id: "calendar" })}>
              {t("ins.editStart")}
            </button>
          </div>
        </div>
        <PeriodPanel daySheet onSelected={setPlanDay} />
      </section>
      <section className="min-w-0 rounded-card bg-card p-3 shadow-card md:col-span-2 lg:col-span-3">
        <div role="tablist" aria-label={t("ins.title")} className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto overscroll-x-contain pb-1">
          {ANALYTICS_TABS.map((id) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`analytics-tab-${id}`}
                aria-selected={active}
                aria-controls={`analytics-panel-${id}`}
                className={`${TAB_CHIP} ${active ? "bg-primary text-paper" : "bg-primary-soft text-ink"}`}
                onClick={() => setTab(id)}
              >
                {t(TAB_LABEL[id])}
              </button>
            );
          })}
        </div>
        <div role="tabpanel" id={`analytics-panel-${tab}`} aria-labelledby={`analytics-tab-${tab}`} className="mt-3">
          {tab === "category" ? (
            categories.length === 0 ? (
              <p className="text-sm text-muted">{t("ins.noSpend")}</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-[16rem_1fr] md:items-center">
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={categories.filter((row) => row.value > 0)} dataKey="value" nameKey="name" innerRadius={48} outerRadius={76}>
                        {categories.filter((row) => row.value > 0).map((entry, index) => (
                          <Cell key={entry.id} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => formatMoney(Number(value), state.settings.currency)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="grid gap-3">
                  {categories.map((row, index) => {
                    const share = categoryTotal > 0 ? Math.max(0, row.value) / categoryTotal : 0;
                    return (
                      <li key={row.id}>
                        <div className="flex items-baseline justify-between gap-3 text-sm font-semibold">
                          <span className="min-w-0 truncate">{row.name}</span>
                          <span className="font-sans tabular-nums">{formatMoney(row.value, state.settings.currency)}</span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full" style={{ width: `${Math.round(share * 100)}%`, background: COLORS[index % COLORS.length] }} />
                        </div>
                        <p className="mt-1 text-sm font-sans text-muted tabular-nums">{Math.round(share * 100)}%</p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
          ) : null}
          {tab === "store" ? (
            <ul className="grid gap-2">
              {stores.length === 0 ? <li className="text-sm text-muted">{t("ins.noReceipts")}</li> : null}
              {stores.map((row) => (
                <li key={row.id} className="flex items-baseline justify-between gap-3 text-sm font-semibold">
                  <span className="min-w-0">
                    <span className="block truncate">{state.stores.find((store) => store.id === row.id)?.name ?? t("ins.shop")}</span>
                    <span className="text-sm font-sans font-medium text-muted tabular-nums">{t("ins.itemCount", { count: row.count })}</span>
                  </span>
                  <span className="font-sans tabular-nums">{formatMoney(row.value, state.settings.currency)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {tab === "savings" ? (
            <div className="grid gap-3">
              {savedStores.length === 0 ? (
                <p className="text-sm text-muted">{t("ins.noSavings")}</p>
              ) : (
                <>
                  <p className="flex items-baseline justify-between text-sm font-bold">
                    <span>{t("ins.totalSaved")}</span>
                    <span className="font-sans tabular-nums">{formatMoney(fromCents(toCents(savingsTotal, state.settings.currency), state.settings.currency), state.settings.currency)}</span>
                  </p>
                  <DonutBlock
                    currency={state.settings.currency}
                    rows={savedStores.map((row) => ({
                      id: row.id,
                      name: state.stores.find((store) => store.id === row.id)?.name ?? t("ins.shop"),
                      value: row.value,
                    }))}
                  />
                </>
              )}
              {savedProducts.length ? (
                <ul className="grid gap-2">
                  {savedProducts.map((row) => (
                    <li key={row.id} className="flex items-baseline justify-between gap-3 text-sm text-muted">
                      <span className="min-w-0 truncate">{listName(state.products, row.id, t)}</span>
                      <span className="font-sans tabular-nums">{formatMoney(row.value, state.settings.currency)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          {tab === "income" ? <IncomeInsights /> : null}
          {tab === "card" ? (
            cards.length === 0 ? (
              <p className="text-sm text-muted">{t("ins.noSpend")}</p>
            ) : (
              <DonutBlock
                currency={state.settings.currency}
                rows={cards.map((row) => ({
                  id: row.id,
                  name: row.id === "none" ? t("ins.noCard") : state.bankCards.find((card) => card.id === row.id)?.alias ?? t("wallet.cards"),
                  value: row.value,
                }))}
              />
            )
          ) : null}
        </div>
      </section>
      <section className="rounded-card bg-card p-3 shadow-card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">{t("money.title")}</h2>
          <button type="button" className="tap" onClick={() => open({ id: "money" })}>
            {t("money.income")}
          </button>
        </div>
        <p className="text-sm text-muted">{t("money.optional")}</p>
        <p className="mt-2 text-sm font-bold">
          {t("home.closed")} · {formatMoney(state.settings.closedNetSavingsAmount, state.settings.currency)}
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            className={`${household ? chipOn : chipOff} w-full whitespace-normal`}
            onClick={() => {
              const next = !state.settings.householdView;
              if (next && !canUse(state, "household")) {
                open({ id: "pro" });
                return;
              }
              if (!next) setAsMember(false);
              update((current) => setHouseholdView(current, next));
            }}
          >
            {household ? t("set.asAuthor") : t("set.asHousehold")}
          </button>
          {household ? (
            <button type="button" className={`${asMember ? chipOn : chipOff} w-full whitespace-normal`} onClick={() => setAsMember((value) => !value)}>
              {asMember ? t("set.asAuthor") : t("set.asHousehold")}
            </button>
          ) : null}
        </div>
        {openSpend && visibleSpend.includes(openSpend) ? (
          <div className="mt-3 grid gap-2">
            <button type="button" className="tap w-fit" onClick={() => setOpenSpend(null)}>{t("ins.backOverview")}</button>
            <h3 className="flex items-center gap-2 font-display text-2xl"><CategoryMark name={categoryIconName(openSpend, state.settings.customCategories)} className="size-6" />{categoryName(state, openSpend, t)}</h3>
            <p className="font-bold">{t("ins.categoryFact")} · {formatMoney(categoryNet(state, openSpend, now, conceal), state.settings.currency)}</p>
            <p className="font-bold">{t("ins.nowFact")} · {formatMoney(categoryNet(state, openSpend, now, conceal), state.settings.currency)}</p>
            <ul className="grid gap-1">
              {categoryReceiptRows(state, openSpend, now).map(({ receipt, item, cents }) => {
                const product = state.products.find((entry) => entry.id === item.productId);
                const name = product ? listName(state.products, product.id, t) : item.productId;
                const shop = state.stores.find((store) => store.id === receipt.storeId)?.name;
                return (
                  <li key={item.id} className="min-w-0 text-sm font-bold">
                    <span className="break-words">{name}</span>
                    {shop ? <span className="mt-0.5 block break-words font-semibold text-muted">{shop}</span> : null}
                    <span className="tabular-nums">{formatMoney(fromCents(cents, receipt.currency), receipt.currency)}</span>
                    {item.party ? <span className="mt-0.5 block text-muted">{t(`list.party.${item.party}`)}</span> : null}
                  </li>
                );
              })}
              {visibleLedger(state, openSpend, conceal).map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="flex-1">
                    {entry.note || (entry.entryType === "REFUND" ? t("money.refund") : t("money.expense"))} · {formatMoney(entry.netAmount, state.settings.currency)}
                    {entry.hiddenFromHousehold ? ` · ${t("money.hidden")}` : ""}
                  </span>
                  {household && !asMember && (HIDEABLE_SPEND as readonly string[]).includes(openSpend) ? (
                    <button type="button" className="tap" onClick={() => update((current) => toggleLedgerHidden(current, entry.id))}>
                      {entry.hiddenFromHousehold ? t("money.unhide") : t("money.hide")}
                    </button>
                  ) : null}
                  <button type="button" className="tap" onClick={() => update((current) => removeLedgerEntry(current, entry.id))}>
                    {t("money.undo")}
                  </button>
                </li>
              ))}
            </ul>
            {visibleLedger(state, openSpend, conceal).length || categoryReceiptRows(state, openSpend, now).length ? null : <p className="text-sm text-muted">{t("ins.noEntries")}</p>}
          </div>
        ) : (
        <>
        <ul className="mt-3 grid gap-3">
          {listedSpend.map((id) => (
            <li key={id}>
              <button type="button" className="flex min-h-12 w-full items-center justify-between gap-2 rounded-full border border-primary bg-primary-soft px-4 text-left font-bold text-ink" onClick={() => setOpenSpend(id)}>
                <span className="flex min-w-0 items-center gap-2"><CategoryMark name={categoryIconName(id, state.settings.customCategories)} /><span className="min-w-0 break-words">{categoryName(state, id, t)}</span></span>
                <span className="shrink-0 tabular-nums">{formatMoney(categoryNet(state, id, now, conceal), state.settings.currency)}</span>
              </button>
            </li>
          ))}
        </ul>
        {canFold ? (
          <button type="button" className="tap mt-2" onClick={() => setShowAllCats((value) => !value)}>
            {showAllCats ? t("ins.hideZeroCats") : t("ins.showAllCats")}
          </button>
        ) : null}
        </>
        )}
        <p className="mt-2 font-bold">{t("ins.periodFact")} · {formatMoney(fromCents(visibleSpendCents, state.settings.currency), state.settings.currency)}</p>
        <p className="mt-2 text-sm text-muted">{t("money.hideNote")}</p>
      </section>
      <IncomeReconcileLine />
      <section className="rounded-card bg-accent-soft p-4">
        <h2 className="font-display text-2xl">{t("ins.inflation")}</h2>
        {isProActive(state.settings) ? (
          <p className="mt-1 font-bold">
            {inflation
              ? t("ins.vsPrev", { pct: `${inflation.pct >= 0 ? "+" : ""}${(inflation.pct * 100).toFixed(1)}%`, count: inflation.sample })
              : t("ins.notEnough")}
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm">{t("ins.locked")}</p>
            <button type="button" className="mt-3 h-11 rounded-full bg-ink px-4 font-bold text-paper" onClick={() => open({ id: "pro" })}>
              {t("ins.previewPro")}
            </button>
          </>
        )}
      </section>
    </main>
  );
}
