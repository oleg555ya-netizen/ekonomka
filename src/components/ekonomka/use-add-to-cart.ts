import { toast } from "sonner";
import { useCart } from "@/lib/ekonomka/context";
import { useT } from "@/lib/ekonomka/i18n";
import { addToCart, type AddToCartInput } from "@/lib/ekonomka/mutate";
import { buzz } from "./ui";

export function useAddToCart() {
  const { state, update, replace } = useCart();
  const t = useT();
  return (input: AddToCartInput, message?: string) => {
    const before = state;
    update((current) => addToCart(current, input));
    buzz();
    toast(message ?? t("home.added"), {
      action: { label: t("home.undo"), onClick: () => replace(before) },
    });
  };
}
