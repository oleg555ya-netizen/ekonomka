import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { setCartPane } from "@/lib/ekonomka/nav";

export const Route = createFileRoute("/deals")({ component: DealsRedirect });

function DealsRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    setCartPane("deals");
    void navigate({ to: "/list", replace: true });
  }, [navigate]);
  return null;
}
