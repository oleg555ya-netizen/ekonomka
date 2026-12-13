import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, MapPin } from "lucide-react";
import { GROK_PROVIDERS, authClient, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { REGIONS } from "@/lib/ekonomka/catalog";
import { useCartShell } from "@/lib/ekonomka/context";
import { chooseGuestEntry, clearGuestEntry } from "@/lib/ekonomka/entry";
import { useT } from "@/lib/ekonomka/i18n";
import { chooseCountry, setLanguage } from "@/lib/ekonomka/mutate";
import { LanguagePicker, lightChoice } from "@/components/ekonomka/language-select";

export const Route = createFileRoute("/login")({ component: LoginScreen });

function flagEmoji(code: string) {
  const pair = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(pair)) return "";
  return String.fromCodePoint(...[...pair].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65));
}

const modeIdle = "min-h-12 rounded-full border border-line bg-card px-4 text-center text-base font-bold leading-tight text-ink";
const modeOn = "min-h-12 rounded-full border border-primary bg-primary-soft px-4 text-center text-base font-bold leading-tight text-ink";

function FlagBadge({ flag }: { flag: string }) {
  return (
    <span className="inline-grid w-10 shrink-0 place-items-center text-base leading-none" aria-hidden>
      {flag}
    </span>
  );
}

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
  const { update, state } = useCartShell();
  const [menu, setMenu] = useState<"language" | "region" | null>(null);
  const languageRoot = useRef<HTMLDivElement>(null);
  const countries = useMemo(
    () =>
      REGIONS.flatMap((region) => region.countries)
        .filter((country, index, list) => list.findIndex((item) => item.id === country.id) === index)
        .map((country) => {
          const key = `country.${country.id}`;
          const label = t(key);
          return { ...country, label: label === key ? country.name : label };
        })
        .sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" })),
    [t],
  );
  const countryId = state?.settings.country ?? "US";
  const currentCountry = countries.find((item) => item.id === countryId) ?? countries.find((item) => item.id === "US");

  useEffect(() => {
    if (!menu) return;
    function onPointer(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && languageRoot.current?.contains(target)) return;
      setMenu(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(null);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  function pickCountry(id: string) {
    update((currentState) => chooseCountry(currentState, id));
    setMenu(null);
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
      <div className="relative mt-4 grid w-full min-w-0 gap-2" ref={languageRoot}>
        <LanguagePicker
          id="login-languages"
          open={menu === "language"}
          onToggle={() => setMenu((open) => (open === "language" ? null : "language"))}
          onSelect={(id) => {
            update((currentState) => setLanguage(currentState, id));
            setMenu(null);
          }}
        />
        <button
          type="button"
          className={lightChoice}
          aria-expanded={menu === "region"}
          aria-haspopup="listbox"
          aria-controls="login-regions"
          onClick={() => setMenu((open) => (open === "region" ? null : "region"))}
        >
          <MapPin className="size-5 shrink-0" aria-hidden />
          <span className="shrink-0">Region ·</span>
          <FlagBadge flag={flagEmoji(currentCountry?.id ?? "US")} />
          <span className="min-w-0 truncate">{currentCountry?.label ?? "United States"}</span>
          <span className="shrink-0" aria-hidden>
            {menu === "region" ? "▴" : "▾"}
          </span>
        </button>
        {menu === "region" ? (
          <ul
            id="login-regions"
            role="listbox"
            aria-label="Region"
            className="max-h-[min(18rem,45dvh)] w-full overflow-y-auto rounded-2xl border border-line bg-card p-1 shadow-card"
          >
            {countries.map((item) => {
              const selected = item.id === countryId;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-base font-bold ${selected ? "bg-primary text-paper" : "text-ink"}`}
                    onClick={() => pickCountry(item.id)}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <FlagBadge flag={flagEmoji(item.id)} />
                      <span className="min-w-0 break-words">{item.label}</span>
                    </span>
                    {selected ? <Check className="size-5 shrink-0" aria-hidden /> : <span className="size-5 shrink-0" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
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
              <button type="button" className={mode === "in" ? modeOn : modeIdle} onClick={() => setMode("in")}>
                {t("login.in")}
              </button>
              <button type="button" className={mode === "up" ? modeOn : modeIdle} onClick={() => setMode("up")}>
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
