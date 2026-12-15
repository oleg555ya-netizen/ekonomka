import type { AppState, CustomCategory, SpendId, Tone } from "./types";
import { CORE_SPEND, MORE_SPEND, SPEND_IDS } from "./types";

const KNOWN = new Set<string>(SPEND_IDS);

const LEGACY: Record<string, SpendId> = {
  pantry: "groceries",
  produce: "groceries",
  dairy: "groceries",
  meat: "groceries",
  fish: "groceries",
  bakery: "groceries",
  canned: "groceries",
  snacks: "groceries",
  frozen: "groceries",
  drinks: "groceries",
  diet: "groceries",
  groceries: "groceries",
  home: "household",
  paper: "household",
  housewares: "household",
  household: "household",
  pet: "pets",
  pets: "pets",
  care: "beauty",
  beauty: "beauty",
  pharmacy: "health",
  health: "health",
  auto: "transport",
  transport: "transport",
  utilities: "utilities",
  subscriptions: "subscriptions",
  clothing: "clothing",
  personal: "personal",
  other: "personal",
  gifts: "gifts",
  family: "kids",
  sport: "sport",
  kids: "kids",
  electronics: "electronics",
  dining: "dining",
  coffee: "coffee",
  leisure: "leisure",
  travel: "travel",
  garden: "garden",
  repair: "repair",
  finance: "finance",
  debt: "debt",
  savings: "savings",
  support: "support",
  work: "work",
};

export const CATEGORY_ICONS = ["basket", "spray", "paw", "spark", "heart", "car", "house", "phone", "shirt", "dots", "dumbbell", "backpack", "laptop", "utensils", "coffee", "palette", "gift", "plane", "flower", "hammer", "landmark", "card", "piggy", "hands", "briefcase"] as const;

export const CATEGORY_TONES: Tone[] = ["teal", "navy", "persimmon", "sand", "mist"];

/** Maps a stored category onto the shared catalog. Returns and deposits stay themselves. */
export function catalogCategory(raw?: string | null): string {
  if (!raw) return "groceries";
  if (raw === "return" || raw === "deposit") return raw;
  if (raw.startsWith("c_")) return raw;
  return LEGACY[raw] ?? (KNOWN.has(raw) ? raw : "personal");
}

export function isCustomCategory(id: string) {
  return id.startsWith("c_");
}

export function customCategories(state: AppState): CustomCategory[] {
  return state.settings.customCategories ?? [];
}

const ICON_BY_SPEND = Object.fromEntries(SPEND_IDS.map((id, index) => [id, CATEGORY_ICONS[index]])) as Record<string, string>;

/** Icon name for a catalog or custom category. Unknown and empty icons fall back to the dots mark. */
export function categoryIconName(id: string, custom?: CustomCategory[]) {
  const saved = custom?.find((item) => item.id === id);
  if (saved) return (CATEGORY_ICONS as readonly string[]).includes(saved.icon) ? saved.icon : "dots";
  return ICON_BY_SPEND[id] ?? "dots";
}

export function categoryName(state: AppState, id: string, t: (key: string) => string) {
  const saved = customCategories(state).find((item) => item.id === id);
  if (saved?.name) return saved.name;
  const key = `cat.${id}`;
  const label = t(key);
  if (label !== key) return label;
  const spend = t(`spend.${id}`);
  if (spend !== `spend.${id}`) return spend;
  return t("cat.personal");
}

export function usedCategoryIds(state: AppState) {
  const ids = new Set<string>();
  for (const id of SPEND_IDS) ids.add(id);
  for (const item of customCategories(state)) ids.add(item.id);
  for (const item of state.list) {
    if (item.categoryId && isCustomCategory(item.categoryId)) ids.add(item.categoryId);
  }
  for (const entry of state.ledger ?? []) {
    if (entry.categoryId && isCustomCategory(entry.categoryId)) ids.add(entry.categoryId);
  }
  for (const product of state.products) {
    const id = catalogCategory(product.categoryId);
    if (isCustomCategory(id)) ids.add(id);
  }
  return [...CORE_SPEND, ...MORE_SPEND.filter((id) => ids.has(id)), ...[...ids].filter(isCustomCategory)];
}

export { CORE_SPEND, MORE_SPEND };
