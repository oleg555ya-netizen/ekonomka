import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/more")({
  component: () => <Navigate to="/settings" />,
});
