import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import type { AppState } from "./types";
import { upgradeState } from "./upgrade";

function parseState(raw: string | null | undefined): AppState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as AppState;
    if (!value || (value.version !== 2 && value.version !== 3) || !Array.isArray(value.products) || !value.settings) return null;
    return upgradeState(value);
  } catch {
    return null;
  }
}

export const loadState = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    try {
      const rows = await sql<{ state: string }>`
        select state from smartcart_docs where user_id = ${context.userId} limit 1
      `;
      return parseState(rows[0]?.state ?? null);
    } catch (error) {
      console.error("[ekonomka] loadState", error);
      return null;
    }
  });

export const saveState = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const json = JSON.stringify(input);
    if (!input || typeof input !== "object" || json.length > 1_800_000) throw new Error("That ledger is too large to save.");
    return json;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    try {
      await sql`
        insert into smartcart_docs (user_id, state, updated_at)
        values (${context.userId}, ${data}, now())
        on conflict (user_id) do update set state = excluded.state, updated_at = now()
      `;
      return { ok: true as const };
    } catch (error) {
      console.error("[ekonomka] saveState", error);
      return { ok: false as const };
    }
  });

export const deleteState = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    await sql`delete from smartcart_docs where user_id = ${context.userId}`;
    return { ok: true as const };
  });
