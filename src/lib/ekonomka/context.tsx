import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { deleteState, loadState, saveState } from "./persist";
import { buildSeed } from "./seed";
import { adoptLanguage } from "./i18n";
import { settlePeriods } from "./analytics";
import { applyStoredTestTier, upgradeState } from "./upgrade";
import type { AppState } from "./types";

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
  if (state?.settings.language) adoptLanguage(state.settings.language);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    try {
      const guest = readGuest();
      const initial = applyStoredTestTier(settlePeriods(upgradeState(guest ?? buildSeed())));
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
          skipServer.current = true;
          const next = applyStoredTestTier(settlePeriods(upgradeState(remote)));
          setState(next);
          writeGuest(next);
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
