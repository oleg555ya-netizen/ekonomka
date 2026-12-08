import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { WalletView } from "@/components/ekonomka/wallet-view";

export const Route = createFileRoute("/pantry")({
  component: function PantryRoute() {
    const path = useRouterState({ select: (router) => router.location.pathname });
    if (path !== "/pantry") return <Outlet />;
    return <WalletView />;
  },
});
