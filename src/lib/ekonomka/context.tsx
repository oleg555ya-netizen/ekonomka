import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { deleteState, loadState, saveState } from "./persist";
import { buildFirstLaunch, buildSeed } from "./seed";
import { adoptLanguage } from "./i18n";
import { settlePeriods } from "./analytics";
import { applyStoredTestTier, radiusMetersOf, upgradeState } from "./upgrade";
import { applyDueAutoDebits, chooseCountry, convertCurrency } from "./mutate";
import { householdPlanRows, mergeHouseholdPlan, planSignature, pullHouseholdPlan, pushHouseholdPlan } from "./household-plan";
import type { AppState, ListItem } from "./types";

const GUEST_KEY = "ekonomka.guest.v2";

type Sync = "local" | "saved" | "offline";

type CartValue = {
  ready: boolean;
  state: AppState | null;
  sync: Sync;
  mode: "guest" | "user";
  update: (recipe: (state: AppState) => AppState) => void;
  replace: (state: AppState) => void;
  wipe: () => Promise<void>;
};

const CartContext = createContext<CartValue | null>(null);

function readGuest(): AppState | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as AppState;
    if (!value || (value.version !== 2 && value.version !== 3) || !Array.isArray(value.products) || !value.settings) return null;
    return upgradeState(value);
  } catch {
    return null;
  }
}

function carryGuestSettings(remote: AppState): AppState {
  const guest = readGuest();
  if (!guest) return remote;
  const blank = !remote.settings.onboarded && remote.receipts.length === 0 && remote.list.length === 0 && (remote.ledger ?? []).length === 0;
  if (blank) {
    return {
      ...remote,
      stores: guest.stores,
      settings: {
        ...remote.settings,
        language: guest.settings.language,
        languageSet: guest.settings.languageSet,
        region: guest.settings.region,
        country: guest.settings.country,
        regionSet: guest.settings.regionSet,
        currency: guest.settings.currency,
        currencyChosen: guest.settings.currencyChosen,
        unitSystem: guest.settings.unitSystem,
        budgetStartDay: guest.settings.budgetStartDay,
        monthlyBudget: guest.settings.monthlyBudget,
        radiusMeters: guest.settings.radiusMeters,
        searchRadiusKm: guest.settings.searchRadiusKm,
        distanceUnit: guest.settings.distanceUnit,
        anchor: guest.settings.anchor,
        lastFix: guest.settings.lastFix,
        placeName: guest.settings.placeName,
        postalCode: guest.settings.postalCode || "",
      },
    };
  }
  let next = remote;
  if (guest.settings.languageSet === true && guest.settings.language) {
    next = { ...next, settings: { ...next.settings, language: guest.settings.language, languageSet: true } };
  }
  if (guest.settings.regionSet === true && guest.settings.country) {
    if (guest.settings.country !== next.settings.country) next = chooseCountry(next, guest.settings.country);
    next = {
      ...next,
      settings: {
        ...next.settings,
        regionSet: true,
        unitSystem: guest.settings.unitSystem,
        budgetStartDay: guest.settings.budgetStartDay,
        radiusMeters: radiusMetersOf(guest.settings.radiusMeters > 0 ? guest.settings.radiusMeters : next.settings.radiusMeters),
        searchRadiusKm: radiusMetersOf(guest.settings.radiusMeters > 0 ? guest.settings.radiusMeters : next.settings.radiusMeters) / 1000,
        anchor: guest.settings.lastFix?.country === next.settings.country ? guest.settings.anchor : next.settings.anchor,
        lastFix: guest.settings.lastFix?.country === next.settings.country ? guest.settings.lastFix : next.settings.lastFix,
        placeName: guest.settings.lastFix?.country === next.settings.country ? guest.settings.placeName : next.settings.placeName,
        postalCode: guest.settings.lastFix?.country === next.settings.country ? guest.settings.postalCode || "" : next.settings.postalCode || "",
      },
    };
  }
  if (guest.settings.currencyChosen === true && guest.settings.currency !== next.settings.currency) {
    next = convertCurrency(next, guest.settings.currency, true);
  }
  return next;
}

function writeGuest(state: AppState) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota */
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const [state, setState] = useState<AppState | null>(null);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<Sync>("local");
  const [mode, setMode] = useState<"guest" | "user">("guest");
  const modeRef = useRef<"guest" | "user">("guest");
  const skipServer = useRef(true);
  const booted = useRef(false);
  const listRef = useRef<ListItem[]>([]);
  const planKnown = useRef<Set<string>>(new Set());
  const planReady = useRef(false);
  listRef.current = state?.list ?? [];
  if (state?.settings.language) adoptLanguage(state.settings.language);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    try {
      const guest = readGuest();
      const initial = applyDueAutoDebits(applyStoredTestTier(settlePeriods(upgradeState(guest ?? buildFirstLaunch()))));
      if (!guest) writeGuest(initial);
      setState(initial);
    } catch (error) {
      console.error("[ekonomka] boot failed", error);
      try {
        setState(buildSeed());
      } catch {
        /* leave the skeleton rather than crash the shell */
      }
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!ready || isPending) return;
    let cancel = false;
    if (!user) {
      modeRef.current = "guest";
      setMode("guest");
      setSync("local");
      return;
    }
    modeRef.current = "user";
    setMode("user");
    void (async () => {
      try {
        const remote = await loadState();
        if (cancel) return;
        if (remote) {
          const next = applyDueAutoDebits(applyStoredTestTier(settlePeriods(upgradeState(remote))));
          const merged = carryGuestSettings(next);
          skipServer.current = merged === next;
          setState(merged);
          writeGuest(merged);
          setSync("saved");
        } else if (state?.settings.consentData && sessionStorage.getItem("ekonomka.afterRegister") !== "1") {
          await saveState({ data: state });
          if (!cancel) setSync("saved");
        } else if (!cancel) {
          setSync("local");
        }
      } catch {
        if (!cancel) setSync("offline");
      }
    })();
    return () => {
      cancel = true;
    };
    // Load remote once when the session resolves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, isPending, user?.id]);

  useEffect(() => {
    if (!ready || !state) return;
    const handle = window.setTimeout(() => {
      writeGuest(state);
      if (modeRef.current !== "user" || !state.settings.consentData) {
        setSync("local");
        return;
      }
      if (skipServer.current) {
        skipServer.current = false;
        return;
      }
      void saveState({ data: state })
        .then(() => setSync("saved"))
        .catch(() => setSync("offline"));
    }, 250);
    const flush = () => writeGuest(state);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearTimeout(handle);
      window.removeEventListener("pagehide", flush);
    };
  }, [state, ready]);

  useEffect(() => {
    const sharing = !!state && mode === "user" && state.settings.consentData;
    if (!ready || !sharing) {
      planReady.current = false;
      return;
    }
    let stop = false;
    const pull = async (pushAfter: boolean) => {
      try {
        const remote = await pullHouseholdPlan();
        if (stop || !remote.ok) return;
        const currency = state?.settings.currency;
        const merged = mergeHouseholdPlan(listRef.current, remote.items, currency);
        const next = merged.items;
        if (planSignature(listRef.current, currency) !== planSignature(next, currency)) {
          setState((current) => (current ? { ...current, list: next } : current));
        }
        planReady.current = true;
        if (pushAfter || merged.dropped.length) {
          const known = new Set([...next.map((item) => item.id), ...merged.dropped]);
          const rows = householdPlanRows(next, known, currency);
          planKnown.current = new Set(next.map((item) => item.id));
          await pushHouseholdPlan({ data: { items: rows } });
        }
      } catch {
        /* the planned list stays on this device */
      }
    };
    void pull(true);
    const timer = window.setInterval(() => void pull(false), 8000);
    const onJoin = () => void pull(true);
    window.addEventListener("ekonomka-plan", onJoin);
    return () => {
      stop = true;
      planReady.current = false;
      window.clearInterval(timer);
      window.removeEventListener("ekonomka-plan", onJoin);
    };
  }, [ready, mode, user?.id, state?.settings.consentData, state?.settings.testTier, state?.settings.subscriptionTier, state?.settings.subscriptionPeriodEnd]);

  useEffect(() => {
    if (!ready || !state || mode !== "user" || !state.settings.consentData || !planReady.current) return;
    const rows = householdPlanRows(state.list, planKnown.current, state.settings.currency);
    const handle = window.setTimeout(() => {
      planKnown.current = new Set(state.list.map((item) => item.id));
      void pushHouseholdPlan({ data: { items: rows } }).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(handle);
  }, [state?.list, state?.settings.consentData, ready, mode]);

  const update = (recipe: (current: AppState) => AppState) => {
    setState((current) => (current ? recipe(current) : current));
  };

  const replace = (next: AppState) => {
    skipServer.current = false;
    setState(next);
  };

  const wipe = async () => {
    const fresh = buildSeed({ onboarded: false, fresh: true });
    fresh.products = [];
    fresh.receipts = [];
    fresh.list = [];
    fresh.loyaltyCards = [];
    fresh.bankCards = [];
    fresh.settings.rolloverPending = false;
    fresh.settings.rolloverOffer = 0;
    replace(fresh);
    localStorage.removeItem(GUEST_KEY);
    if (modeRef.current === "user") {
      try {
        await deleteState();
      } catch {
        setSync("offline");
      }
    }
  };

  return <CartContext.Provider value={{ ready, state, sync, mode, update, replace, wipe }}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value?.state) throw new Error("Ekonomka is still loading");
  return value as CartValue & { state: AppState };
}

export function useCartShell() {
  const value = useContext(CartContext);
  if (!value) throw new Error("Missing Ekonomka provider");
  return value;
}
