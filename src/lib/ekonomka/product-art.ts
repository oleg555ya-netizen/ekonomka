export const PRODUCT_ART_KEYS = [
  "eggs", "cereal", "apples", "banana", "melon", "milk", "yogurt", "cheese", "butter", "bread", "croissant",
  "potato", "carrot", "onion", "tomato", "cucumber", "cabbage", "pepper", "garlic", "beet", "lettuce",
  "orange", "lemon", "grape", "pear", "strawberry", "avocado", "mushroom",
  "chicken", "beef", "sausage", "fish", "shrimp",
  "rice", "pasta", "flour", "sugar", "oil", "olive", "oats", "beans", "honey", "tea", "coffee", "water", "juice",
  "chocolate", "cookie", "chips", "nuts", "icecream", "pizza", "fries",
  "detergent", "dishsoap", "soap", "paper", "toothpaste", "petfood",
  "produce", "dairy", "meat", "bakery", "pantry", "canned", "snacks", "frozen", "drinks", "diet",
  "home", "care", "pharmacy", "family", "pets", "clothing", "housewares", "electronics", "groceries",
] as const;

export type ProductArtKey = (typeof PRODUCT_ART_KEYS)[number];

const ITEM_ART: Record<string, ProductArtKey> = {
  potato: "potato", carrot: "carrot", onion: "onion", tomato: "tomato", cucumber: "cucumber",
  cabbage: "cabbage", pepper: "pepper", garlic: "garlic", beet: "beet", lettuce: "lettuce",
  apple: "apples", banana: "banana", orange: "orange", lemon: "lemon", grape: "grape", pear: "pear",
  strawberry: "strawberry", avocado: "avocado", mushroom: "mushroom",
  milk: "milk", kefir: "milk", yogurt: "yogurt", sourcream: "yogurt", butter: "butter", cheese: "cheese",
  cottage: "yogurt", eggs: "eggs", cream: "milk", condensed: "milk", feta: "cheese", mozzarella: "cheese",
  parmesan: "cheese", ayran: "milk", goatcheese: "cheese", buttermilk: "milk", whipped: "yogurt",
  ryazhenka: "milk", drinkable: "yogurt", oatmilk: "milk",
  bread: "bread", baguette: "bread", roll: "bread", lavash: "bread", pita: "bread", croissant: "croissant",
  bun: "bread", toast: "bread", rye: "bread", ciabatta: "bread", bagel: "bread", donut: "cookie",
  pie: "bakery", cracker: "cookie", tortilla: "bread", muffin: "bakery", brioche: "bread", naan: "bread",
  crouton: "bread", flatbread: "bread",
  chicken: "chicken", drumstick: "chicken", beef: "beef", pork: "beef", mince: "beef", turkey: "chicken",
  sausage: "sausage", bacon: "sausage", ham: "sausage", liver: "beef", steak: "beef", lamb: "beef",
  duck: "chicken", meatball: "beef",
  whitefish: "fish", salmon: "fish", shrimp: "shrimp", cod: "fish", tuna: "fish", frozenfish: "fish",
  fishstick: "fish", fshrimp: "shrimp",
  rice: "rice", buckwheat: "rice", pasta: "pasta", flour: "flour", sugar: "sugar", salt: "pantry",
  oil: "oil", oats: "oats", beans: "beans", lentils: "beans", vinegar: "oil", tea: "tea", coffee: "coffee",
  cereal: "cereal", honey: "honey", noodles: "pasta", water: "water", juice: "juice", cola: "juice",
  sparkling: "water", kvass: "juice", compote: "juice", beer: "drinks", wine: "drinks", energy: "drinks",
  icetea: "tea", cocoa: "coffee", mineral: "water", lemonade: "juice", kombucha: "drinks", cider: "drinks",
  tonic: "water", gingerale: "juice", soda: "juice",
  dumpling: "frozen", fberry: "strawberry", fveg: "frozen", icecream: "icecream", pizza: "pizza",
  fries: "fries", fspinach: "lettuce", vegmix: "frozen", nugget: "chicken", ice: "frozen",
  fpea: "beans", fbroccoli: "lettuce", waffle: "cookie", lasagna: "pasta", springroll: "frozen",
  edamame: "beans",
  chocolate: "chocolate", cookie: "cookie", chips: "chips", nuts: "nuts", candy: "chocolate",
  sncracker: "cookie", popcorn: "snacks", granola: "cereal", driedfruit: "snacks", halva: "chocolate",
  wafer: "cookie", pretzel: "bakery", gum: "snacks", seeds: "nuts", marshmallow: "snacks",
  biscuit: "cookie", bar: "chocolate", peanut: "nuts", energybar: "chocolate",
  detergent: "detergent", dishsoap: "dishsoap", sponge: "home", bags: "paper", papertowel: "paper",
  toiletpaper: "paper", foil: "paper", film: "paper", laundrysoap: "soap", bleach: "detergent",
  glasscleaner: "detergent", floorcleaner: "detergent", tabs: "detergent", battery: "electronics",
  bulb: "electronics", matches: "home", napkins: "paper", freshener: "home", gloves: "home",
  soap: "soap", shampoo: "care", toothpaste: "toothpaste", toothbrush: "toothpaste", deodorant: "care",
  showergel: "soap", razor: "care", cotton: "care", tissue: "paper", handcream: "care", sunscreen: "care",
  pads: "care", mouthwash: "care", floss: "care", lotion: "care", comb: "care", wipes: "care",
  conditioner: "care", facewash: "care",
  diaper: "family", babyfood: "diet", formula: "milk", babywipe: "family", babyshampoo: "care",
  pacifier: "family", babycereal: "cereal", babycream: "care", bottle: "family",
  dogfood: "petfood", litter: "pets", dogtreat: "petfood", catfood: "petfood", petshampoo: "pets",
  leash: "pets", birdfood: "petfood", fishfood: "petfood", cattreat: "petfood", puppyfood: "petfood",
  pickles: "cucumber", jam: "canned", tomatopaste: "tomato", corn: "canned", peas: "beans",
  ricecakes: "rice", plate: "housewares", pot: "housewares", vitamins: "pharmacy", plaster: "pharmacy",
  socks: "clothing", tshirt: "clothing",
};

const SEED_ART: Record<string, ProductArtKey> = {
  milk: "milk", eggs: "eggs", coffee: "coffee", bread: "bread", bananas: "banana", detergent: "detergent",
  yogurt: "yogurt", olive: "olive", pasta: "pasta", chicken: "chicken", apples: "apples", soap: "soap",
  cereal: "cereal", dog: "petfood", towels: "paper",
};

const NAME_ART: Record<string, ProductArtKey> = {
  eggs: "eggs", egg: "eggs", яйца: "eggs", яйця: "eggs",
  cereal: "cereal", хлопья: "cereal", пластівці: "cereal", "oat cereal": "cereal", "овсяные хлопья": "cereal",
  apples: "apples", apple: "apples", яблоки: "apples", яблоко: "apples", яблука: "apples", яблуко: "apples",
  banana: "banana", bananas: "banana", банан: "banana", бананы: "banana", банани: "banana",
  melon: "melon", дыня: "melon", диня: "melon", арбуз: "melon", кавун: "melon", watermelon: "melon",
  milk: "milk", молоко: "milk", "whole milk": "milk",
  bread: "bread", хлеб: "bread", хліб: "bread",
  yogurt: "yogurt", йогурт: "yogurt",
  coffee: "coffee", кофе: "coffee", кава: "coffee", "молотый кофе": "coffee",
  chicken: "chicken", курица: "chicken", курка: "chicken",
  pasta: "pasta", макароны: "pasta", макарони: "pasta", spaghetti: "pasta",
  detergent: "detergent", "laundry detergent": "detergent", "стиральный порошок": "detergent",
  dishsoap: "dishsoap", "dish soap": "dishsoap", "средство для посуды": "dishsoap", "засіб для посуду": "dishsoap",
  soap: "soap", мыло: "soap",
  "paper towels": "paper", "бумажные полотенца": "paper",
  "dog food": "petfood", "корм для собак": "petfood",
  "olive oil": "olive", "оливковое масло": "olive", "олія оливкова": "olive",
};

const NAME_HINTS: Array<[string, ProductArtKey]> = [
  ["средство для посуды", "dishsoap"],
  ["засіб для посуду", "dishsoap"],
  ["dish soap", "dishsoap"],
  ["для посуд", "dishsoap"],
  ["овсяные хлопья", "cereal"],
  ["молотый кофе", "coffee"],
  ["оливковое масло", "olive"],
  ["olive oil", "olive"],
  ["дыня", "melon"],
  ["melon", "melon"],
  ["арбуз", "melon"],
  ["кавун", "melon"],
  ["яйц", "eggs"],
  ["хлоп", "cereal"],
  ["банан", "banana"],
  ["кофе", "coffee"],
  ["кава", "coffee"],
];

const CATEGORY_ART: Record<string, ProductArtKey> = {
  produce: "produce", dairy: "dairy", meat: "meat", fish: "fish", bakery: "bakery", pantry: "pantry",
  canned: "canned", snacks: "snacks", frozen: "frozen", drinks: "drinks", diet: "diet", home: "home",
  paper: "paper", electronics: "electronics", housewares: "housewares", care: "care", pharmacy: "pharmacy",
  family: "family", pet: "pets", pets: "pets", clothing: "clothing", groceries: "groceries",
  chemistry: "home", drinks_alcohol: "drinks", services: "housewares", service: "housewares",
};

function fold(value: string) {
  return value.trim().toLowerCase().replace(/ё/g, "е");
}

function namedArt(value: string): ProductArtKey | undefined {
  const key = fold(value);
  if (!key) return undefined;
  if (NAME_ART[key]) return NAME_ART[key];
  for (const [hint, art] of NAME_HINTS) {
    if (key.includes(hint.trim())) return art;
  }
  return undefined;
}

/** Picture key for a stock card. Unknown goods fall back to a category drawing, never letters. */
export function productArtKey(product: { id: string; name: string; catalogId?: string; categoryId: string }, label = product.name): ProductArtKey {
  if (product.catalogId && ITEM_ART[product.catalogId]) return ITEM_ART[product.catalogId]!;
  if (SEED_ART[product.id]) return SEED_ART[product.id]!;
  if (ITEM_ART[product.id]) return ITEM_ART[product.id]!;
  const named = namedArt(label) ?? namedArt(product.name);
  if (named) return named;
  return CATEGORY_ART[product.categoryId] ?? "groceries";
}
