import type { AppState } from "./types";

export type CouponDraft = {
  code: string;
  discount: string;
  storeName: string;
  expiresAt: string;
  notes: string;
  codeKind?: ScanKind;
};

export const SCAN_FORMATS = ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"] as const;

export type ScanKind = "qr" | "barcode";

export type ScanHit = {
  text: string;
  kind: ScanKind;
  format: string;
};

export type ReceiptLine = {
  name: string;
  quantity: string;
  price: string;
  barcode: string;
};

export type ReceiptQr = {
  storeName: string;
  total: string;
  productCode: string;
  items: ReceiptLine[];
};

const EXTRA_STORES = [
  "Lidl", "Rewe", "Edeka", "Aldi", "Kaufland", "Penny", "Netto", "dm", "Rossmann",
  "Walmart", "Target", "Costco", "Kroger", "Billa", "Spar", "Auchan", "Carrefour",
  "Tesco", "Leclerc", "Mercadona", "Esselunga", "Jumbo", "Albert", "Biedronka",
];

const CODE_LABEL = /(?:promo(?:code)?|code|coupon|gutschein|aktionscode|kupon|купон|промокод|код)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{3,19})/i;

type DetectorInstance = { detect: (source: CanvasImageSource) => Promise<{ rawValue?: string; format?: string }[]> };
type DetectorCtor = new (opts?: { formats?: string[] }) => DetectorInstance;

function detector(): DetectorCtor | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector ?? null;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function isoDate(year: number, month: number, day: number) {
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return "";
  return `${year}-${pad(month)}-${pad(day)}`;
}

function findDate(text: string) {
  const iso = text.match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const local = text.match(/(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (!local) return "";
  const a = Number(local[1]);
  const b = Number(local[2]);
  const year = Number(local[3]);
  return isoDate(year, b, a);
}

function findDiscount(text: string) {
  const percent = text.match(/(\d+(?:[.,]\d+)?)\s*%/);
  if (percent) return `${percent[1]!.replace(",", ".")}%`;
  const money = text.match(/(\d+(?:[.,]\d+)?)\s*(€|eur|\$|usd|£|gbp)/i);
  if (money) {
    const sign = /€|eur/i.test(money[2]!) ? "€" : /£|gbp/i.test(money[2]!) ? "£" : "$";
    return `${money[1]!.replace(",", ".")} ${sign}`;
  }
  if (/1\s*\+\s*1|2\s*(?:für|for|za)\s*1/i.test(text)) return "1+1";
  return "";
}

function findCode(text: string) {
  const labeled = text.match(CODE_LABEL);
  if (labeled) return labeled[1]!.toUpperCase();
  const url = text.match(/[?&](?:code|promo|coupon)=([^&\s]+)/i);
  if (url) return decodeURIComponent(url[1]!).toUpperCase();
  const tokens = text.toUpperCase().match(/[A-Z0-9][A-Z0-9-]{4,19}/g) ?? [];
  const skip = new Set(["LIDL", "REWE", "EDEKA", "ALDI", "KAUFLAND", "WALMART", "TARGET", "COSTCO", "KROGER", "HTTPS", "HTTP"]);
  return tokens.find((token) => !skip.has(token) && !/^\d{4}$/.test(token) && !/^\d{8,14}$/.test(token)) ?? tokens[0] ?? "";
}

export function parseCouponText(raw: string, storeNames: string[]): CouponDraft {
  const text = raw.replace(/\s+/g, " ").trim();
  const known = [...storeNames, ...EXTRA_STORES];
  const lower = text.toLowerCase();
  const storeName = known.find((name) => name && lower.includes(name.toLowerCase())) ?? "";
  return {
    code: findCode(text),
    discount: findDiscount(text),
    storeName,
    expiresAt: findDate(text),
    notes: "",
  };
}

function hitFrom(text: string, format: string): ScanHit | null {
  const value = text.trim();
  if (!value) return null;
  const name = format.toLowerCase();
  return { text: value, kind: name === "qr_code" || name === "qr" ? "qr" : "barcode", format: name || "unknown" };
}

async function withZxing(source: HTMLImageElement | HTMLVideoElement): Promise<ScanHit | null> {
  const { BrowserMultiFormatReader, BarcodeFormat } = await import("@zxing/browser");
  const { DecodeHintType } = await import("@zxing/library");
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.ITF,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  const reader = new BrowserMultiFormatReader(hints);
  const result = source instanceof HTMLVideoElement
    ? await reader.decodeOnceFromVideoElement(source)
    : await reader.decodeFromImageElement(source);
  const format = BarcodeFormat[result.getBarcodeFormat()] ?? "";
  return hitFrom(result.getText(), format);
}

export async function detectCode(source: CanvasImageSource): Promise<ScanHit | null> {
  const Ctor = detector();
  if (Ctor) {
    try {
      const codes = await new Ctor({ formats: [...SCAN_FORMATS] }).detect(source);
      const code = codes.find((item) => item.rawValue);
      if (code?.rawValue) return hitFrom(code.rawValue, code.format ?? "");
    } catch {
      /* try the library decoder */
    }
  }
  if (source instanceof HTMLVideoElement || source instanceof HTMLImageElement) {
    try {
      return await withZxing(source);
    } catch {
      return null;
    }
  }
  return null;
}

export async function detectBarcode(source: CanvasImageSource): Promise<string> {
  return (await detectCode(source))?.text ?? "";
}

function textOf(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string") return value.trim();
  return "";
}

function recordOf(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function parseReceiptQr(raw: string): ReceiptQr | null {
  const text = raw.trim();
  if (!text || /^\d{8,14}$/.test(text)) return null;
  let data: Record<string, unknown> | null = null;
  if (text.startsWith("{") || text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text) as unknown;
      data = recordOf(parsed) ?? (Array.isArray(parsed) ? { items: parsed } : null);
    } catch {
      data = null;
    }
  }
  if (!data && /^https?:/i.test(text)) {
    try {
      data = Object.fromEntries(new URL(text).searchParams.entries());
    } catch {
      data = null;
    }
  }
  if (!data) {
    const store = text.match(/(?:store|shop|магазин|маркет)\s*[:-]\s*([^\n,;]+)/i);
    const total = text.match(/(?:total|sum|amount|итого|сума|suma)\s*[:-]\s*(\d+(?:[.,]\d+)?)/i);
    const code = text.match(/(?:ean|gtin|barcode|sku|штрихкод)\s*[:-]\s*(\d{8,14})/i);
    if (!store && !total && !code) return null;
    return {
      storeName: store?.[1]?.trim() ?? "",
      total: total?.[1]?.replace(",", ".") ?? "",
      productCode: code?.[1] ?? "",
      items: [],
    };
  }
  const productCode = textOf(data.barcode ?? data.ean ?? data.gtin ?? data.sku ?? data.productCode).replace(/\D/g, "");
  const rawItems = data.items ?? data.products ?? data.lines ?? data.positions;
  const items = Array.isArray(rawItems)
    ? rawItems.flatMap((item) => {
        const row = recordOf(item);
        if (!row) return [];
        const name = textOf(row.name ?? row.title ?? row.product);
        if (!name) return [];
        return [{
          name,
          quantity: textOf(row.qty ?? row.quantity ?? row.count) || "1",
          price: textOf(row.price ?? row.paid ?? row.amount).replace(",", "."),
          barcode: textOf(row.barcode ?? row.ean ?? row.gtin).replace(/\s/g, ""),
        }];
      })
    : [];
  const receipt: ReceiptQr = {
    storeName: textOf(data.store ?? data.shop ?? data.merchant ?? data.storeName),
    total: textOf(data.total ?? data.sum ?? data.amount ?? data.grandTotal).replace(",", "."),
    productCode: /^\d{8,14}$/.test(productCode) ? productCode : "",
    items,
  };
  if (!receipt.storeName && !receipt.total && !receipt.productCode && receipt.items.length === 0) return null;
  return receipt;
}

export async function detectCodeFile(file: Blob): Promise<ScanHit | null> {
  const bitmap = await createImageBitmap(file);
  const fromDetector = await detectCode(bitmap);
  bitmap.close?.();
  if (fromDetector) return fromDetector;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await detectCode(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function detectBarcodeFile(file: Blob): Promise<string> {
  return (await detectCodeFile(file))?.text ?? "";
}

export async function readCouponImage(file: Blob, storeNames: string[]): Promise<CouponDraft | null> {
  const hit = await detectCodeFile(file);
  if (hit) {
    const draft = parseCouponText(hit.text, storeNames);
    if (!draft.code) draft.code = hit.text.trim();
    draft.codeKind = hit.kind;
    return draft;
  }
  try {
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng+rus");
    const result = await worker.recognize(file);
    await worker.terminate();
    const text = result.data.text?.trim() ?? "";
    if (!text) return null;
    const draft = parseCouponText(text, storeNames);
    if (!draft.code && !draft.discount && !draft.storeName) return null;
    return draft;
  } catch {
    return null;
  }
}

export function matchStoreId(state: AppState, storeName: string) {
  const key = storeName.trim().toLowerCase();
  if (!key) return null;
  return state.stores.find((store) => store.name.trim().toLowerCase() === key)?.id ?? null;
}
