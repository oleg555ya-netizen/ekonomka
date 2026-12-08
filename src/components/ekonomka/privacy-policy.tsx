import { useEffect, useState } from "react";
import { btnPrimary, btnSecondary, sheetPanel } from "./ui";
import { useOverlayHistory } from "./sheet-context";
import { useT } from "@/lib/ekonomka/i18n";
import type { ConsentChoice } from "@/lib/ekonomka/mutate";

export function PrivacyModal({
  open,
  mode,
  onClose,
  onAccept,
}: {
  open: boolean;
  mode: "policy" | "terms";
  onClose: () => void;
  onAccept?: () => void;
}) {
  const t = useT();
  useOverlayHistory(open, onClose);
  if (!open) return null;
  const sections = mode === "policy" ? (["s1", "s2", "s3", "s4", "s5"] as const) : [];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-title"
        className={sheetPanel}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="privacy-title" className="font-display text-2xl">
            {mode === "policy" ? t("privacy.title") : t("privacy.termsTitle")}
          </h2>
          <button type="button" className="grid size-11 place-items-center rounded-full bg-card text-lg font-bold" onClick={onClose} aria-label={t("privacy.close")}>
            ✕
          </button>
        </div>
        {mode === "terms" ? <p className="text-sm leading-relaxed">{t("privacy.termsBody")}</p> : null}
        {sections.map((id) => (
          <section key={id} className="mt-4">
            <h3 className="font-bold">{t(`privacy.${id}.title`)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{t(`privacy.${id}.body`)}</p>
          </section>
        ))}
        <div className="mt-5 grid gap-2">
          {onAccept ? (
            <button type="button" className={btnPrimary} onClick={onAccept}>
              {t("privacy.accept")}
            </button>
          ) : null}
          <button type="button" className={btnSecondary} onClick={onClose}>
            {t("privacy.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

function ConsentRow({
  checked,
  title,
  body,
  onChange,
}: {
  checked: boolean;
  title: string;
  body: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-2xl bg-paper p-3">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-primary"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="block text-sm font-bold">{title}</span>
        <span className="mt-1 block text-sm leading-relaxed text-muted">{body}</span>
      </span>
    </label>
  );
}

export function ConsentModal({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: ConsentChoice;
  onClose: () => void;
  onSave: (choice: ConsentChoice) => void;
}) {
  const t = useT();
  const [geo, setGeo] = useState(initial.geo);
  const [cookies, setCookies] = useState(initial.cookies);
  const [data, setData] = useState(initial.data);
  useEffect(() => {
    if (!open) return;
    setGeo(initial.geo);
    setCookies(initial.cookies);
    setData(initial.data);
  }, [open, initial.geo, initial.cookies, initial.data]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center" role="presentation" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="consent-title" className={sheetPanel} onClick={(event) => event.stopPropagation()}>
        <h2 id="consent-title" className="font-display text-2xl">{t("consent.title")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("consent.lead")}</p>
        <section className="mt-4">
          <h3 className="font-bold">{t("privacy.s3.title")}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t("privacy.s3.body")}</p>
        </section>
        <div className="mt-4 grid gap-2">
          <ConsentRow checked={geo} title={t("consent.geo")} body={t("consent.geoBody")} onChange={setGeo} />
          <ConsentRow checked={cookies} title={t("consent.cookies")} body={t("consent.cookiesBody")} onChange={setCookies} />
          <ConsentRow checked={data} title={t("consent.data")} body={t("consent.dataBody")} onChange={setData} />
        </div>
        <button type="button" className={`${btnPrimary} mt-5`} onClick={() => onSave({ geo, cookies, data })}>
          {t("consent.save")}
        </button>
      </div>
    </div>
  );
}
