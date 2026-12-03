export const LANGUAGES = [
  { code: 'ru', label: 'Русский', flag: '🇷🇺' },
  { code: 'uk', label: 'Українська', flag: '🇺🇦' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { code: 'pl', label: 'Polski', flag: '🇵🇱' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
  { code: 'cs', label: 'Čeština', flag: '🇨🇿' },
  { code: 'nl', label: 'Nederlands', flag: '🇳🇱' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const REGIONS = [
  { code: 'UA', label: 'Украина', currency: 'UAH', caption: 'АТБ, Сільпо, Фора и другие' },
  { code: 'EU', label: 'Европа', currency: 'EUR', caption: 'Lidl, Aldi, Biedronka и другие' },
  { code: 'RU', label: 'Россия', currency: 'RUB', caption: 'Пятёрочка, Магнит, Лента и другие' },
  { code: 'US', label: 'США', currency: 'USD', caption: 'Walmart, Target, Costco и другие' },
  { code: 'CA', label: 'Канада', currency: 'CAD', caption: 'Loblaws, Metro, Sobeys и другие' },
] as const;

export type RegionCode = (typeof REGIONS)[number]['code'];

export const EU_COUNTRIES = ['Германия', 'Польша', 'Франция', 'Испания', 'Италия', 'Другая'] as const;

export const CURRENCIES = ['UAH', 'EUR', 'USD', 'CAD', 'PLN', 'GBP', 'RUB'] as const;

export const STORES_BY_REGION: Record<RegionCode, string[]> = {
  UA: ['АТБ', 'Сільпо', 'Новус', 'Фора', 'Варус', 'Ашан', 'Розетка', 'Епіцентр', 'EVA', 'Watsons'],
  EU: ['Lidl', 'Aldi', 'Rewe', 'Edeka', 'Kaufland', 'dm', 'Rossmann', 'Biedronka', 'Żabka', 'Carrefour'],
  RU: ['Пятёрочка', 'Магнит', 'Перекрёсток', 'Лента', 'ВкусВилл', 'Дикси', 'Ашан', "О'КЕЙ", 'Магнит Косметик'],
  US: ['Walmart', 'Target', 'Costco', 'Kroger', 'Aldi', "Trader Joe's", 'Whole Foods', 'CVS', 'Walgreens'],
  CA: ['Loblaws', 'No Frills', 'Superstore', 'Metro', 'Sobeys', 'Walmart Canada', 'Costco Canada', 'Shoppers', 'FreshCo', 'Dollarama'],
};

export function regionByCode(code: RegionCode) {
  return REGIONS.find((region) => region.code === code) ?? REGIONS[0];
}
