import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { setConsents } from "@/lib/ekonomka/mutate";
import { consentChoiceOf, consentsRecorded, defaultConsents } from "@/lib/ekonomka/consents";
import { useT } from "@/lib/ekonomka/i18n";
import { ConsentModal } from "./privacy-policy";

export function ConsentPrompt() {
  const { state, update } = useCart();
  const t = useT();
  const [open, setOpen] = useState(false);
  const recorded = consentsRecorded(state.settings);

  useEffect(() => {
    const afterRegister = sessionStorage.getItem("ekonomka.afterRegister") === "1";
    if (!afterRegister && (recorded || !state.settings.onboarded)) return;
    setOpen(true);
  }, [recorded, state.settings.onboarded]);

  if (!open) return null;

  return (
    <ConsentModal
      open
      initial={recorded ? consentChoiceOf(state.settings) : { geo: defaultConsents().location, cookies: defaultConsents().storageAndCookies, data: defaultConsents().dataProcessing }}
      onClose={() => {
        if (recorded) setOpen(false);
      }}
      onSave={(choice) => {
        update((current) => setConsents(current, choice, new Date().toISOString(), recorded ? "settings" : "onboarding"));
        sessionStorage.removeItem("ekonomka.afterRegister");
        setOpen(false);
        toast(t("consent.saved"));
        if (!choice.cookies) toast(t("consent.storageWarn"));
      }}
    />
  );
}
