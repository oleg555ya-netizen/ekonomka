import type { AppState, Forecast, PurchasePoint, StockStatus } from "./types";

const DAY = 86_400_000;

function weightedMedian(samples: { value: number; weight: number }[]) {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((sum, sample) => sum + sample.weight, 0);
  let acc = 0;
  for (const sample of sorted) {
    acc += sample.weight;
    if (acc >= total / 2) return sample.value;
  }
  return sorted[sorted.length - 1]?.value ?? 0;
}

function statusFor(ratio: number, lowThreshold: number): StockStatus {
  if (ratio < lowThreshold) return "in_stock";
  if (ratio < 0.95) return "running_low";
  return "empty";
}

export function purchasesOf(state: AppState, productId: string): PurchasePoint[] {
  const points: PurchasePoint[] = [];
  for (const receipt of state.receipts) {
    for (const item of receipt.items) {
      if (item.productId !== productId) continue;
      points.push({
        at: new Date(receipt.purchasedAt).getTime(),
        qty: item.quantity,
        unit: item.unit,
        paidUnit: item.paidUnit,
        regularUnit: item.regularUnit,
        storeId: receipt.storeId,
        receiptId: receipt.id,
        promo: item.promo,
        currency: receipt.currency,
        baseCurrency: receipt.baseCurrency,
        rate: receipt.exchangeRateToBase,
      });
    }
  }
  points.sort((a, b) => a.at - b.at);
  return points;
}

export function forecastProduct(args: {
  purchases: PurchasePoint[];
  now: number;
  defaultCycleDays: number;
  cycleBias: number;
  depletedAt: string | null;
  lowThreshold: number;
  tracked: boolean;
}): Forecast {
  const purchases = args.purchases;
  const count = purchases.length;
  const base: Forecast = {
    status: "insufficient",
    ratio: 0,
    cyclePerUnit: args.defaultCycleDays,
    lifeDays: 0,
    elapsedDays: 0,
    daysLeft: 0,
    purchaseCount: count,
    coldStart: count < 2,
  };
  if (!args.tracked) return { ...base, status: "untracked" };
  if (count === 0) return base;

  const last = purchases[count - 1]!;
  const elapsedDays = Math.max(0, (args.now - last.at) / DAY);
  let cyclePerUnit = args.defaultCycleDays;

  if (count >= 2) {
    const intervals: { value: number; weight: number }[] = [];
    for (let i = 0; i < count - 1; i++) {
      const current = purchases[i]!;
      const next = purchases[i + 1]!;
      const days = Math.max(0.25, (next.at - current.at) / DAY);
      intervals.push({ value: days / Math.max(current.qty, 0.001), weight: 1 });
    }
    const window = intervals.slice(-5);
    const weighted = window.map((sample, index) => ({ ...sample, weight: index + 1 }));
    cyclePerUnit = weightedMedian(weighted);
  }

  const bias = Number.isFinite(args.cycleBias) && args.cycleBias > 0 ? args.cycleBias : 1;
  const lifeDays = Math.max(0.5, cyclePerUnit * Math.max(last.qty, 0.001) * bias);
  let ratio = lifeDays > 0 ? elapsedDays / lifeDays : 1;
  let status = statusFor(ratio, args.lowThreshold);
  let daysLeft = Math.round(lifeDays - elapsedDays);

  if (args.depletedAt) {
    const depleted = new Date(args.depletedAt).getTime();
    if (Number.isFinite(depleted) && depleted >= last.at) {
      status = "empty";
      ratio = Math.max(ratio, 1);
      daysLeft = 0;
    }
  }

  return {
    status,
    ratio,
    cyclePerUnit,
    lifeDays,
    elapsedDays,
    daysLeft,
    purchaseCount: count,
    coldStart: count < 2,
  };
}

export function forecastFor(state: AppState, productId: string, now: number): Forecast | null {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return null;
  const category = state.categories.find((item) => item.id === product.categoryId);
  return forecastProduct({
    purchases: purchasesOf(state, productId),
    now,
    defaultCycleDays: category?.defaultCycleDays ?? 14,
    cycleBias: product.cycleBias,
    depletedAt: product.depletedAt,
    lowThreshold: state.settings.lowThreshold,
    tracked: product.tracked,
  });
}
