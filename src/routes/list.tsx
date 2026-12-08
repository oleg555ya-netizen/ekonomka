import { createFileRoute } from "@tanstack/react-router";
import { ListView } from "@/components/ekonomka/list-view";

export const Route = createFileRoute("/list")({ component: ListView });
