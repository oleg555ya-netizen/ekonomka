import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import { User } from "lucide-react";
import { authEnabled, signOut } from "@/lib/auth/client";
import { clearGuestEntry } from "@/lib/ekonomka/entry";
import { hasGateSessionMarker } from "@/lib/auth/gate-session-marker";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useT } from "@/lib/ekonomka/i18n";

const subscribeToNothing = () => () => {};
const noGateOnServer = () => false;

export function AccountChip() {
  const { user, isPending } = useCurrentUserState();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const t = useT();
  const gateSession = useSyncExternalStore(subscribeToNothing, hasGateSessionMarker, noGateOnServer);
  const label = user?.displayName || user?.primaryEmail || t("account.menu");
  const initial = label.trim().charAt(0).toUpperCase() || "•";

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && document.getElementById("account-chip")?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  if (isPending) return <span className="size-11 shrink-0 animate-pulse rounded-full bg-card" aria-hidden />;

  if (!user || user.isDevFallback) {
    return (
      <Link to="/login" aria-label={`${t("account.guest")}, ${t("login.in")}`} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-card pr-3 pl-1 text-ink">
        <span className="grid size-9 place-items-center rounded-full bg-line">
          <User className="size-4" />
        </span>
        <span className="text-left leading-tight">
          <span className="block text-sm font-bold">{t("account.guest")}</span>
          <span className="block text-sm font-bold text-primary">{t("login.in")}</span>
        </span>
      </Link>
    );
  }

  return (
    <div id="account-chip" className="relative shrink-0">
      <div className="relative size-11">
        <button
          type="button"
          className="grid size-11 place-items-center overflow-hidden rounded-full bg-primary text-sm font-bold text-paper"
          aria-label={t("account.menu")}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {user.profileImageUrl ? <img src={user.profileImageUrl} alt="" className="size-11 object-cover" /> : initial}
        </button>
        <span className="absolute right-0.5 bottom-0.5 size-2.5 rounded-full bg-accent ring-2 ring-paper" aria-hidden />
      </div>
      {open ? (
        <div className="absolute top-12 right-0 z-30 w-56 rounded-card bg-card p-3 text-ink shadow-card">
          <p className="truncate text-sm font-bold">{label}</p>
          {user.primaryEmail ? <p className="truncate text-sm text-muted">{user.primaryEmail}</p> : null}
          <Link to="/settings" className="mt-3 flex min-h-11 items-center text-sm font-bold text-primary" onClick={() => setOpen(false)}>
            {t("common.settings")}
          </Link>
          {authEnabled && !gateSession ? (
            <button
              type="button"
              className="flex min-h-11 items-center text-sm font-bold"
              disabled={signingOut}
              onClick={() => {
                setSigningOut(true);
                clearGuestEntry();
                void signOut("/login").catch(() => setSigningOut(false));
              }}
            >
              {signingOut ? t("account.outing") : t("account.out")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
