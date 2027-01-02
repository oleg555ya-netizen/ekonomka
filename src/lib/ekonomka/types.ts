import type { Unit, Measure } from "./units";

export type { Unit, Measure } from "./units";
export { SHOP_UNITS } from "./units";

export const APP_VERSION = 2 as const;

export type RegionCode = "UA" | "EU" | "US" | "CA";
export type CurrencyCode =
  | "USD"
  | "EUR"
  | "UAH"
  | "CAD"
  | "PLN"
  | "GBP"
  | "CZK"
  | "SEK"
  | "DKK"
  | "NOK"
  | "HUF"
  | "RON"
  | "BGN"
  | "CHF"
  | "RSD"
  | "ISK"
  | "BAM"
  | "ALL"
  | "MKD"
  | "MDL";
export type UnitSystem = "METRIC" | "IMPERIAL";
export type SubscriptionTier = "FREE" | "PRO";
export type Tone = "navy" | "teal" | "persimmon" | "sand" | "mist";
export type StoreCategory = "grocery" | "drugstore" | "home" | "online" | "bakery" | "market" | "other";
export type BarcodeFormat = "EAN13" | "EAN8" | "CODE128" | "CODE39" | "QR" | "AZTEC" | "PDF417";
export type PayNetwork = "VISA" | "MASTERCARD" | "AMEX" | "INTERAC" | "OTHER";
export type ListReason = "manual" | "prediction" | "discount";
export type ListParty = "home" | "wife" | "mom";
export type ListStop = "shop" | "fuel" | "barber" | "cafe" | "other";
export type StockStatus = "in_stock" | "running_low" | "empty" | "insufficient" | "untracked";
export type DistanceUnit = "auto" | "km" | "m" | "mi" | "yd";
export type SpendId =
  | "groceries"
  | "household"
  | "pets"
  | "beauty"
  | "health"
  | "transport"
  | "utilities"
  | "subscriptions"
  | "clothing"
  | "personal"
  | "sport"
  | "kids"
  | "electronics"
  | "dining"
  | "coffee"
  | "leisure"
  | "gifts"
  | "travel"
  | "garden"
  | "repair"
  | "finance"
  | "debt"
  | "savings"
  | "support"
  | "work";
export type LedgerType = "INCOME" | "REFUND" | "EXPENSE";
export type RecurringKind = "rent" | "utilities" | "loan" | "insurance" | "subscription" | "custom";
export type RecurringInterval = "once" | "monthly" | "quarterly" | "yearly" | "custom_days" | "custom";
export type RecurringCustomMode = "days" | "range";
export type RecurringStatus = "active" | "paused" | "archived";
export type RecurringFactStatus = "paid" | "skipped" | "postponed";

export const CORE_SPEND: SpendId[] = ["groceries", "household", "pets", "beauty", "health", "transport", "utilities", "subscriptions", "clothing", "personal"];
export const MORE_SPEND: SpendId[] = ["sport", "kids", "electronics", "dining", "coffee", "leisure", "gifts", "travel", "garden", "repair", "finance", "debt", "savings", "support", "work"];
export const SPEND_IDS: SpendId[] = [...CORE_SPEND, ...MORE_SPEND];

export const HIDEABLE_SPEND: SpendId[] = ["personal", "gifts"];

export const SPEND_SUBS: { id: string; parentId: SpendId }[] = [
  { id: "groceries.fresh", parentId: "groceries" },
  { id: "groceries.pantry", parentId: "groceries" },
  { id: "utilities.electric", parentId: "utilities" },
  { id: "utilities.internet", parentId: "utilities" },
  { id: "transport.fuel", parentId: "transport" },
  { id: "transport.transit", parentId: "transport" },
  { id: "subscriptions.streaming", parentId: "subscriptions" },
  { id: "subscriptions.software", parentId: "subscriptions" },
  { id: "beauty.skin", parentId: "beauty" },
  { id: "beauty.hair", parentId: "beauty" },
  { id: "pets.food", parentId: "pets" },
  { id: "pets.care", parentId: "pets" },
  { id: "health.pharmacy", parentId: "health" },
  { id: "health.clinic", parentId: "health" },
  { id: "personal.cash", parentId: "personal" },
  { id: "personal.other", parentId: "personal" },
  { id: "gifts.presents", parentId: "gifts" },
  { id: "gifts.events", parentId: "gifts" },
];

export type Allocation = { target: string; amount: number };

export type LedgerEntry = {
  id: string;
  entryType: LedgerType;
  netAmount: number;
  taxReservedAmount: number;
  categoryId: string | null;
  subcategoryId: string | null;
  note: string;
  createdAt: string;
  allocations: Allocation[];
  hiddenFromHousehold: boolean;
};

export type LatLng = { lat: number; lng: number };

export type LocationSource = "gps" | "manual" | "region";

export type LastFix = {
  lat: number;
  lng: number;
  accuracy: number | null;
  source: LocationSource;
  country: string;
  placeName?: string;
  at: string;
};

export type CustomCategory = {
  id: string;
  name: string;
  icon: string;
  tone: Tone;
};

export type Settings = {
  language: string;
  /** True after the person picks a language. Absent means the saved value stands, but it was not an explicit pick. */
  languageSet?: boolean;
  region: RegionCode;
  country: string;
  /** True after the person picks a country. */
  regionSet?: boolean;
  currency: CurrencyCode;
  /** True after the person picks a currency. False means a country default may still replace it. */
  currencyChosen?: boolean;
  unitSystem: UnitSystem;
  budgetStartDay: number;
  budgetSpan: 1 | 3 | 6 | 12 | "custom";
  budgetAnchor: string | null;
  budgetRangeEnd: string | null;
  monthlyBudget: number;
  rolloverEnabled: boolean;
  rolloverIn: number;
  rolloverPending: boolean;
  rolloverOffer: number;
  subscriptionTier: SubscriptionTier;
  searchRadiusKm: number;
  radiusMeters: number;
  distanceUnit: DistanceUnit;
  closedNetSavingsAmount: number;
  lastSettledPeriodStart: string;
  spendVisible: Record<string, boolean>;
  customCategories: CustomCategory[];
  householdView: boolean;
  anchor: LatLng | null;
  lastFix: LastFix | null;
  placeName: string;
  postalCode: string;
  notify: boolean;
  lowThreshold: number;
  onboarded: boolean;
  fresh: boolean;
  householdId: string;
  householdName: string;
  privacyConsentAccepted: boolean;
  privacyConsentVersion: string;
  privacyConsentTimestamp: string | null;
  consentGeo: boolean;
  consentGeoAt: string | null;
  consentCookies: boolean;
  consentCookiesAt: string | null;
  consentData: boolean;
  consentDataAt: string | null;
  consents: {
    version: 1;
    location: boolean;
    storageAndCookies: boolean;
    dataProcessing: boolean;
    updatedAt: string | null;
    source: "onboarding" | "settings" | "import" | null;
  };
  subscriptionInterval: "month" | "year" | null;
  subscriptionPeriodEnd: string | null;
  subscriptionStatus: "none" | "active" | "trialing" | "canceled" | "past_due";
  ocrScans: number;
  ocrPeriodKey: string;
  testTier: "auto" | "free" | "pro";
};

export type Category = {
  id: string;
  name: string;
  icon: string;
  defaultCycleDays: number;
};

export type Store = {
  id: string;
  name: string;
  region: RegionCode | null;
  country: string | null;
  tone: Tone;
  preferred: boolean;
  system: boolean;
  category: StoreCategory;
  address?: string;
  lat?: number;
  lng?: number;
};

export type Product = {
  id: string;
  name: string;
  normalizedName: string;
  brand?: string;
  barcode?: string;
  categoryId: string;
  unit: Unit;
  measure: Measure;
  unitVolume: number;
  tracked: boolean;
  cycleBias: number;
  depletedAt: string | null;
  /** Hidden from Home «Заканчивается» until the next restock cycle. */
  lowHiddenAt?: string | null;
  /** Hidden from «Заканчивается» until this time. Does not change fact or free money. */
  lowPostponedUntil?: string | null;
  /** Removed from the stock list. Receipts stay, so paid fact does not change. */
  stockRemoved?: boolean;
  catalogId?: string;
};

export type ReceiptItem = {
  id: string;
  productId: string;
  quantity: number;
  unit?: Unit;
  unitVolume: number;
  regularUnit: number | null;
  paidUnit: number;
  saved: number;
  promo: boolean;
  party?: ListParty;
};

export type Receipt = {
  id: string;
  storeId: string;
  bankCardId: string | null;
  purchasedAt: string;
  currency: CurrencyCode;
  baseCurrency: CurrencyCode;
  exchangeRateToBase: number;
  taxAmount: number;
  items: ReceiptItem[];
};

export type ListItem = {
  id: string;
  productId?: string;
  customName?: string;
  quantity: number;
  paidUnit: number;
  priceUnset?: boolean;
  regularUnit: number | null;
  targetStoreId?: string;
  categoryId?: string;
  /** Name of a custom category, so another family device can show it. */
  categoryLabel?: string;
  unit?: Unit;
  catalogId?: string;
  /** A chosen variety, kept apart from the main line of the same product. */
  separate?: boolean;
  /** Left on the plan, but not counted in the budget until put back. */
  held?: boolean;
  /** Still on the plan, but left out of this payment. */
  leaveOut?: boolean;
  inCart: boolean;
  checked: boolean;
  reason: ListReason;
  party?: ListParty;
  stop?: ListStop;
};

export type LoyaltyCard = {
  id: string;
  storeId: string | null;
  customStoreName: string | null;
  number: string;
  format: BarcodeFormat;
  tone: Tone;
  notes: string;
  createdAt: string;
};

export type BankCard = {
  id: string;
  alias: string;
  bankName: string;
  lastFour: string;
  network: PayNetwork;
  currency: CurrencyCode;
  tone: Tone;
  createdAt: string;
};

export type Coupon = {
  id: string;
  storeId: string | null;
  storeName: string;
  code: string;
  discount: string;
  expiresAt: string | null;
  notes: string;
  used: boolean;
  createdAt: string;
  codeKind?: "qr" | "barcode";
};

export type AppState = {
  version: typeof APP_VERSION;
  settings: Settings;
  categories: Category[];
  stores: Store[];
  products: Product[];
  receipts: Receipt[];
  list: ListItem[];
  loyaltyCards: LoyaltyCard[];
  bankCards: BankCard[];
  ledger: LedgerEntry[];
  coupons: Coupon[];
  recurringPayments: RecurringPayment[];
  recurringFacts: RecurringFact[];
  billCategories: BillCategory[];
  plannedSpends: PlannedSpend[];
  actualIncomes: ActualIncome[];
  expectedIncomes: ExpectedIncome[];
};

export type IncomeBudgetLink = "none" | "allocated";

export type ActualIncome = {
  id: string;
  amountMinor: number;
  currency: CurrencyCode;
  dateKey: string;
  categoryId: string;
  customCategory: string | null;
  source: string;
  note: string;
  budgetLink: IncomeBudgetLink;
  createdAt: string;
  updatedAt: string;
};

export type ExpectedIncome = {
  id: string;
  amountMinor: number;
  currency: CurrencyCode;
  monthKey: string;
  dayHint: number | null;
  categoryId: string;
  customCategory: string | null;
  source: string;
  note: string;
  budgetLink: IncomeBudgetLink;
  realized: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BillCategory = {
  id: string;
  name: string;
  hidden: boolean;
};

export type PlannedSpendStatus = "planned" | "paid";

export type RepeatInterval = "none" | "monthly" | "quarterly" | "yearly";

export type PlannedSpendInstance = {
  dateKey: string;
  status: "paid" | "skipped";
  paidAmountMinor: number | null;
  paidAt: string | null;
  autoDebited?: boolean;
  receiptId?: string | null;
};

export type PlannedSpend = {
  id: string;
  title: string;
  /** Null means the amount is still unknown and must not enter the budget as 0. */
  amountMinor: number | null;
  currency: CurrencyCode;
  /** Anchor date: the first or nearest payment. */
  dateKey: string;
  status: PlannedSpendStatus;
  paidAmountMinor: number | null;
  paidAt: string | null;
  createdAt: string;
  categoryId?: string;
  autoDebit?: boolean;
  autoPay?: boolean;
  autoDebited?: boolean;
  needsCheck?: boolean;
  receiptId?: string | null;
  repeatInterval?: RepeatInterval;
  nextDueDate?: string;
  instances?: PlannedSpendInstance[];
};

export type RecurringPayment = {
  id: string;
  title: string;
  kind: RecurringKind;
  amountMinor: number;
  isVariableAmount: boolean;
  /** Optional forecast for a variable bill. Never treated as a paid fact. */
  estimateMinor: number | null;
  currency: CurrencyCode;
  interval: RecurringInterval;
  dayOfMonth: number;
  anchorDate: string;
  intervalDays: number;
  customMode: RecurringCustomMode | null;
  customKindId: string | null;
  kindLabel: string | null;
  walletCardId: string | null;
  bankId: string | null;
  remindDaysBefore: number;
  checkBeforeCharge: boolean;
  remainingPayments: number | null;
  endDate: string | null;
  status: RecurringStatus;
  createdAt: string;
};

export type RecurringFact = {
  id: string;
  paymentId: string;
  periodKey: string;
  amountMinor: number;
  currency: CurrencyCode;
  paidAt: string;
  status: RecurringFactStatus;
  postponedTo: string | null;
};

export type Forecast = {
  status: StockStatus;
  ratio: number;
  cyclePerUnit: number;
  lifeDays: number;
  elapsedDays: number;
  daysLeft: number;
  purchaseCount: number;
  coldStart: boolean;
};

export type PurchasePoint = {
  at: number;
  qty: number;
  unit?: Unit;
  paidUnit: number;
  regularUnit: number | null;
  storeId: string;
  receiptId: string;
  promo: boolean;
  currency: CurrencyCode;
  baseCurrency: CurrencyCode;
  rate: number;
};

export type Deal = {
  id: string;
  storeId: string;
  productId: string;
  title: string;
  regular: number;
  promo: number;
  currency: CurrencyCode;
  sponsored: boolean;
  affiliateUrl: string | null;
  validFrom: string;
  validTo: string;
  offerVolume: number | null;
};

export type SetupDraft = {
  language: string;
  region: RegionCode;
  country: string;
  currency: CurrencyCode;
  unitSystem: UnitSystem;
  budget: number;
  startDay: number;
  preferredIds: string[];
  anchor: LatLng | null;
  placeName: string;
  radiusKm: number;
};
