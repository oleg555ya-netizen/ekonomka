import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { authEnabled } from "@/lib/auth/flag";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { activeDeals } from "@/lib/ekonomka/analytics";
import { LANGUAGES } from "@/lib/ekonomka/catalog";
import { useCart } from "@/lib/ekonomka/context";
import { requestDeviceLocation, resolveLocality } from "@/lib/ekonomka/geo";
import { ensureHouseholdPlan, joinHouseholdPlan } from "@/lib/ekonomka/household-plan";
import { acceptPrivacy, rememberPlace, setConsents, setHouseholdName, setLanguage, setNotify, togglePreferred, toggleSpendVisible } from "@/lib/ekonomka/mutate";
import { categoryIconName, categoryName } from "@/lib/ekonomka/categories";
import { CORE_SPEND, MORE_SPEND } from "@/lib/ekonomka/types";
import { applyImportedConsents, importedConsentRecord, keepLocalConsents, mergeImportedIncomes, parseImportedBackup } from "@/lib/ekonomka/backup";
import { consentChoiceOf } from "@/lib/ekonomka/consents";
import { buildSeed } from "@/lib/ekonomka/seed";
import { proTestSwitcherEnabled, resolveAccess, setTestTier } from "@/lib/ekonomka/upgrade";
import { getLanguage, useT } from "@/lib/ekonomka/i18n";
import { LanguagePicker } from "./language-select";
import { ConsentModal, PrivacyModal } from "./privacy-policy";
import { SubscriptionPanel } from "./subscription-panel";
import { useSheet } from "./sheet-context";
import { CategoryMark } from "./category-mark";
import { BackButton, PageHeader, StoreMark, btnPrimary, btnSecondary, chipOff, chipOn } from "./ui";

function download(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function SettingsView() {
  const { state, update, replace, wipe, mode, sync } = useCart();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [moreCats, setMoreCats] = useState(false);
  const languageRoot = useRef<HTMLDivElement>(null);
  const importRoot = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!languageOpen) return;
    function onPointer(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && languageRoot.current?.contains(target)) return;
      setLanguageOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setLanguageOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [languageOpen]);
  const { open } = useSheet();
  const { user } = useCurrentUserState();
  const [confirm, setConfirm] = useState<"none" | "reset" | "wipe">("none");
  const t = useT();
  const householdLabel = !state.settings.householdName || state.settings.householdName === "My household" ? t("set.householdDefault") : state.settings.householdName;
  const [name, setName] = useState(householdLabel);
  const [houseCode, setHouseCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [policyOpen, setPolicyOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  useEffect(() => {
    setName(householdLabel);
  }, [householdLabel]);

  function exportJson() {
    const payload = { ...state, deals: activeDeals(state, Date.now()) };
    download("ekonomka.json", JSON.stringify(payload, null, 2), "application/json");
  }

  async function importJson(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const next = parseImportedBackup(text);
      if (!next) {
        toast(t("set.importBad"));
        return;
      }
      const incoming = importedConsentRecord(text);
      const local = state.settings.consents;
      const differs = Boolean(
        incoming
        && (incoming.location !== local.location || incoming.storageAndCookies !== local.storageAndCookies || incoming.dataProcessing !== local.dataProcessing),
      );
      const applyFile = differs && window.confirm(t("consent.importAsk"));
      replace(mergeImportedIncomes(applyFile && incoming ? applyImportedConsents(next, incoming) : keepLocalConsents(next, state), state));
      toast(t("set.importOk"));
    } catch {
      toast(t("set.importBad"));
    } finally {
      if (importRoot.current) importRoot.current.value = "";
    }
  }

  function exportCsv() {
    const lines = ["date,store,product,qty,paid,regular,saved,currency"];
    for (const receipt of state.receipts) {
      const store = state.stores.find((item) => item.id === receipt.storeId)?.name ?? "";
      for (const item of receipt.items) {
        const product = state.products.find((entry) => entry.id === item.productId)?.name ?? "";
        lines.push([receipt.purchasedAt, store, product, item.quantity, item.paidUnit, item.regularUnit ?? "", item.saved, receipt.currency].join(","));
      }
    }
    download("ekonomka.csv", lines.join("\n"), "text/csv");
  }

  return (
    <main className="mx-auto grid w-full min-w-0 max-w-full gap-4 overflow-x-hidden px-4 pt-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-6 md:px-8 lg:grid-cols-2">
      <BackButton fallback="/" label={t("common.back")} className="lg:col-span-2" />
      <PageHeader className="lg:col-span-2" kicker="Ekonomka" title={t("set.title")} />
      <section className="min-w-0 rounded-card bg-card p-4 shadow-card">
        <p className="text-sm break-words text-muted">{t("set.householdHint")}</p>
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            update((current) => setHouseholdName(current, name));
            toast(t("set.savedName"));
          }}
        >
          <input className="h-12 w-full min-w-0 rounded-2xl border border-line bg-paper px-3" value={name} onChange={(event) => setName(event.target.value)} />
          <button type="submit" className="h-12 w-full rounded-full bg-primary px-4 font-bold text-paper sm:w-auto">
            {t("common.save")}
          </button>
        </form>
        <button
          type="button"
          className={`${btnSecondary} mt-2`}
          onClick={() => {
            if (!user || user.isDevFallback) {
              toast(t("set.inviteNeed"));
              return;
            }
            void ensureHouseholdPlan()
              .then((result) => {
                setHouseCode(result.code);
                window.dispatchEvent(new Event("ekonomka-plan"));
              })
              .catch(() => toast(t("set.joinFail")));
          }}
        >
          {t("set.invite")}
        </button>
        {houseCode ? <p className="mt-2 text-sm font-bold break-all">{t("set.codeLabel", { code: houseCode })}</p> : null}
        <form
          className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (!user || user.isDevFallback) {
              toast(t("set.inviteNeed"));
              return;
            }
            void joinHouseholdPlan({ data: { code: joinCode } })
              .then((result) => {
                if (!result.ok) {
                  toast(t("set.joinFail"));
                  return;
                }
                setHouseCode(result.code);
                window.dispatchEvent(new Event("ekonomka-plan"));
                toast(t("set.joined"));
              })
              .catch(() => toast(t("set.joinFail")));
          }}
        >
          <input
            className="h-12 w-full min-w-0 rounded-2xl border border-line bg-paper px-3"
            value={joinCode}
            placeholder={t("set.joinPlace")}
            autoCapitalize="characters"
            onChange={(event) => setJoinCode(event.target.value)}
          />
          <button type="submit" className="h-12 w-full rounded-full bg-primary px-4 font-bold text-paper sm:w-auto">
            {t("set.joinBtn")}
          </button>
        </form>
      </section>
      <section className="grid min-w-0 gap-2" ref={languageRoot}>
        <h2 className="font-display text-2xl">{t("set.language")}</h2>
        <p className="text-sm break-words text-muted">{t("set.languageHint")}</p>
        <LanguagePicker
          id="settings-languages"
          open={languageOpen}
          onToggle={() => setLanguageOpen((open) => !open)}
          onSelect={(id) => {
            update((current) => setLanguage(current, id));
            setLanguageOpen(false);
            toast(LANGUAGES.find((item) => item.id === id)?.native ?? id);
          }}
        />
      </section>
      <section className="grid min-w-0 gap-2">
        <h2 className="font-display text-2xl break-words">{t("set.regionTitle")}</h2>
        <p className="text-sm">
          {t(`region.${state.settings.region}`)} · {t(`country.${state.settings.country}`)} · {state.settings.placeName}
        </p>
        <button type="button" className={btnSecondary} onClick={() => update((current) => ({ ...current, settings: { ...current.settings, onboarded: false } }))}>
          {t("set.changeRegion")}
        </button>
        <button type="button" className={btnSecondary} onClick={() => open({ id: "store" })}>
          {t("set.addShop")}
        </button>
        <ul className="grid gap-2">
          {state.stores
            .filter((store) => !store.system || (store.region === state.settings.region && store.country === state.settings.country))
            .map((store) => (
              <li key={store.id} className="flex items-center gap-2">
                <StoreMark name={store.name} tone={store.tone} />
                <span className="flex-1 text-sm font-bold">{store.name}</span>
                <button type="button" className={chipOff} onClick={() => update((current) => togglePreferred(current, store.id))}>
                  {store.preferred ? t("set.favorite") : t("common.add")}
                </button>
              </li>
            ))}
        </ul>
      </section>
      <section className="grid gap-2">
        <h2 className="font-display text-2xl">{t("set.spend")}</h2>
        <div className="flex flex-wrap gap-2">
          {[...CORE_SPEND, ...(moreCats ? MORE_SPEND : [])].map((id) => (
            <button key={id} type="button" aria-pressed={state.settings.spendVisible[id] !== false} className={`${state.settings.spendVisible[id] !== false ? chipOn : chipOff} gap-2`} onClick={() => update((current) => toggleSpendVisible(current, id))}>
              <CategoryMark name={categoryIconName(id, state.settings.customCategories)} />
              <span className="min-w-0 text-left break-words">{categoryName(state, id, t)}</span>
            </button>
          ))}
          <button type="button" className={chipOff} onClick={() => setMoreCats((open) => !open)}>{moreCats ? t("cat.less") : t("cat.more")}</button>
        </div>
      </section>
      <button
        type="button"
        className={btnSecondary}
        onClick={() => {
          const next = !state.settings.notify;
          update((current) => setNotify(current, next));
          if (!next) {
            toast(t("set.remindersOffToast"));
            return;
          }
          if (!("Notification" in window)) {
            toast(t("set.noNotifications"));
            return;
          }
          void Notification.requestPermission().then((permission) => {
            if (permission === "granted") new Notification("Ekonomka", { body: t("set.notificationBody") });
            else toast(t("set.notificationsBlocked"));
          });
        }}
      >
        {state.settings.notify ? t("set.remindersOn") : t("set.remindersOff")}
      </button>
      <section className="grid gap-2 rounded-card bg-card p-4 shadow-card">
        <h2 className="font-display text-2xl">{t("privacy.settings")}</h2>
        <p className="text-sm">
          {state.settings.privacyConsentAccepted
            ? t("privacy.statusOn", {
                version: state.settings.privacyConsentVersion || "2026.1",
                date: state.settings.privacyConsentTimestamp ? new Date(state.settings.privacyConsentTimestamp).toLocaleString() : "",
              })
            : t("privacy.statusOff")}
        </p>
        <button type="button" className={btnSecondary} onClick={() => setPolicyOpen(true)}>
          {t("privacy.open")}
        </button>
        <button type="button" className={btnSecondary} onClick={() => setConsentOpen(true)}>
          {t("consent.review")}
        </button>
        {([
          ["geo", "consent.geo"] as const,
          ["cookies", "consent.cookies"] as const,
          ["data", "consent.data"] as const,
        ]).map(([key, label]) => {
          const choice = consentChoiceOf(state.settings);
          const on = choice[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              className={on ? btnPrimary : btnSecondary}
              onClick={() => {
                const next = { ...choice, [key]: !on };
                update((current) => setConsents(current, next, new Date().toISOString(), "settings"));
                if (key === "cookies" && on) toast(t("consent.storageWarn"));
                else toast(t("consent.saved"));
              }}
            >
              {t(label)}: {on ? t("cal.on") : t("cal.off")}
            </button>
          );
        })}
        {!state.settings.consents.storageAndCookies ? <p className="text-sm font-bold break-words text-ink">{t("consent.storageWarn")}</p> : null}
      </section>
      <ConsentModal
        open={consentOpen}
        initial={{ geo: state.settings.consentGeo, cookies: state.settings.consentCookies, data: state.settings.consentData }}
        onClose={() => setConsentOpen(false)}
        onSave={(choice) => {
          update((current) => setConsents(current, choice, new Date().toISOString(), "settings"));
          setConsentOpen(false);
          toast(t("consent.saved"));
          if (!choice.cookies) toast(t("consent.storageWarn"));
          if (!choice.geo) return;
          void requestDeviceLocation().then(async (result) => {
            if (result.ok) {
              const placeName = await resolveLocality(state.settings.country, result.fix.lat, result.fix.lng, getLanguage());
              update((current) => rememberPlace(current, {
                lat: result.fix.lat,
                lng: result.fix.lng,
                accuracy: result.fix.accuracy,
                source: "gps",
                country: current.settings.country,
                placeName,
              }));
              return;
            }
            if (result.reason === "denied") {
              update((current) => setConsents(current, { ...choice, geo: false }));
              toast(t("deals.denied"));
              return;
            }
            if (result.reason === "insecure") toast(t("deals.geoInsecure"));
          });
        }}
      />
      {(() => {
        const access = resolveAccess(state.settings);
        return (
          <section className="grid gap-2 rounded-card bg-card p-4 shadow-card">
            <h2 className="font-display text-2xl">{t("tier.now", { tier: access.tier })}</h2>
            <p className="text-sm text-ink">{t(`tier.source.${access.source}`)}</p>
            {access.source === "test-pro" || access.source === "test-free" ? <p className="text-sm text-muted">{t("test.note")}</p> : null}
            {proTestSwitcherEnabled() ? (
              <div className="grid grid-cols-3 gap-2">
                {(["auto", "free", "pro"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    className={state.settings.testTier === tier ? btnPrimary : btnSecondary}
                    onClick={() => update((current) => setTestTier(current, tier))}
                  >
                    {t(`test.${tier}`)}
                  </button>
                ))}
              </div>
            ) : null}
          </section>
        );
      })()}
      <SubscriptionPanel />
      <section className="grid gap-2">
        <h2 className="font-display text-2xl">{t("set.data")}</h2>
        <Link to="/income" className={btnSecondary}>{t("inc.open")}</Link>
        <p className="text-sm text-muted">{mode === "user" ? t("set.signedIn", { sync: t(`sync.${sync}`) }) : t("set.guest")}</p>
        <button type="button" className={btnSecondary} onClick={exportCsv}>
          {t("set.exportCsv")}
        </button>
        <button type="button" className={btnSecondary} onClick={exportJson}>
          {t("set.exportJson")}
        </button>
        <input
          ref={importRoot}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label={t("set.importJson")}
          onChange={(event) => {
            void importJson(event.target.files?.[0]);
          }}
        />
        <button type="button" className={btnSecondary} onClick={() => importRoot.current?.click()}>
          {t("set.importJson")}
        </button>
        {confirm === "reset" ? (
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              replace(
                buildSeed({
                  region: state.settings.region,
                  country: state.settings.country,
                  currency: state.settings.currency,
                  unitSystem: state.settings.unitSystem,
                  budget: state.settings.monthlyBudget,
                  startDay: state.settings.budgetStartDay,
                  language: state.settings.language,
                  onboarded: true,
                  fresh: false,
                  radiusKm: state.settings.searchRadiusKm,
                }),
              );
              setConfirm("none");
              toast(t("set.reloaded"));
            }}
          >
            {t("set.reloadConfirm")}
          </button>
        ) : (
          <button type="button" className={btnSecondary} onClick={() => setConfirm("reset")}>
            {t("set.reload")}
          </button>
        )}
        {confirm === "wipe" ? (
          <button
            type="button"
            className="h-12 rounded-full bg-alert font-bold text-paper"
            onClick={() => {
              void wipe();
              setConfirm("none");
              toast(t("set.wiped"));
            }}
          >
            {t("set.wipeConfirm")}
          </button>
        ) : (
          <button type="button" className={btnSecondary} onClick={() => setConfirm("wipe")}>
            {t("set.wipe")}
          </button>
        )}
        {authEnabled && user && !user.isDevFallback ? (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => {
              void import("@/lib/auth/client").then((mod) => mod.signOut("/"));
            }}
          >
            {t("set.signOut")}
          </button>
        ) : null}
        {authEnabled && !user ? (
          <Link to="/login" className={`${btnSecondary}`}>
            {t("set.signIn")}
          </Link>
        ) : null}
      </section>
      <PrivacyModal
        open={policyOpen}
        mode="policy"
        onClose={() => setPolicyOpen(false)}
        onAccept={() => {
          update((current) => acceptPrivacy(current));
          setPolicyOpen(false);
        }}
      />
    </main>
  );
}
