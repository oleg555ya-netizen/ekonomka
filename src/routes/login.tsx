import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { GROK_PROVIDERS, authClient, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { LANGUAGES } from "@/lib/ekonomka/catalog";
import { useCartShell } from "@/lib/ekonomka/context";
import { chooseGuestEntry, clearGuestEntry } from "@/lib/ekonomka/entry";
import { getLanguage, setActiveLanguage, useT } from "@/lib/ekonomka/i18n";
import { setLanguage } from "@/lib/ekonomka/mutate";

export const Route = createFileRoute("/login")({ component: LoginScreen });

export function LoginScreen() {
  const { user } = useCurrentUserState();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const t = useT();
  const navigate = useNavigate();
  const { update } = useCartShell();
  const language = getLanguage();

  function pickLanguage(id: string) {
    setActiveLanguage(id);
    update((current) => setLanguage(current, id));
  }

  function continueAsGuest() {
    chooseGuestEntry();
    void navigate({ to: "/" });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (mode === "up") {
        const result = await authClient.signUp.email({ email, password, name, callbackURL: "/" });
        if (result.error) throw new Error(result.error.message ?? t("login.failUp"));
        sessionStorage.setItem("ekonomka.afterRegister", "1");
      } else {
        const result = await authClient.signIn.email({ email, password, callbackURL: "/" });
        if (result.error) throw new Error(result.error.message ?? t("login.fail"));
      }
      clearGuestEntry();
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("login.fail"));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-6">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl bg-card" style={{ aspectRatio: "1408 / 768" }}>
        <img src="/brand/ekonomka-hero.jpg" alt={t("login.banner")} className="block h-full w-full object-contain" />
      </div>
      <p className="mt-3 text-base leading-relaxed">{t("login.banner")}</p>
      <h1 className="font-display mt-4 text-4xl">{t("login.title")}</h1>
      <p className="mt-2 text-base leading-relaxed text-muted">{t("login.lead")}</p>
      <div className="mt-4 flex w-full flex-wrap gap-2" aria-label={t("set.language")}>
        {LANGUAGES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`h-10 shrink-0 rounded-full px-3 text-sm font-bold ${language === item.id ? "bg-ink text-paper" : "bg-card text-ink"}`}
            onClick={() => pickLanguage(item.id)}
          >
            {item.native}
          </button>
        ))}
      </div>
      {!user ? (
        <button type="button" className="mt-4 h-12 w-full rounded-full bg-ink text-base font-bold text-paper" onClick={continueAsGuest}>
          {t("login.guest")}
        </button>
      ) : null}
      {user ? (
        <div className="mt-6">
          <p className="font-bold">{t("login.already", { name: user.displayName ? `, ${user.displayName}` : "" })}</p>
          <Link to="/" className="mt-4 inline-flex h-12 items-center rounded-full bg-primary px-4 font-bold text-paper">
            {t("login.back")}
          </Link>
        </div>
      ) : null}
      {!user ? (
        <>
          <div className="mt-6 grid gap-2">
            {GROK_PROVIDERS.map((provider) => (
              <button
                key={provider.providerId}
                type="button"
                onClick={() => {
                  clearGuestEntry();
                  void signIn(provider.providerId, { callbackURL: "/" });
                }}
                className="h-12 rounded-full border border-line bg-card text-sm font-bold"
              >
                {t("login.with", { name: provider.label })}
              </button>
            ))}
          </div>
          <form className="mt-6 grid gap-3" onSubmit={(event) => void onSubmit(event)}>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button type="button" className={`min-h-12 rounded-full px-4 text-center text-base font-bold leading-tight ${mode === "in" ? "bg-ink text-paper" : "bg-card"}`} onClick={() => setMode("in")}>
                {t("login.in")}
              </button>
              <button type="button" className={`min-h-12 rounded-full px-4 text-center text-base font-bold leading-tight ${mode === "up" ? "bg-ink text-paper" : "bg-card"}`} onClick={() => setMode("up")}>
                {t("login.up")}
              </button>
            </div>
            {mode === "up" ? (
              <input className="h-12 rounded-2xl border border-line bg-card px-3 text-base" placeholder={t("login.name")} value={name} onChange={(event) => setName(event.target.value)} required />
            ) : null}
            <input className="h-12 rounded-2xl border border-line bg-card px-3 text-base" type="email" placeholder={t("login.email")} value={email} onChange={(event) => setEmail(event.target.value)} required />
            <input className="h-12 rounded-2xl border border-line bg-card px-3 text-base" type="password" placeholder={t("login.password")} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
            {error ? <p className="text-sm text-alert">{error}</p> : null}
            <button type="submit" disabled={pending} className="h-12 rounded-full bg-primary font-bold text-paper disabled:opacity-50">
              {pending ? t("login.moment") : mode === "up" ? t("login.create") : t("login.emailIn")}
            </button>
          </form>
          <p className="mt-4 pb-2 text-sm leading-relaxed text-muted">{t("login.guestHint")}</p>
        </>
      ) : null}
    </main>
  );
}
