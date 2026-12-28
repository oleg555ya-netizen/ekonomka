import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { applyPromoCode, createCheckout, openBillingPortal, refreshSubscription } from "@/lib/ekonomka/billing";
import { useCart } from "@/lib/ekonomka/context";
import { applyBilling } from "@/lib/ekonomka/mutate";
import { formatMoney } from "@/lib/ekonomka/money";
import { planAmount, grantTemporaryPro, resolveAccess } from "@/lib/ekonomka/upgrade";
import { useT } from "@/lib/ekonomka/i18n";
import { PrivacyModal } from "./privacy-policy";
import { btnPrimary, btnSecondary, fieldClass } from "./ui";

type Discount = { code: string; promotionCodeId: string; percent: number };
type Interval = "month" | "year";

function authFailed(error: unknown) {
  return error instanceof Error && error.message === "Unauthorized";
}

function applyRemote(
  update: (recipe: (state: import("@/lib/ekonomka/types").AppState) => import("@/lib/ekonomka/types").AppState) => void,
  result: { tier: "FREE" | "PRO"; interval: Interval | null; status: "none" | "active" | "trialing" | "canceled" | "past_due"; periodEnd: string | null },
) {
  update((current) =>
    applyBilling(current, {
      tier: result.tier,
      interval: result.interval,
      periodEnd: result.periodEnd,
      status: result.status,
    }),
  );
}

export function SubscriptionPanel() {
  const { state, update } = useCart();
  const t = useT();
  const [interval, setInterval] = useState<Interval>("year");
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [discount, setDiscount] = useState<Discount | null>(null);
  const [legal, setLegal] = useState<"policy" | "terms" | null>(null);
  const access = resolveAccess(state.settings);
  const pro = access.tier === "PRO";
  const price = formatMoney(planAmount(state.settings.currency, interval), state.settings.currency);
  const benefits = ["pro.ocr", "pro.household", "pro.history", "pro.forecast", "pro.meters", "pro.fuel", "pro.pao", "pro.sinking", "pro.tax"] as const;

  function enableTemporaryPro() {
    update((current) => grantTemporaryPro(current));
    toast(t("test.tempOn"));
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const billing = new URLSearchParams(window.location.search).get("billing");
    if (billing !== "success" && billing !== "cancel") return;
    if (billing === "cancel") toast(t("pro.canceled"));
    void refresh().then(() => {
      if (billing === "success") toast(t("pro.restored"));
    });
  }, []);

  async function refresh() {
    setBusy(true);
    try {
      const result = await refreshSubscription();
      if (result.ok) applyRemote(update, result);
      else toast(t("pro.unavailable"));
    } catch (error) {
      toast(t(authFailed(error) ? "pro.needSignIn" : "pro.unavailable"));
    } finally {
      setBusy(false);
    }
  }

  async function checkout() {
    setBusy(true);
    try {
      const result = await createCheckout({
        data: {
          interval,
          currency: state.settings.currency,
          promotionCodeId: discount?.promotionCodeId,
          promoCode: discount?.code,
        },
      });
      if (!result.ok) {
        toast(t(result.error === "used" || result.error === "limit" ? `promo.${result.error}` : "pro.unavailable"));
        return;
      }
      if (result.mode === "sandbox" || !result.url) {
        toast(t("pro.sandbox"));
        return;
      }
      window.location.assign(result.url);
    } catch (error) {
      toast(t(authFailed(error) ? "pro.needSignIn" : "pro.unavailable"));
    } finally {
      setBusy(false);
    }
  }

  async function portal() {
    setBusy(true);
    try {
      const result = await openBillingPortal();
      if (!result.ok) {
        toast(t("pro.unavailable"));
        return;
      }
      if (result.mode === "sandbox" || !result.url) {
        toast(t("pro.portalMissing"));
        return;
      }
      window.location.assign(result.url);
    } catch (error) {
      toast(t(authFailed(error) ? "pro.needSignIn" : "pro.unavailable"));
    } finally {
      setBusy(false);
    }
  }

  async function applyCode() {
    setChecking(true);
    setNote("");
    try {
      const result = await applyPromoCode({ data: { code } });
      if (!result.ok) {
        setNote(t(result.error === "unavailable" ? "pro.unavailable" : `promo.${result.error}`));
        return;
      }
      if (result.kind === "grant") {
        applyRemote(update, result);
        const date = result.periodEnd ? new Date(result.periodEnd).toLocaleDateString() : "";
        setNote(t("promo.granted", { days: result.days, date }));
        setDiscount(null);
        return;
      }
      setDiscount({ code: result.code, promotionCodeId: result.promotionCodeId, percent: result.percent });
      setNote(t("promo.discount", { percent: result.percent }));
    } catch (error) {
      setNote(t(authFailed(error) ? "pro.needSignIn" : "pro.unavailable"));
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="grid gap-3 rounded-card bg-card p-4 shadow-card">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-2xl">{t("pro.pro")}</h2>
        <p className="text-sm font-bold">{pro ? t("pro.pro") : t("pro.free")}</p>
      </div>
      <p className="text-sm">
        {access.source === "test-pro" || access.source === "test-free"
          ? t(`tier.source.${access.source}`)
          : pro && state.settings.subscriptionPeriodEnd
            ? t("pro.active", { date: new Date(state.settings.subscriptionPeriodEnd).toLocaleDateString() })
            : t("pro.freePlan")}
        {state.settings.subscriptionInterval ? ` · ${t(`interval.${state.settings.subscriptionInterval}`)}` : ""}
      </p>
      <p className="text-sm text-muted">{t("pro.radarFree")}</p>
      <button type="button" className={btnPrimary} onClick={enableTemporaryPro}>
        {t("test.temp")}
      </button>
      <div className="grid grid-cols-2 gap-2">
        {(["month", "year"] as const).map((item) => (
          <button key={item} type="button" className={interval === item ? btnPrimary : btnSecondary} onClick={() => setInterval(item)}>
            <span>
              {t(item === "month" ? "pro.month" : "pro.year")}
              <span className="mt-1 block text-sm">{formatMoney(planAmount(state.settings.currency, item), state.settings.currency)}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-sm font-bold">{price}</p>
      <p className="text-sm text-muted">{t("pro.priceNote")}</p>
      <p className="text-sm text-muted">{t("pro.trial")}</p>
      <ul className="grid gap-1 text-sm">
        {benefits.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void applyCode();
        }}
      >
        <label className="grid gap-1 text-sm font-semibold">
          {t("promo.have")}
          <input className={fieldClass} value={code} autoCapitalize="characters" onChange={(event) => setCode(event.target.value)} />
        </label>
        <button type="submit" className={btnSecondary} disabled={checking}>
          {checking ? t("promo.checking") : t("promo.apply")}
        </button>
        {note ? <p className="text-sm font-semibold">{note}</p> : null}
      </form>
      {access.source === "test-pro" ? (
        <p className="rounded-2xl bg-primary-soft px-3 py-2 text-sm font-bold text-ink">{t("test.on")}</p>
      ) : (
        <button type="button" className={btnPrimary} disabled={busy} onClick={() => void checkout()}>
          {t("pro.checkout")}
        </button>
      )}
      <button type="button" className={btnSecondary} disabled={busy} onClick={() => void portal()}>
        {t("pro.manage")}
      </button>
      <button type="button" className={btnSecondary} disabled={busy} onClick={() => void refresh()}>
        {t("pro.restore")}
      </button>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="tap" onClick={() => setLegal("policy")}>
          {t("privacy.title")}
        </button>
        <button type="button" className="tap" onClick={() => setLegal("terms")}>
          {t("privacy.termsTitle")}
        </button>
        <Link to="/login" className="tap">
          {t("pro.signIn")}
        </Link>
      </div>
      <PrivacyModal open={legal != null} mode={legal ?? "policy"} onClose={() => setLegal(null)} />
    </section>
  );
}
