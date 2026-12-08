import { createFileRoute } from "@tanstack/react-router";
import { HomeView } from "@/components/ekonomka/home-view";

export const Route = createFileRoute("/")({ component: HomeView });
