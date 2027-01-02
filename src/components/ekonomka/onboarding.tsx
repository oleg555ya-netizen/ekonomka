import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { CURRENCIES, LANGUAGES, REGIONS, defaultBudget, placeFor, regionById, storesFor } from "@/lib/ekonomka/catalog";
import { useCart } from "@/lib/ekonomka/context";
import { requestDeviceLocation, resolveLocality } from "@/lib/ekonomka/geo";
import { acceptPrivacy, addStore, applySetup, rememberPlace } from "@/lib/ekonomka/mutate";
import { buildSeed } from "@/lib/ekonomka/seed";
import type { CurrencyCode, RegionCode, StoreCategory, Tone } from "@/lib/ekonomka/types";
import { setActiveLanguage, useT } from "@/lib/ekonomka/i18n";
import { PrivacyModal } from "./privacy-policy";
import { BrandMark } from "./brand-mark";
import { StoreMark, btnPrimary, btnSecondary, fieldClass } from "./ui";

type Step = "language" | "region" | "country" | "money" | "shops";
type Custom = { name: string; category: StoreCategory; tone: Tone };

export function Onboarding() {
  const { state, replace, update } = useCart();
  const [step, setStep] = useState<Step>("language");
  const [language, setLanguage] = useState(state.settings.language || "en");
  const [region, setRegion] = useState<RegionCode>(state.settings.region);
  const [country, setCountry] = useState(state.settings.country);
  const [currency, setCurrency] = useState<CurrencyCode>(state.settings.currency);
  const [budget, setBudget] = useState(String(Math.round(state.settings.monthlyBudget || defaultBudget(state.settings.currency))));
  const [startDay, setStartDay] = useState(state.settings.budgetStartDay || 15);
  const [picked, setPicked] = useState<string[]>([]);
  const [customName, setCustomName] = useState("");
  const [customs, setCustoms] = useState<Custom[]>([]);
  const [adding, setAdding] = useState(false);
  const [consent, setConsent] = useState(state.settings.privacyConsentAccepted);
  const [radar, setRadar] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const info = regionById(region);
  const t = useT();
  const shops = useMemo(() => storesFor(region, country || info.countries[0]!.id), [region, country, info.countries]);

  function chooseRegion(next: RegionCode) {
    const meta = regionById(next);
    setRegion(next);
    const nextCountry = meta.countries[0]!.id;
    setCountry(nextCountry);
    setCurrency(meta.countries[0]!.currency);
    setBudget(String(defaultBudget(meta.countries[0]!.currency)));
    setPicked(storesFor(next, nextCountry).slice(0, 4).map((store) => store.id));
    setStep(meta.id === "EU" ? "country" : "money");
  }

  function agreed() {
    if (consent || state.settings.privacyConsentAccepted) return true;
    setConsentError(true);
    return false;
  }

  function skip() {
    if (!agreed()) return;
    setActiveLanguage(language);
    update((current) => {
      const next = { ...current, settings: { ...current.settings, onboarded: true, language } };
      return acceptPrivacy(next);
    });
    if (radar) void allowLocation();
  }

  async function allowLocation() {
    if (!agreed()) return;
    const result = await requestDeviceLocation();
    if (result.ok) {
      const placeName = await resolveLocality(country, result.fix.lat, result.fix.lng, language);
      finish({ lat: result.fix.lat, lng: result.fix.lng }, placeName, result.fix.accuracy, "granted");
      return;
    }
    if (result.reason === "denied" || result.reason === "unsupported") toast(result.reason === "denied" ? t("onb.toast.geoDenied") : t("onb.toast.noGeo"));
    const label = t(`country.${country}`);
    finish(null, label === `country.${country}` ? country : label, null, result.reason === "denied" ? "denied" : "skipped");
  }

  function finish(anchor: { lat: number; lng: number } | null, placeName: string, accuracy: number | null = null, geoChoice: "granted" | "denied" | "skipped" = "skipped") {
    if (!agreed()) return;
    if (!picked.length && customs.length === 0) {
      toast(t("onb.toast.pickShop"));
      return;
    }
    const amount = Number(budget);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast(t("onb.toast.budget"));
      return;
    }
    const draft = {
      language,
      region,
      country: country || info.countries[0]!.id,
      currency,
      unitSystem: info.unitSystem,
      budget: amount,
      startDay,
      preferredIds: picked,
      anchor,
      placeName,
      radiusKm: 10,
    };
    const stamp = (next: ReturnType<typeof buildSeed>) => {
      if (anchor && Number.isFinite(anchor.lat) && Number.isFinite(anchor.lng)) {
        return rememberPlace(next, { lat: anchor.lat, lng: anchor.lng, accuracy, source: "gps", country: draft.country, placeName });
      }
      const place = placeFor(draft.country);
      const remembered = rememberPlace(next, { lat: place.lat, lng: place.lng, accuracy: null, source: "region", country: draft.country, placeName: placeName || place.city });
      return { ...remembered, settings: { ...remembered.settings, anchor: null, placeName: placeName || place.city } };
    };
    if (state.settings.fresh) {
      let next = buildSeed({
        region: draft.region,
        country: draft.country,
        currency: draft.currency,
        unitSystem: draft.unitSystem,
        budget: draft.budget,
        startDay: draft.startDay,
        language: draft.language,
        preferredIds: draft.preferredIds,
        onboarded: true,
        fresh: false,
        radiusKm: 10,
      });
      next = { ...next, settings: { ...next.settings, anchor, placeName, languageSet: true, regionSet: true, currencyChosen: true } };
      for (const custom of customs) next = addStore(next, custom);
      replace(withGeoChoice(acceptPrivacy(stamp(next)), geoChoice));
      return;
    }
    let next = applySetup(state, draft);
    for (const custom of customs) next = addStore(next, custom);
    replace(withGeoChoice(acceptPrivacy(stamp(next)), geoChoice));
  }

  function withGeoChoice(next: ReturnType<typeof buildSeed>, geoChoice: "granted" | "denied" | "skipped") {
    if (geoChoice === "skipped") return next;
    return {
      ...next,
      settings: {
        ...next.settings,
        consentGeo: geoChoice === "granted",
        consentGeoAt: new Date().toISOString(),
        consents: { ...next.settings.consents, location: geoChoice === "granted", updatedAt: null, source: null },
      },
    };
  }

  return (
    <main className="mx-auto w-full max-w-xl overflow-x-hidden px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 md:px-8">
      <img src="/brand/ekonomka-hero.jpg" alt={t("brand.alt")} className="h-36 w-full rounded-card bg-card object-contain" />
      <BrandMark className="mt-4" />
      <h1 className="font-display text-4xl leading-none">{t("brand.title")}</h1>
      <p className="mt-2 text-sm text-muted">{t("brand.tagline")}</p>

      {step === "language" ? (
        <section className="mt-5 grid gap-2">
          <h2 className="font-display text-2xl">{t("onb.language")}</h2>
          <p className="text-sm text-muted">{t("onb.languageHint")}</p>
          {LANGUAGES.map((languageOption) => (
            <button
              key={languageOption.id}
              type="button"
              onClick={() => {
                setLanguage(languageOption.id);
                setActiveLanguage(languageOption.id);
              }}
              className={`flex h-11 items-center justify-between rounded-2xl px-3 text-sm font-bold ${language === languageOption.id ? "bg-ink text-paper" : "bg-card"}`}
            >
              {languageOption.native}
              <span className="text-sm font-semibold opacity-80">{languageOption.name}</span>
            </button>
          ))}
          <button type="button" className={btnPrimary} onClick={() => setStep("region")}>
            {t("common.continue")}
          </button>
          <button type="button" className="tap w-fit" onClick={skip}>
            {t("onb.sample")}
          </button>
        </section>
      ) : null}

      {step === "region" ? (
        <section className="mt-5 grid gap-2">
          <h2 className="font-display text-2xl">{t("onb.where")}</h2>
          {REGIONS.map((item) => (
            <button key={item.id} type="button" onClick={() => chooseRegion(item.id)} className="rounded-card bg-card p-4 text-left shadow-card">
              <p className="font-bold">{t(`region.${item.id}`)}</p>
              <p className="text-sm text-muted">{t(`regionBlurb.${item.id}`)}</p>
            </button>
          ))}
          <button type="button" className="tap w-fit" onClick={skip}>
            {t("onb.sample")}
          </button>
        </section>
      ) : null}

      {step === "country" ? (
        <section className="mt-5 grid gap-2">
          <h2 className="font-display text-2xl">{t("onb.country")}</h2>
          {info.countries.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setCountry(item.id);
                setCurrency(item.currency);
                setBudget(String(defaultBudget(item.currency)));
                setPicked(storesFor(region, item.id).slice(0, 4).map((store) => store.id));
                setStep("money");
              }}
              className="flex min-h-12 h-auto items-center justify-between gap-3 rounded-2xl border border-primary bg-primary-soft px-3 py-2 text-left font-bold whitespace-normal"
            >
              <span className="min-w-0">{t(`country.${item.id}`)}</span>
              <span className="shrink-0 text-sm">{item.currency}</span>
            </button>
          ))}
        </section>
      ) : null}

      {step === "money" ? (
        <section className="mt-5 grid gap-3">
          <h2 className="font-display text-2xl">{t("onb.budgetTitle")}</h2>
          <div className="flex flex-wrap gap-2">
            {CURRENCIES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCurrency(item.id);
                  setBudget(String(defaultBudget(item.id)));
                }}
                className={`min-h-11 rounded-full border px-3 text-sm font-bold ${currency === item.id ? "border-primary bg-primary text-paper" : "border-primary bg-primary-soft text-ink"}`}
              >
                {item.id}
              </button>
            ))}
          </div>
          <label className="grid gap-1 text-sm font-semibold">
            {t("onb.monthly")}
            <input className={fieldClass} inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} />
          </label>
          <p className="text-sm font-bold">{t("onb.periodDay", { day: startDay })}</p>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
              <button key={day} type="button" onClick={() => setStartDay(day)} className={`h-11 rounded-xl border text-sm font-bold ${startDay === day ? "border-primary bg-primary text-paper" : "border-primary bg-primary-soft text-ink"}`}>
                {day}
              </button>
            ))}
          </div>
          <button type="button" className={btnPrimary} onClick={() => setStep("shops")}>
            {t("common.continue")}
          </button>
        </section>
      ) : null}

      {step === "shops" ? (
        <section className="mt-5 grid gap-3">
          <h2 className="font-display text-2xl">{t("onb.shops")}</h2>
          <div className="grid grid-cols-2 gap-2">
            {shops.map((store) => {
              const on = picked.includes(store.id);
              return (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => setPicked((current) => (current.includes(store.id) ? current.filter((id) => id !== store.id) : [...current, store.id]))}
                  className={`flex items-center gap-2 rounded-2xl p-2 text-left font-bold ${on ? "bg-primary-soft ring-1 ring-primary" : "bg-card"}`}
                >
                  <StoreMark name={store.name} tone={store.tone} />
                  <span className="text-sm">{store.name}</span>
                </button>
              );
            })}
          </div>
          {customs.map((store) => (
            <p key={store.name} className="rounded-2xl bg-accent-soft px-3 py-2 text-sm font-bold">
              {t("onb.added", { name: store.name })}
            </p>
          ))}
          {adding ? (
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!customName.trim()) return;
                setCustoms((current) => [...current, { name: customName.trim(), category: "market", tone: "sand" }]);
                setCustomName("");
                setAdding(false);
              }}
            >
              <input className={fieldClass} placeholder={t("onb.shopPlaceholder")} value={customName} onChange={(event) => setCustomName(event.target.value)} />
              <button type="submit" className={btnSecondary}>
                {t("onb.saveShop")}
              </button>
            </form>
          ) : (
            <button type="button" className={btnSecondary} onClick={() => setAdding(true)}>
              <Plus className="size-4" /> {t("onb.addShop")}
            </button>
          )}
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              if (!agreed()) return;
              if (radar) void allowLocation();
              else finish(null, t(`country.${country}`));
            }}
          >
            {t("common.done")}
          </button>
        </section>
      ) : null}
      <section className="mt-4 grid gap-3 rounded-card bg-card p-3">
        <label className="flex items-start gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            className="mt-1 size-5"
            checked={consent}
            onChange={(event) => {
              setConsent(event.target.checked);
              if (event.target.checked) setConsentError(false);
            }}
          />
          <span>
            {t("privacy.consent")}{" "}
            <button type="button" className="tap mx-1" onClick={() => setPolicyOpen(true)}>
              {t("privacy.open")}
            </button>
          </span>
        </label>
        {consentError ? <p className="text-sm font-bold text-alert">{t("privacy.need")}</p> : null}
        <label className="flex items-start gap-3 text-sm font-semibold">
          <input type="checkbox" className="mt-1 size-5" checked={radar} onChange={(event) => setRadar(event.target.checked)} />
          <span>{t("privacy.radar")}</span>
        </label>
      </section>
      <PrivacyModal
        open={policyOpen}
        mode="policy"
        onClose={() => setPolicyOpen(false)}
        onAccept={() => {
          setConsent(true);
          setConsentError(false);
          setPolicyOpen(false);
        }}
      />
    </main>
  );
}
