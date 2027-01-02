import { catalogCategory } from "./categories";

function normalizeName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

const RULES_KEY = "ekonomka.spendCategoryRules.v1";

const HINTS: [string, string[]][] = [
  ["household", ["мыло", "порошок", "soap", "detergent", "средство для посуды", "бытовая химия"]],
  ["transport", ["сто", "замена масла", "автосервис", "шиномонтаж", "бензин", "заправка"]],
  ["utilities", ["аренда", "коммуналка", "электричество", "интернет", "квартплата"]],
  ["health", ["аптека", "лекарство", "врач", "стоматолог"]],
  ["pets", ["корм", "ветеринар"]],
  ["subscriptions", ["подписка", "netflix", "spotify"]],
  ["groceries", ["молоко", "хлеб", "яйца", "продукты"]],
];

function tokens(value: string) {
  return normalizeName(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function hasPhrase(title: string, phrase: string) {
  const hay = ` ${tokens(title).join(" ")} `;
  const needle = ` ${tokens(phrase).join(" ")} `;
  return needle.trim().length > 0 && hay.includes(needle);
}

export function readSpendCategoryRules(): Record<string, string> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(RULES_KEY) ?? "{}") as unknown;
    if (!raw || typeof raw !== "object") return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value === "string" && key.trim()) out[normalizeName(key)] = catalogCategory(value);
    }
    return out;
  } catch {
    return {};
  }
}

export function rememberSpendCategory(title: string, categoryId: string) {
  const key = normalizeName(title);
  if (!key || typeof localStorage === "undefined") return;
  const next = { ...readSpendCategoryRules(), [key]: catalogCategory(categoryId) };
  localStorage.setItem(RULES_KEY, JSON.stringify(next));
}

/** Saved manual rules win over the keyword dictionary. */
export function suggestSpendCategory(title: string, rules: Record<string, string> = readSpendCategoryRules()) {
  const key = normalizeName(title);
  if (!key) return null;
  if (rules[key]) return rules[key];
  const saved = Object.entries(rules)
    .filter(([phrase]) => hasPhrase(title, phrase))
    .sort((left, right) => right[0].length - left[0].length)[0];
  if (saved) return saved[1];
  for (const [categoryId, hints] of HINTS) {
    if (hints.some((hint) => hasPhrase(title, hint))) return categoryId;
  }
  return null;
}
