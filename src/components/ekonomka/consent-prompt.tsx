import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { setConsents, type ConsentChoice } from "@/lib/ekonomka/mutate";
import { useT } from "@/lib/ekonomka/i18n";
import { ConsentModal } from "./privacy-policy";

const blank: ConsentChoice = { geo: false, cookies: false, data: false };

export function ConsentPrompt() {
  const { state, update } = useCart();
  const t = useT();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("ekonomka.afterRegister") !== "1") return;
    setOpen(true);
  }, [state.settings.privacyConsentAccepted]);

  if (!open) return null;

  return (
    <ConsentModal
      open
      initial={blank}
      onClose={() => setOpen(false)}
      onSave={(choice) => {
        update((current) => setConsents(current, choice));
        sessionStorage.removeItem("ekonomka.afterRegister");
        setOpen(false);
        toast(t("consent.saved"));
      }}
    />
  );
}
