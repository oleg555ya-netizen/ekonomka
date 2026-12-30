import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";

export type PurchasePrefill = {
  barcode?: string;
  productId?: string;
  name?: string;
  storeName?: string;
  lines?: { name: string; quantity: string; paid: string; barcode?: string }[];
};

export type Sheet =
  | { id: "menu" }
  | { id: "plan" }
  | { id: "purchase"; prefill?: PurchasePrefill }
  | { id: "scan" }
  | { id: "loyalty" }
  | { id: "bank" }
  | { id: "card"; cardId: string }
  | { id: "budget" }
  | { id: "currency" }
  | { id: "calendar" }
  | { id: "store" }
  | { id: "checkout" }
  | { id: "pro" }
  | { id: "money" }
  | { id: "bill"; date?: string }
  | { id: "day"; date: string }
  | { id: "spend"; date: string; spendId?: string }
  | null;

type OpenSheet = Exclude<Sheet, null>;

type Api = {
  sheet: Sheet;
  open: (sheet: OpenSheet) => void;
  close: () => void;
};

const SheetContext = createContext<Api | null>(null);

export function SheetProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<OpenSheet[]>([]);
  const depth = useRef(0);
  const skip = useRef(0);
  const path = useRouterState({ select: (router) => router.location.pathname });
  const pathRef = useRef(path);
  const sheet = stack[stack.length - 1] ?? null;

  useEffect(() => {
    const onPop = () => {
      if (skip.current > 0) {
        skip.current -= 1;
        return;
      }
      if (depth.current <= 0) return;
      depth.current -= 1;
      setStack((current) => current.slice(0, -1));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (pathRef.current === path) return;
    pathRef.current = path;
    depth.current = 0;
    setStack([]);
  }, [path]);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);

  function open(next: OpenSheet) {
    let pushed = false;
    setStack((current) => {
      const top = current[current.length - 1];
      if (top && JSON.stringify(top) === JSON.stringify(next)) return current;
      pushed = true;
      return [...current, next];
    });
    if (!pushed) return;
    window.history.pushState({ ...(window.history.state ?? {}), ekSheet: 1 }, "");
    depth.current += 1;
  }

  function close() {
    setStack((current) => (current.length ? current.slice(0, -1) : current));
    if (depth.current > 0) {
      depth.current -= 1;
      skip.current += 1;
      window.history.back();
    }
  }

  return <SheetContext.Provider value={{ sheet, open, close }}>{children}</SheetContext.Provider>;
}

export function useSheet() {
  const value = useContext(SheetContext);
  if (!value) throw new Error("Missing sheet provider");
  return value;
}

export function useOverlayHistory(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    let alive = true;
    window.history.pushState({ ...(window.history.state ?? {}), ekOverlay: 1 }, "");
    const onPop = () => {
      alive = false;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (alive) {
        alive = false;
        window.history.back();
      }
    };
  }, [open]);
}
