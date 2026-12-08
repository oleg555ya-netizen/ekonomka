import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/webhooks/stripe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { handleStripeWebhook } = await import("@/lib/ekonomka/billing.server");
          return await handleStripeWebhook(request);
        } catch (error) {
          console.error("[billing] webhook", error);
          return Response.json({ ok: false, error: "unavailable" });
        }
      },
    },
  },
});
