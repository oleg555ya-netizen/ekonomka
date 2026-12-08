import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";

type Interval = "month" | "year";

function checkoutInput(data: { interval: Interval; currency: string; promotionCodeId?: string; promoCode?: string }) {
  return {
    interval: data.interval === "year" ? "year" as const : "month" as const,
    currency: String(data.currency || "USD").slice(0, 8),
    promotionCodeId: data.promotionCodeId ? String(data.promotionCodeId).slice(0, 80) : undefined,
    promoCode: data.promoCode ? String(data.promoCode).slice(0, 40) : undefined,
  };
}

export const refreshSubscription = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    try {
      const { readSubscription } = await import("./billing.server");
      return await readSubscription(context.userId);
    } catch (error) {
      console.error("[billing] refresh", error);
      return { ok: false as const, error: "unavailable" as const };
    }
  });

export const createCheckout = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(checkoutInput)
  .handler(async ({ context, data }) => {
    try {
      const { startCheckout } = await import("./billing.server");
      return await startCheckout(context.userId, data);
    } catch (error) {
      console.error("[billing] checkout", error);
      return { ok: false as const, error: "unavailable" as const };
    }
  });

export const openBillingPortal = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    try {
      const { startPortal } = await import("./billing.server");
      return await startPortal(context.userId);
    } catch (error) {
      console.error("[billing] portal", error);
      return { ok: false as const, error: "unavailable" as const };
    }
  });

export const applyPromoCode = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((data: { code: string }) => ({ code: String(data.code || "").slice(0, 40) }))
  .handler(async ({ context, data }) => {
    try {
      const { redeemPromo } = await import("./billing.server");
      return await redeemPromo(context.userId, data.code);
    } catch (error) {
      console.error("[billing] promo", error);
      return { ok: false as const, error: "unavailable" as const };
    }
  });
