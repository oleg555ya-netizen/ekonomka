import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { authEnabled } from "@/lib/auth/flag";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { hasGuestEntry, subscribeGuest } from "@/lib/ekonomka/entry";
import { LoginScreen } from "@/routes/login";
import { ChartColumn, House, Plus, ShoppingCart, Wallet } from "lucide-react";
import { cn } from "@/lib/cn";
import { setCartPane } from "@/lib/ekonomka/nav";
import { useCartShell } from "@/lib/ekonomka/context";
import { countForm, getLanguage, useT } from "@/lib/ekonomka/i18n";
import { ConsentPrompt } from "./consent-prompt";
import { Onboarding } from "./onboarding";
import { SheetProvider, useSheet } from "./sheet-context";
import { SectionBoundary } from "./section-boundary";
import { Sheets } from "./sheets";
import { BrandMark } from "./brand-mark";
import { reminderOccurrences } from "@/lib/ekonomka/recurring";

const LEFT = [
  { to: "/", label: "nav.home", icon: House, match: (path: string) => path === "/" },
  { to: "/list", label: "nav.cart", icon: ShoppingCart, match: (path: string) => path.startsWith("/list") },
] as const;
const RIGHT = [
  { to: "/pantry", label: "nav.wallet", icon: Wallet, match: (path: string) => path.startsWith("/pantry") },
  { to: "/insights", label: "nav.insights", icon: ChartColumn, match: (path: string) => path.startsWith("/insights") },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  return (
    <SheetProvider>
      <Frame>{children}</Frame>
    </SheetProvider>
  );
}

const subscribeNothing = () => () => {};

function Frame({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (router) => router.location.pathname });
  const { ready, state } = useCartShell();
  const { user } = useCurrentUserState();
  const { open } = useSheet();
  const t = useT();
  const guest = useSyncExternalStore(subscribeGuest, hasGuestEntry, () => false);
  const client = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const login = path === "/login";
  const signedIn = Boolean(user && !user.isDevFallback);
  const showEntry = authEnabled && !login && !signedIn && !guest;
  const onboarding = Boolean(ready && state && !state.settings.onboarded && !login && !showEntry);
  const billReminders = ready && state && state.settings.notify ? reminderOccurrences(state, new Date()).length : 0;
  useEffect(() => {
    if (!client || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/ekonomka-sw.js", { updateViaCache: "none" }).then((registration) => registration.update());
  }, [client]);

  return (
    <div className="flex h-[100dvh] max-h-[100dvh] w-full max-w-full justify-center overflow-hidden bg-stage pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <div className="relative mx-auto flex h-full min-h-0 w-full max-w-full flex-col overflow-hidden bg-paper pt-[env(safe-area-inset-top)] md:max-w-5xl lg:max-w-6xl">
        <div className="scroll-pane min-h-0 flex-1 touch-pan-y">
          {billReminders > 0 && !login && !onboarding && !showEntry ? (
            <p className="mx-4 mt-2 rounded-full bg-accent-soft px-3 py-2 text-center text-sm font-bold text-ink">{t(`bill.remindCount.${countForm(billReminders, getLanguage())}`, { count: billReminders })}</p>
          ) : null}
          <SectionBoundary key={path}>
            {login ? children : showEntry ? <LoginScreen /> : !client || !ready || !state ? <BootSkeleton /> : onboarding ? <Onboarding /> : children}
            {ready && state && !login && !showEntry ? <ConsentPrompt /> : null}
          </SectionBoundary>
        </div>
        {login || onboarding || !ready || showEntry ? null : (
          <div className="shrink-0 border-t border-line bg-card">
            <nav className="grid grid-cols-5 items-center px-1 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]" aria-label={t("nav.sections")}>
              {LEFT.map((tab) => {
                const on = tab.match(path);
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.to}
                    to={tab.to}
                    onClick={() => { if (tab.to === "/list") setCartPane("list"); }}
                    aria-current={on ? "page" : undefined}
                    className={cn("flex min-h-[4.75rem] flex-col items-center justify-center gap-1 px-0.5 text-center text-xs leading-snug font-bold break-words", on ? "text-primary" : "text-ink")}
                  >
                    <Icon className="size-5" strokeWidth={on ? 2.4 : 1.8} />
                    {t(tab.label)}
                  </Link>
                );
              })}
              <div className="flex justify-center">
                <button
                  type="button"
                  aria-label={t("nav.add")}
                  disabled={!ready}
                  onClick={() => open({ id: "menu" })}
                  className="grid size-14 place-items-center rounded-full bg-primary text-paper shadow-card touch-manipulation disabled:opacity-50"
                >
                  <Plus className="size-7" strokeWidth={2.4} />
                </button>
              </div>
              {RIGHT.map((tab) => {
                const on = tab.match(path);
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.to}
                    to={tab.to}
                    aria-current={on ? "page" : undefined}
                    className={cn("flex min-h-[4.75rem] flex-col items-center justify-center gap-1 px-0.5 text-center text-xs leading-snug font-bold break-words", on ? "text-primary" : "text-ink")}
                  >
                    <Icon className="size-5" strokeWidth={on ? 2.4 : 1.8} />
                    {t(tab.label)}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
        {ready && state ? (
          <SectionBoundary>
            <Sheets />
          </SectionBoundary>
        ) : null}
      </div>
    </div>
  );
}

function BootSkeleton() {
  const t = useT();
  return (
    <div className="px-4 pt-4">
      <img src="/brand/ekonomka-hero.jpg" alt="Ekonomka" className="h-48 w-full rounded-card bg-card object-contain" />
      <BrandMark className="mt-4" />
      <h1 className="font-display text-4xl">{t("brand.title")}</h1>
      <div className="mt-4 h-28 animate-pulse rounded-card bg-line" />
    </div>
  );
}
