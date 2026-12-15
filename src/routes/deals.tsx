import { createFileRoute } from "@tanstack/react-router";
import { DealsView } from "@/components/ekonomka/deals-view";

export const Route = createFileRoute("/deals")({ component: DealsView });
