import type { SpendId } from "./types";

export type VoiceDraft = {
  kind: "income" | "refund" | "expense" | "item";
  amount: number | null;
  categoryId: SpendId | null;
  note: string;
  item: string;
};

const CATEGORY_WORDS: Partial<Record<SpendId, string[]>> = {
  groceries: ["grocery", "groceries", "food", "продукт", "їжа", "еда", "lebensmittel", "spożyw", "courses", "comida", "spesa", "potravin", "boodschappen"],
  utilities: ["utility", "utilities", "rent", "electric", "комун", "жкх", "nebenkosten", "rachunk", "factures", "servicios", "utenze", "služb", "energie"],
  transport: ["transport", "fuel", "gas", "uber", "транспорт", "бензин", "паливо", "tanken", "paliwo", "essence", "gasolina", "benzina", "doprava", "brandstof"],
  subscriptions: ["subscription", "netflix", "spotify", "підписк", "подписк", "abo", "abonament", "abonnement", "suscrip", "abbonamento", "předplat", "abonnement"],
  beauty: ["beauty", "salon", "красот", "красі", "kosmetik", "uroda", "beauté", "belleza", "bellezza", "krása", "schoonheid"],
  pets: ["pet", "dog", "cat", "улюблен", "питом", "tier", "zwierzę", "animal", "mascota", "animali", "mazlí", "huisdier"],
  health: ["health", "pharmacy", "doctor", "аптек", "здоров", "аптека", "gesundheit", "zdrowie", "santé", "salud", "salute", "zdraví", "apotheek"],
  clothing: ["clothing", "clothes", "shoes", "одяг", "одежд", "обув", "взутт", "kleidung", "schuhe", "ubrani", "but", "vêtement", "chaussure", "ropa", "zapato", "abbigliamento", "scarpe", "oblečení", "obuv", "kleding", "schoen"],
  personal: ["personal", "особист", "личн", "persönlich", "osobist", "personnel", "personal", "personale", "osobní", "persoonlijk"],
  gifts: ["gift", "present", "birthday", "подарун", "подар", "geschenk", "prezent", "cadeau", "regalo", "dárek", "cadeau"],
};

export function parseVoice(text: string): VoiceDraft {
  const lower = text.toLowerCase();
  const refund = /refund|return|поверн|возврат|erstatt|zwrot|rembours|reembolso|rimborso|vrác|teruggave|terugbet/.test(lower);
  const income = /income|salary|paycheck|зарплат|дохід|доход|gehalt|wynagrod|salaire|sueldo|stipendio|výplat|salaris/.test(lower);
  const amountMatch = lower.match(/(\d+(?:[.,]\d+)?)/);
  const raw = amountMatch ? Number(amountMatch[1]!.replace(",", ".")) : null;
  const amount = raw != null && Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null;
  let categoryId: SpendId | null = null;
  for (const [id, words] of Object.entries(CATEGORY_WORDS) as [SpendId, string[]][]) {
    if (words.some((word) => lower.includes(word))) categoryId = id;
  }
  const item = text.replace(/\d+(?:[.,]\d+)?/g, "").replace(/\s+/g, " ").trim();
  const kind = refund ? "refund" : income ? "income" : amount != null ? "expense" : "item";
  return { kind, amount: Number.isFinite(amount ?? NaN) ? amount : null, categoryId, note: text.trim(), item: item || text.trim() };
}

export function listenOnce(lang: string, onText: (text: string) => void, onEnd: () => void) {
  if (typeof window === "undefined") return null;
  const speech = window as Window & {
    SpeechRecognition?: new () => SpeechSession;
    webkitSpeechRecognition?: new () => SpeechSession;
  };
  const Ctor = speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
  if (!Ctor) return null;
  const session = new Ctor();
  session.lang = lang;
  session.interimResults = false;
  session.continuous = false;
  session.onresult = (event) => {
    const text = event.results[0]?.[0]?.transcript ?? "";
    if (text) onText(text);
  };
  session.onerror = () => onEnd();
  session.onend = () => onEnd();
  try {
    session.start();
  } catch {
    onEnd();
    return null;
  }
  return session;
}

type SpeechSession = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: () => void;
  onend: () => void;
};
