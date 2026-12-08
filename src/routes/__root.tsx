import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { Toaster } from "sonner";
import { CartProvider } from "@/lib/ekonomka/context";
import { Shell } from "@/components/ekonomka/shell";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Ekonomka" },
      { name: "description", content: "Smart grocery budget, pantry forecasts, loyalty cards, and deals near you." },
      { name: "theme-color", content: "#f6f1e7" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,560;9..144,680&family=Nunito:wght@400;600;700;800&display=swap",
      },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="bg-stage text-ink antialiased">
        <PreviewHostBridge />
        <AuthProvider>
          <CartProvider>
            <Shell>
              <Outlet />
            </Shell>
            <Toaster
              position="top-center"
              toastOptions={{
                style: {
                  background: "var(--color-card)",
                  color: "var(--color-ink)",
                  border: "1px solid var(--color-line)",
                  fontFamily: "var(--font-sans)",
                },
              }}
            />
          </CartProvider>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
