import { catalogCategory } from "./categories";
import { normalizeName } from "./ids";
import type { ListStop, Unit } from "./types";

export const CATALOG_LANGS = ["en", "uk", "ru", "de", "pl", "fr", "es", "it", "cs", "nl"] as const;
export type CatalogLang = (typeof CATALOG_LANGS)[number];
export const QUICK_GROUPS = ["produce", "dairy", "meat", "fish", "bakery", "pantry", "canned", "snacks", "frozen", "drinks", "diet", "home", "paper", "electronics", "housewares", "care", "pharmacy", "family", "pets", "clothing"] as const;
export type QuickGroup = (typeof QUICK_GROUPS)[number];

export type QuickItem = {
  id: string;
  group: QuickGroup;
  categoryId: string;
  unit: Unit;
  productId?: string;
};

const RECENT_KEY = "ekonomka.quickRecent";

/** id, group, category, unit, productId or -, then en uk ru de pl fr es it cs nl */
const RAW = `
potato|produce|produce|kg|-|Potato|Картопля|Картофель|Kartoffel|Ziemniak|Pomme de terre|Patata|Patata|Brambora|Aardappel
carrot|produce|produce|kg|-|Carrot|Морква|Морковь|Karotte|Marchew|Carotte|Zanahoria|Carota|Mrkev|Wortel
onion|produce|produce|kg|-|Onion|Цибуля|Лук|Zwiebel|Cebula|Oignon|Cebolla|Cipolla|Cibule|Ui
tomato|produce|produce|kg|-|Tomato|Помідор|Помидор|Tomate|Pomidor|Tomate|Tomate|Pomodoro|Rajče|Tomaat
cucumber|produce|produce|kg|-|Cucumber|Огірок|Огурец|Gurke|Ogórek|Concombre|Pepino|Cetriolo|Okurka|Komkommer
cabbage|produce|produce|kg|-|Cabbage|Капуста|Капуста|Kohl|Kapusta|Chou|Col|Cavolo|Zelí|Kool
pepper|produce|produce|kg|-|Bell pepper|Перець|Перец|Paprika|Papryka|Poivron|Pimiento|Peperone|Paprika|Paprika
garlic|produce|produce|kg|-|Garlic|Часник|Чеснок|Knoblauch|Czosnek|Ail|Ajo|Aglio|Česnek|Knoflook
beet|produce|produce|kg|-|Beet|Буряк|Свекла|Rote Bete|Burak|Betterave|Remolacha|Barbabietola|Řepa|Biet
lettuce|produce|produce|kg|-|Lettuce|Салат|Салат|Salat|Sałata|Laitue|Lechuga|Lattuga|Salát|Sla
apple|produce|produce|kg|apples|Apple|Яблуко|Яблоко|Apfel|Jabłko|Pomme|Manzana|Mela|Jablko|Appel
banana|produce|produce|kg|bananas|Banana|Банан|Банан|Banane|Banan|Banane|Plátano|Banana|Banán|Banaan
orange|produce|produce|kg|-|Orange|Апельсин|Апельсин|Orange|Pomarańcza|Orange|Naranja|Arancia|Pomeranč|Sinaasappel
lemon|produce|produce|kg|-|Lemon|Лимон|Лимон|Zitrone|Cytryna|Citron|Limón|Limone|Citron|Citroen
grape|produce|produce|kg|-|Grapes|Виноград|Виноград|Weintrauben|Winogrona|Raisin|Uvas|Uva|Hrozny|Druiven
pear|produce|produce|kg|-|Pear|Груша|Груша|Birne|Gruszka|Poire|Pera|Pera|Hruška|Peer
strawberry|produce|produce|kg|-|Strawberry|Полуниця|Клубника|Erdbeere|Truskawka|Fraise|Fresa|Fragola|Jahoda|Aardbei
avocado|produce|produce|kg|-|Avocado|Авокадо|Авокадо|Avocado|Awokado|Avocat|Aguacate|Avocado|Avokádo|Avocado
mushroom|produce|produce|kg|-|Mushroom|Печериці|Шампиньоны|Champignon|Pieczarka|Champignon|Champiñón|Fungo|Žampion|Champignon
milk|dairy|dairy|l|milk|Milk|Молоко|Молоко|Milch|Mleko|Lait|Leche|Latte|Mléko|Melk
kefir|dairy|dairy|l|-|Kefir|Кефір|Кефир|Kefir|Kefir|Kéfir|Kéfir|Kefir|Kefír|Kefir
yogurt|dairy|dairy|pcs|yogurt|Yogurt|Йогурт|Йогурт|Joghurt|Jogurt|Yaourt|Yogur|Yogurt|Jogurt|Yoghurt
sourcream|dairy|dairy|pcs|-|Sour cream|Сметана|Сметана|Saure Sahne|Śmietana|Crème fraîche|Nata agria|Panna acida|Zakysaná smetana|Zure room
butter|dairy|dairy|pcs|-|Butter|Масло|Масло|Butter|Masło|Beurre|Mantequilla|Burro|Máslo|Boter
cheese|dairy|dairy|kg|-|Cheese|Сир|Сыр|Käse|Ser|Fromage|Queso|Formaggio|Sýr|Kaas
cottage|dairy|dairy|pcs|-|Cottage cheese|Сир кисломолочний|Творог|Quark|Twaróg|Fromage blanc|Requesón|Fiocchi di latte|Tvaroh|Kwark
eggs|dairy|dairy|pcs|eggs|Eggs|Яйця|Яйца|Eier|Jajka|Œufs|Huevos|Uova|Vejce|Eieren
cream|dairy|dairy|l|-|Cream|Вершки|Сливки|Sahne|Śmietanka|Crème|Nata|Panna|Smetana|Room
condensed|dairy|dairy|pcs|-|Condensed milk|Згущене молоко|Сгущенка|Kondensmilch|Mleko skondensowane|Lait concentré|Leche condensada|Latte condensato|Kondenzované mléko|Gecondenseerde melk
feta|dairy|dairy|kg|-|Feta|Фета|Фета|Feta|Feta|Feta|Feta|Feta|Feta|Feta
mozzarella|dairy|dairy|kg|-|Mozzarella|Моцарела|Моцарелла|Mozzarella|Mozzarella|Mozzarella|Mozzarella|Mozzarella|Mozzarella|Mozzarella
parmesan|dairy|dairy|kg|-|Parmesan|Пармезан|Пармезан|Parmesan|Parmezan|Parmesan|Parmesano|Parmigiano|Parmazán|Parmezaan
ayran|dairy|dairy|l|-|Ayran|Айран|Айран|Ayran|Ayran|Ayran|Ayran|Ayran|Ayran|Ayran
goatcheese|dairy|dairy|kg|-|Goat cheese|Козячий сир|Козий сыр|Ziegenkäse|Ser kozi|Fromage de chèvre|Queso de cabra|Formaggio di capra|Kozí sýr|Geitenkaas
buttermilk|dairy|dairy|l|-|Buttermilk|Маслянка|Пахта|Buttermilch|Maślanka|Babeurre|Suero de mantequilla|Latticello|Podmáslí|Karnemelk
whipped|dairy|dairy|pcs|-|Whipped cream|Збиті вершки|Взбитые сливки|Schlagsahne|Bita śmietana|Crème fouettée|Nata montada|Panna montata|Šlehačka|Slagroom
ryazhenka|dairy|dairy|l|-|Baked milk|Ряжанка|Ряженка|Backmilch|Mleko pieczone|Lait cuit|Leche horneada|Latte cotto|Pečené mléko|Gebakken melk
drinkable|dairy|dairy|l|-|Drinking yogurt|Питний йогурт|Питьевой йогурт|Trinkjoghurt|Jogurt pitny|Yaourt à boire|Yogur para beber|Yogurt da bere|Pitný jogurt|Drinkyoghurt
bread|bakery|bakery|pcs|bread|Bread|Хліб|Хлеб|Brot|Chleb|Pain|Pan|Pane|Chléb|Brood
baguette|bakery|bakery|pcs|-|Baguette|Багет|Багет|Baguette|Bagietka|Baguette|Bagette|Baguette|Bageta|Stokbrood
roll|bakery|bakery|pcs|-|Roll|Булка|Булочка|Brötchen|Bułka|Petit pain|Panecillo|Panino|Houska|Kadetje
lavash|bakery|bakery|pcs|-|Lavash|Лаваш|Лаваш|Lavash|Lawasz|Lavash|Lavash|Lavash|Lavaš|Lavash
pita|bakery|bakery|pcs|-|Pita|Піта|Пита|Pita|Pita|Pita|Pita|Pita|Pita|Pita
croissant|bakery|bakery|pcs|-|Croissant|Круасан|Круассан|Croissant|Croissant|Croissant|Cruasán|Cornetto|Croissant|Croissant
bun|bakery|bakery|pcs|-|Sweet bun|Здобна булочка|Сдоба|Süßes Brötchen|Słodka bułka|Brioche|Bollo|Dolce|Sladká houska|Zoet broodje
toast|bakery|bakery|pcs|-|Toast bread|Тостовий хліб|Тостовый хлеб|Toastbrot|Chleb tostowy|Pain de mie|Pan de molde|Pane da toast|Toustový chléb|Toastbrood
rye|bakery|bakery|pcs|-|Rye bread|Житній хліб|Ржаной хлеб|Roggenbrot|Chleb żytni|Pain de seigle|Pan de centeno|Pane di segale|Žitný chléb|Roggebrood
ciabatta|bakery|bakery|pcs|-|Ciabatta|Чіабата|Чиабатта|Ciabatta|Ciabatta|Ciabatta|Chapata|Ciabatta|Ciabatta|Ciabatta
bagel|bakery|bakery|pcs|-|Bagel|Бейгл|Бейгл|Bagel|Bajgiel|Bagel|Bagel|Bagel|Bagel|Bagel
donut|bakery|bakery|pcs|-|Donut|Пончик|Пончик|Donut|Pączek|Beignet|Dónut|Ciambella|Kobliha|Donut
pie|bakery|bakery|pcs|-|Pie|Пиріг|Пирог|Kuchen|Ciasto|Tarte|Tarta|Torta|Koláč|Taart
cracker|bakery|bakery|pcs|-|Crackers|Крекери|Крекеры|Cracker|Krakersy|Crackers|Galletas saladas|Cracker|Krekry|Crackers
tortilla|bakery|bakery|pcs|-|Tortilla|Тортилья|Тортилья|Tortilla|Tortilla|Tortilla|Tortilla|Tortilla|Tortilla|Tortilla
muffin|bakery|bakery|pcs|-|Muffin|Мафін|Маффин|Muffin|Muffinka|Muffin|Magdalena|Muffin|Muffin|Muffin
brioche|bakery|bakery|pcs|-|Brioche|Бріош|Бриошь|Brioche|Brioche|Brioche|Brioche|Brioche|Brioška|Brioche
naan|bakery|bakery|pcs|-|Naan|Наан|Наан|Naan|Naan|Naan|Naan|Naan|Naan|Naan
crouton|bakery|bakery|pcs|-|Croutons|Грінки|Гренки|Croutons|Grzanki|Croûtons|Picatostes|Crostini|Krutony|Croutons
flatbread|bakery|bakery|pcs|-|Flatbread|Корж|Лепёшка|Fladenbrot|Podpłomyk|Galette|Pan plano|Piadina|Placka|Platbrood
chicken|meat|meat|kg|chicken|Chicken|Курка|Курица|Hähnchen|Kurczak|Poulet|Pollo|Pollo|Kuře|Kip
drumstick|meat|meat|kg|-|Chicken legs|Курячі гомілки|Куриные голени|Hähnchenkeulen|Pałki z kurczaka|Pilons de poulet|Muslos de pollo|Cosce di pollo|Kuřecí stehna|Kippenpoten
beef|meat|meat|kg|-|Beef|Яловичина|Говядина|Rindfleisch|Wołowina|Bœuf|Ternera|Manzo|Hovězí|Rundvlees
pork|meat|meat|kg|-|Pork|Свинина|Свинина|Schweinefleisch|Wieprzowina|Porc|Cerdo|Maiale|Vepřové|Varkensvlees
mince|meat|meat|kg|-|Minced meat|Фарш|Фарш|Hackfleisch|Mięso mielone|Viande hachée|Carne picada|Carne macinata|Mleté maso|Gehakt
turkey|meat|meat|kg|-|Turkey|Індичка|Индейка|Pute|Indyk|Dinde|Pavo|Tacchino|Krůta|Kalkoen
sausage|meat|meat|kg|-|Sausage|Ковбаса|Колбаса|Wurst|Kiełbasa|Saucisse|Salchicha|Salsiccia|Klobása|Worst
bacon|meat|meat|kg|-|Bacon|Бекон|Бекон|Speck|Boczek|Bacon|Beicon|Pancetta|Slanina|Spek
ham|meat|meat|kg|-|Ham|Шинка|Ветчина|Schinken|Szynka|Jambon|Jamón|Prosciutto cotto|Šunka|Ham
whitefish|fish|fish|kg|-|White fish|Біла риба|Белая рыба|Weißfisch|Biała ryba|Poisson blanc|Pescado blanco|Pesce bianco|Bílá ryba|Witvis
salmon|fish|fish|kg|-|Salmon|Лосось|Лосось|Lachs|Łosoś|Saumon|Salmón|Salmone|Losos|Zalm
shrimp|fish|fish|kg|-|Shrimp|Креветки|Креветки|Garnelen|Krewetki|Crevettes|Gambas|Gamberi|Krevety|Garnalen
liver|meat|meat|kg|-|Liver|Печінка|Печень|Leber|Wątroba|Foie|Hígado|Fegato|Játra|Lever
steak|meat|meat|kg|-|Steak|Стейк|Стейк|Steak|Stek|Steak|Filete|Bistecca|Steak|Biefstuk
lamb|meat|meat|kg|-|Lamb|Баранина|Баранина|Lamm|Jagnięcina|Agneau|Cordero|Agnello|Jehněčí|Lamsvlees
cod|fish|fish|kg|-|Cod|Тріска|Треска|Kabeljau|Dorsz|Cabillaud|Bacalao|Merluzzo|Treska|Kabeljauw
duck|meat|meat|kg|-|Duck|Качка|Утка|Ente|Kaczka|Canard|Pato|Anatra|Kachna|Eend
meatball|meat|meat|kg|-|Meatballs|Тефтелі|Тефтели|Frikadellen|Klopsiki|Boulettes|Albóndigas|Polpette|Karbanátky|Gehaktballen
tuna|fish|fish|kg|-|Tuna|Тунець|Тунец|Thunfisch|Tuńczyk|Thon|Atún|Tonno|Tuňák|Tonijn
rice|pantry|pantry|kg|-|Rice|Рис|Рис|Reis|Ryż|Riz|Arroz|Riso|Rýže|Rijst
buckwheat|pantry|pantry|kg|-|Buckwheat|Гречка|Гречка|Buchweizen|Kasza gryczana|Sarrasin|Trigo sarraceno|Grano saraceno|Pohanka|Boekweit
pasta|pantry|pantry|pcs|pasta|Pasta|Макарони|Макароны|Nudeln|Makaron|Pâtes|Pasta|Pasta|Těstoviny|Pasta
flour|pantry|pantry|kg|-|Flour|Борошно|Мука|Mehl|Mąka|Farine|Harina|Farina|Mouka|Bloem
sugar|pantry|pantry|kg|-|Sugar|Цукор|Сахар|Zucker|Cukier|Sucre|Azúcar|Zucchero|Cukr|Suiker
salt|pantry|pantry|pcs|-|Salt|Сіль|Соль|Salz|Sól|Sel|Sal|Sale|Sůl|Zout
oil|pantry|pantry|l|-|Cooking oil|Олія|Масло растительное|Speiseöl|Olej|Huile|Aceite|Olio|Olej|Olie
oats|pantry|pantry|kg|-|Oats|Вівсянка|Овсянка|Haferflocken|Płatki owsiane|Flocons d’avoine|Avena|Avena|Ovesné vločky|Havermout
beans|pantry|pantry|kg|-|Beans|Квасоля|Фасоль|Bohnen|Fasola|Haricots|Alubias|Fagioli|Fazole|Bonen
lentils|pantry|pantry|kg|-|Lentils|Сочевиця|Чечевица|Linsen|Soczewica|Lentilles|Lentejas|Lenticchie|Čočka|Linzen
tomatopaste|canned|canned|pcs|-|Tomato paste|Томатна паста|Томатная паста|Tomatenmark|Koncentrat pomidorowy|Concentré de tomate|Tomate frito|Concentrato di pomodoro|Rajský protlak|Tomatenpuree
corn|canned|canned|pcs|-|Canned corn|Кукурудза|Кукуруза|Mais|Kukurydza|Maïs|Maíz|Mais|Kukuřice|Mais
peas|canned|canned|pcs|-|Canned peas|Горошок|Горошек|Erbsen|Groszek|Petits pois|Guisantes|Piselli|Hrášek|Erwten
vinegar|pantry|pantry|l|-|Vinegar|Оцет|Уксус|Essig|Ocet|Vinaigre|Vinagre|Aceto|Ocet|Azijn
tea|drinks|drinks|pcs|-|Tea|Чай|Чай|Tee|Herbata|Thé|Té|Tè|Čaj|Thee
coffee|drinks|drinks|pcs|coffee|Coffee|Кава|Кофе|Kaffee|Kawa|Café|Café|Caffè|Káva|Koffie
cereal|pantry|pantry|pcs|cereal|Cereal|Пластівці|Хлопья|Müsli|Płatki|Céréales|Cereales|Cereali|Cereálie|Ontbijtgranen
honey|pantry|pantry|pcs|-|Honey|Мед|Мёд|Honig|Miód|Miel|Miel|Miele|Med|Honing
noodles|pantry|pantry|pcs|-|Noodles|Локшина|Лапша|Bandnudeln|Kluski|Nouilles|Fideos|Tagliatelle|Nudle|Noedels
water|drinks|drinks|l|-|Water|Вода|Вода|Wasser|Woda|Eau|Agua|Acqua|Voda|Water
juice|drinks|drinks|l|-|Juice|Сік|Сок|Saft|Sok|Jus|Zumo|Succo|Džus|Sap
cola|drinks|drinks|l|-|Cola|Кола|Кола|Cola|Cola|Cola|Cola|Cola|Kola|Cola
sparkling|drinks|drinks|l|-|Sparkling water|Газована вода|Газировка|Sprudel|Woda gazowana|Eau pétillante|Agua con gas|Acqua frizzante|Perlivá voda|Bruiswater
kvass|drinks|drinks|l|-|Kvass|Квас|Квас|Kwas|Kwas|Kvas|Kvas|Kvas|Kvas|Kvas
compote|drinks|drinks|l|-|Compote|Компот|Компот|Kompott|Kompot|Compote|Compota|Composta|Kompot|Kompot
beer|drinks|drinks|l|-|Beer|Пиво|Пиво|Bier|Piwo|Bière|Cerveza|Birra|Pivo|Bier
wine|drinks|drinks|l|-|Wine|Вино|Вино|Wein|Wino|Vin|Vino|Vino|Víno|Wijn
energy|drinks|drinks|l|-|Energy drink|Енергетик|Энергетик|Energydrink|Napój energetyczny|Boisson énergisante|Bebida energética|Energy drink|Energetický nápoj|Energiedrank
icetea|drinks|drinks|l|-|Iced tea|Холодний чай|Холодный чай|Eistee|Herbata mrożona|Thé glacé|Té helado|Tè freddo|Ledový čaj|Ijsthee
cocoa|drinks|drinks|l|-|Cocoa|Какао|Какао|Kakao|Kakao|Cacao|Cacao|Cacao|Kakao|Cacao
mineral|drinks|drinks|l|-|Mineral water|Мінеральна вода|Минеральная вода|Mineralwasser|Woda mineralna|Eau minérale|Agua mineral|Acqua minerale|Minerálka|Mineraalwater
lemonade|drinks|drinks|l|-|Lemonade|Лимонад|Лимонад|Limonade|Lemoniada|Limonade|Limonada|Limonata|Limonáda|Limonade
oatmilk|drinks|drinks|l|-|Oat milk|Вівсяне молоко|Овсяное молоко|Hafermilch|Mleko owsiane|Lait d’avoine|Bebida de avena|Latte d’avena|Ovesné mléko|Havermelk
kombucha|drinks|drinks|l|-|Kombucha|Комбуча|Комбуча|Kombucha|Kombucha|Kombucha|Kombucha|Kombucha|Kombucha|Kombucha
cider|drinks|drinks|l|-|Cider|Сидр|Сидр|Cidre|Cydr|Cidre|Sidra|Sidro|Cider|Cider
tonic|drinks|drinks|l|-|Tonic|Тонік|Тоник|Tonic|Tonik|Tonic|Tónica|Tonica|Tonic|Tonic
gingerale|drinks|drinks|l|-|Ginger ale|Імбирний ель|Имбирный эль|Ginger Ale|Ginger ale|Ginger ale|Ginger ale|Ginger ale|Zázvorové pivo|Ginger ale
soda|drinks|drinks|l|-|Soda|Солодка вода|Газированный напиток|Limonade|Napoje gazowane|Soda|Refresco|Gassosa|Limonáda|Frisdrank
dumpling|frozen|frozen|pcs|-|Dumplings|Пельмені|Пельмени|Teigtaschen|Pierogi|Raviolis|Empanadillas|Ravioli|Pelmeně|Dumplings
fberry|frozen|frozen|kg|-|Frozen berries|Заморожені ягоди|Замороженные ягоды|TK-Beeren|Mrożone owoce|Fruits surgelés|Frutos congelados|Frutti surgelati|Mražené ovoce|Diepvriesbessen
fveg|frozen|frozen|kg|-|Frozen vegetables|Заморожені овочі|Замороженные овощи|TK-Gemüse|Mrożone warzywa|Légumes surgelés|Verduras congeladas|Verdure surgelate|Mrazená zelenina|Diepvriesgroente
icecream|frozen|frozen|pcs|-|Ice cream|Морозиво|Мороженое|Eis|Lody|Glace|Helado|Gelato|Zmrzlina|IJs
pizza|frozen|frozen|pcs|-|Pizza|Піца|Пицца|Pizza|Pizza|Pizza|Pizza|Pizza|Pizza|Pizza
fishstick|frozen|frozen|pcs|-|Fish sticks|Рибні палички|Рыбные палочки|Fischstäbchen|Paluszki rybne|Bâtonnets de poisson|Varitas de pescado|Bastoncini di pesce|Rybí prsty|Vissticks
fries|frozen|frozen|kg|-|French fries|Картопля фрі|Картофель фри|Pommes frites|Frytki|Frites|Patatas fritas|Patatine|Hranolky|Friet
fspinach|frozen|frozen|kg|-|Frozen spinach|Заморожений шпинат|Замороженный шпинат|TK-Spinat|Mrożony szpinak|Épinards surgelés|Espinacas congeladas|Spinaci surgelati|Mražený špenát|Diepvriesspinazie
vegmix|frozen|frozen|kg|-|Vegetable mix|Овочева суміш|Овощная смесь|Gemüsemix|Mieszanka warzyw|Mélange de légumes|Mezcla de verduras|Misto di verdure|Zeleninová směs|Groentemix
nugget|frozen|frozen|pcs|-|Nuggets|Нагетси|Наггетсы|Nuggets|Nuggetsy|Nuggets|Nuggets|Nugget|Nuggety|Nuggets
fshrimp|frozen|frozen|kg|-|Frozen shrimp|Заморожені креветки|Замороженные креветки|TK-Garnelen|Mrożone krewetki|Crevettes surgelées|Gambas congeladas|Gamberi surgelati|Mražené krevety|Diepvriesgarnalen
ice|frozen|frozen|pcs|-|Ice|Лід|Лёд|Eiswürfel|Lód|Glaçons|Hielo|Ghiaccio|Led|IJsblokjes
fpea|frozen|frozen|kg|-|Frozen peas|Заморожений горошок|Замороженный горошек|TK-Erbsen|Mrożony groszek|Petits pois surgelés|Guisantes congelados|Piselli surgelati|Mražený hrášek|Diepvrieserwten
fbroccoli|frozen|frozen|kg|-|Frozen broccoli|Заморожена броколі|Замороженная брокколи|TK-Brokkoli|Mrożone brokuły|Brocoli surgelé|Brócoli congelado|Broccoli surgelati|Mrazená brokolice|Diepvriesbroccoli
waffle|frozen|frozen|pcs|-|Waffles|Вафлі|Вафли|Waffeln|Gofry|Gaufres|Gofres|Waffle|Vafle|Wafels
lasagna|frozen|frozen|pcs|-|Lasagna|Лазанья|Лазанья|Lasagne|Lasagne|Lasagnes|Lasaña|Lasagne|Lasagne|Lasagne
springroll|frozen|frozen|pcs|-|Spring rolls|Спрінг-роли|Спринг-роллы|Frühlingsrollen|Spring rolki|Nems|Rollitos de primavera|Involtini primavera|Jarní závitky|Loempia's
edamame|frozen|frozen|kg|-|Edamame|Едамаме|Эдамаме|Edamame|Edamame|Edamame|Edamame|Edamame|Edamame|Edamame
frozenfish|frozen|frozen|kg|-|Frozen fish|Заморожена риба|Замороженная рыба|TK-Fisch|Mrożona ryba|Poisson surgelé|Pescado congelado|Pesce surgelato|Mrazená ryba|Diepvriesvis
chocolate|snacks|snacks|pcs|-|Chocolate|Шоколад|Шоколад|Schokolade|Czekolada|Chocolat|Chocolate|Cioccolato|Čokoláda|Chocolade
cookie|snacks|snacks|pcs|-|Cookies|Печиво|Печенье|Kekse|Ciastka|Biscuits|Galletas|Biscotti|Sušenky|Koekjes
chips|snacks|snacks|pcs|-|Chips|Чіпси|Чипсы|Chips|Chipsy|Chips|Patatas fritas|Patatine|Chipsy|Chips
nuts|snacks|snacks|pcs|-|Nuts|Горіхи|Орехи|Nüsse|Orzechy|Noix|Frutos secos|Frutta secca|Ořechy|Noten
candy|snacks|snacks|pcs|-|Candy|Цукерки|Конфеты|Bonbons|Cukierki|Bonbons|Caramelos|Caramelle|Bonbony|Snoep
sncracker|snacks|snacks|pcs|-|Savory crackers|Солоне печиво|Солёные крекеры|Salzgebäck|Słone krakersy|Crackers salés|Crackers salados|Cracker salati|Slané krekry|Zoute crackers
popcorn|snacks|snacks|pcs|-|Popcorn|Попкорн|Попкорн|Popcorn|Popcorn|Pop-corn|Palomitas|Popcorn|Popcorn|Popcorn
granola|snacks|snacks|pcs|-|Granola bar|Батончик мюслі|Батончик мюсли|Müsliriegel|Baton musli|Barre de céréales|Barrita de cereales|Barretta ai cereali|Müsli tyčinka|Mueslireep
driedfruit|snacks|snacks|pcs|-|Dried fruit|Сухофрукти|Сухофрукты|Trockenfrüchte|Suszone owoce|Fruits secs|Fruta seca|Frutta secca|Sušené ovoce|Gedroogd fruit
halva|snacks|snacks|pcs|-|Halva|Халва|Халва|Halva|Chałwa|Halva|Halva|Halva|Chalva|Halva
wafer|snacks|snacks|pcs|-|Wafers|Вафлі|Вафли|Waffeln|Wafelki|Gaufrettes|Barquillos|Cialde|Oplatky|Wafels
pretzel|snacks|snacks|pcs|-|Pretzels|Кренделі|Крендели|Brezeln|Precle|Bretzels|Pretzels|Pretzel|Preclíky|Pretzels
gum|snacks|snacks|pcs|-|Chewing gum|Жуйка|Жвачка|Kaugummi|Guma do żucia|Chewing-gum|Chicle|Gomma da masticare|Žvýkačka|Kauwgom
seeds|snacks|snacks|pcs|-|Seeds|Насіння|Семечки|Kerne|Pestki|Graines|Pipas|Semi|Semínka|Pitten
marshmallow|snacks|snacks|pcs|-|Marshmallow|Зефір|Зефир|Marshmallow|Marszmallow|Guimauve|Nube|Marshmallow|Marshmallow|Marshmallow
biscuit|snacks|snacks|pcs|-|Biscuits|Бісквіт|Бисквит|Biskuit|Herbatniki|Biscuits|Bizcochos|Biscotti secchi|Piškoty|Biscuits
bar|snacks|snacks|pcs|-|Snack bar|Батончик|Батончик|Riegel|Baton|Barre|Barrita|Barretta|Tyčinka|Repen
peanut|snacks|snacks|pcs|-|Peanuts|Арахіс|Арахис|Erdnüsse|Orzeszki ziemne|Cacahuètes|Cacahuetes|Arachidi|Arašídy|Pinda's
energybar|snacks|snacks|pcs|-|Energy bar|Енергетичний батончик|Энергетический батончик|Energieriegel|Baton energetyczny|Barre énergétique|Barrita energética|Barretta energetica|Energetická tyčinka|Energiereep
detergent|home|home|pcs|detergent|Laundry detergent|Пральний порошок|Стиральный порошок|Waschmittel|Proszek do prania|Lessive|Detergente|Detersivo|Prací prášek|Wasmiddel
dishsoap|home|home|pcs|-|Dish soap|Засіб для посуду|Средство для посуды|Spülmittel|Płyn do naczyń|Liquide vaisselle|Lavavajillas|Detersivo piatti|Prostředek na nádobí|Afwasmiddel
sponge|home|home|pcs|-|Sponge|Губка|Губка|Schwamm|Gąbka|Éponge|Esponja|Spugna|Houba|Spons
bags|paper|paper|pcs|-|Trash bags|Пакети для сміття|Пакеты для мусора|Müllbeutel|Worki na śmieci|Sacs poubelle|Bolsas de basura|Sacchi della spazzatura|Pytle na odpad|Vuilniszakken
papertowel|paper|paper|pcs|-|Paper towels|Паперові рушники|Бумажные полотенца|Küchenrolle|Ręczniki papierowe|Essuie-tout|Papel de cocina|Carta casa|Papírové utěrky|Keukenpapier
toiletpaper|paper|paper|pcs|-|Toilet paper|Туалетний папір|Туалетная бумага|Toilettenpapier|Papier toaletowy|Papier toilette|Papel higiénico|Carta igienica|Toaletní papír|Toiletpapier
foil|paper|paper|pcs|-|Foil|Фольга|Фольга|Alufolie|Folia aluminiowa|Papier alu|Papel de aluminio|Alluminio|Alobal|Alufolie
film|paper|paper|pcs|-|Cling film|Харчова плівка|Пищевая плёнка|Frischhaltefolie|Folia spożywcza|Film alimentaire|Film transparente|Pellicola|Potravinová fólie|Vershoudfolie
laundrysoap|home|home|pcs|-|Laundry soap|Господарське мило|Хозяйственное мыло|Kernseife|Mydło do prania|Savon de Marseille|Jabón de lavar|Sapone da bucato|Jádrové mýdlo|Vlekzeep
bleach|home|home|pcs|-|Bleach|Відбілювач|Отбеливатель|Bleichmittel|Wybielacz|Eau de Javel|Lejía|Candeggina|Bělidlo|Bleek
glasscleaner|home|home|pcs|-|Glass cleaner|Засіб для скла|Средство для стекла|Glasreiniger|Płyn do szyb|Nettoyant vitres|Limpiacristales|Detergente vetri|Čistič skla|Glasreiniger
floorcleaner|home|home|pcs|-|Floor cleaner|Засіб для підлоги|Средство для пола|Bodenreiniger|Płyn do podłóg|Nettoyant sol|Limpiasuelos|Detergente pavimenti|Čistič podlah|Vloerreiniger
tabs|home|home|pcs|-|Dishwasher tablets|Таблетки для посудомийки|Таблетки для посудомойки|Spültabs|Tabletki do zmywarki|Tablettes lave-vaisselle|Pastillas lavavajillas|Pastiglie lavastoviglie|Tablety do myčky|Vaatwastabletten
battery|electronics|electronics|pcs|-|Batteries|Батарейки|Батарейки|Batterien|Baterie|Piles|Pilas|Batterie|Baterie|Batterijen
bulb|electronics|electronics|pcs|-|Light bulb|Лампочка|Лампочка|Glühbirne|Żarówka|Ampoule|Bombilla|Lampadina|Žárovka|Gloeilamp
matches|home|home|pcs|-|Matches|Сірники|Спички|Streichhölzer|Zapałki|Allumettes|Cerillas|Fiammiferi|Zápalky|Lucifers
napkins|paper|paper|pcs|-|Napkins|Серветки|Салфетки|Servietten|Serwetki|Serviettes|Servilletas|Tovaglioli|Ubrousky|Servetten
freshener|home|home|pcs|-|Air freshener|Освіжувач повітря|Освежитель воздуха|Lufterfrischer|Odświeżacz powietrza|Désodorisant|Ambientador|Deodorante|Osvěžovač vzduchu|Luchtverfrisser
gloves|home|home|pcs|-|Rubber gloves|Гумові рукавички|Резиновые перчатки|Gummihandschuhe|Rękawice gumowe|Gants|Guantes|Guanti|Gumové rukavice|Rubberen handschoenen
soap|care|care|pcs|soap|Soap|Мило|Мыло|Seife|Mydło|Savon|Jabón|Sapone|Mýdlo|Zeep
shampoo|care|care|pcs|-|Shampoo|Шампунь|Шампунь|Shampoo|Szampon|Shampooing|Champú|Shampoo|Šampon|Shampoo
toothpaste|care|care|pcs|-|Toothpaste|Зубна паста|Зубная паста|Zahnpasta|Pasta do zębów|Dentifrice|Pasta de dientes|Dentifricio|Zubní pasta|Tandpasta
toothbrush|care|care|pcs|-|Toothbrush|Зубна щітка|Зубная щетка|Zahnbürste|Szczoteczka|Brosse à dents|Cepillo de dientes|Spazzolino|Kartáček|Tandenborstel
deodorant|care|care|pcs|-|Deodorant|Дезодорант|Дезодорант|Deo|Dezodorant|Déodorant|Desodorante|Deodorante|Deodorant|Deodorant
showergel|care|care|pcs|-|Shower gel|Гель для душу|Гель для душа|Duschgel|Żel pod prysznic|Gel douche|Gel de ducha|Bagnoschiuma|Sprchový gel|Douchegel
razor|care|care|pcs|-|Razor|Бритва|Бритва|Rasierer|Maszynka|Rasoir|Cuchilla|Rasoio|Holítko|Scheermes
cotton|care|care|pcs|-|Cotton pads|Ватні диски|Ватные диски|Wattepads|Płatki kosmetyczne|Cotons|Discos de algodón|Dischetti|Vatové tampony|Wattenpads
tissue|paper|paper|pcs|-|Tissues|Серветки паперові|Бумажные платочки|Taschentücher|Chusteczki|Mouchoirs|Pañuelos|Fazzoletti|Kapesníky|Zakdoekjes
handcream|care|care|pcs|-|Hand cream|Крем для рук|Крем для рук|Handcreme|Krem do rąk|Crème mains|Crema de manos|Crema mani|Krém na ruce|Handcrème
sunscreen|care|care|pcs|-|Sunscreen|Сонцезахисний крем|Солнцезащитный крем|Sonnencreme|Krem z filtrem|Crème solaire|Protector solar|Crema solare|Opalovací krém|Zonnebrand
pads|care|care|pcs|-|Sanitary pads|Прокладки|Прокладки|Binden|Podpaski|Serviettes|Compresas|Assorbenti|Vložky|Maandverband
mouthwash|care|care|pcs|-|Mouthwash|Ополіскувач|Ополаскиватель|Mundspülung|Płyn do płukania|Bain de bouche|Enjuague bucal|Collutorio|Ústní voda|Mondwater
floss|care|care|pcs|-|Dental floss|Зубна нитка|Зубная нить|Zahnseide|Nić dentystyczna|Fil dentaire|Hilo dental|Filo interdentale|Zubní nit|Tandzijde
lotion|care|care|pcs|-|Body lotion|Лосьйон для тіла|Лосьон для тела|Bodylotion|Balsam do ciała|Lait corporel|Loción corporal|Latte corpo|Tělové mléko|Bodylotion
comb|care|care|pcs|-|Comb|Гребінець|Расчёска|Kamm|Grzebień|Peigne|Peine|Pettine|Hřeben|Kam
wipes|care|care|pcs|-|Wet wipes|Вологі серветки|Влажные салфетки|Feuchttücher|Chusteczki nawilżane|Lingettes|Toallitas|Salviette|Vlhčené ubrousky|Vochtige doekjes
conditioner|care|care|pcs|-|Conditioner|Кондиціонер для волосся|Бальзам для волос|Spülung|Odżywka|Après-shampooing|Acondicionador|Balsamo|Kondicionér|Conditioner
facewash|care|care|pcs|-|Face wash|Засіб для вмивання|Средство для умывания|Gesichtsreiniger|Żel do mycia twarzy|Nettoyant visage|Limpiador facial|Detergente viso|Čisticí gel|Gezichtsreiniger
diaper|family|care|pcs|-|Diapers|Підгузки|Подгузники|Windeln|Pieluchy|Couches|Pañales|Pannolini|Pleny|Luiers
babyfood|diet|diet|pcs|-|Baby food|Дитяче харчування|Детское питание|Babynahrung|Jedzenie dla niemowląt|Petits pots|Potitos|Omogeneizzati|Dětská výživa|Babyvoeding
formula|diet|diet|pcs|-|Baby formula|Суміш для немовлят|Детская смесь|Säuglingsmilch|Mleko modyfikowane|Lait infantile|Leche infantil|Latte in polvere|Kojenecké mléko|Flesvoeding
babywipe|family|care|pcs|-|Baby wipes|Дитячі серветки|Детские салфетки|Babytücher|Chusteczki dla dzieci|Lingettes bébé|Toallitas bebé|Salviette baby|Dětské ubrousky|Baby doekjes
dogfood|pets|pet|kg|-|Dog food|Корм для собак|Корм для собак|Hundefutter|Karma dla psa|Croquettes chien|Pienso perro|Cibo per cani|Krmivo pro psy|Hondenvoer
litter|pets|pet|pcs|-|Cat litter|Наповнювач|Наполнитель|Katzenstreu|Żwirek|Litière|Arena para gatos|Lettiera|Kočkolit|Kattenbakvulling
dogtreat|pets|pet|pcs|-|Dog treats|Ласощі для собак|Лакомства для собак|Hundesnacks|Przysmaki dla psa|Friandises chien|Snacks perro|Snack per cani|Pamlsky pro psy|Hondensnacks
babyshampoo|family|care|pcs|-|Baby shampoo|Дитячий шампунь|Детский шампунь|Babyshampoo|Szampon dla dzieci|Shampooing bébé|Champú bebé|Shampoo baby|Dětský šampon|Babyshampoo
pacifier|family|care|pcs|-|Pacifier|Пустушка|Соска|Schnuller|Smoczek|Tétine|Chupete|Ciuccio|Dudlík|Fopspeen
babycereal|diet|diet|pcs|-|Baby cereal|Дитяча каша|Детская каша|Babybrei|Kaszka|Céréales bébé|Papilla|Pappa|Dětská kaše|Babypap
catfood|pets|pet|pcs|-|Cat food|Корм для котів|Корм для кошек|Katzenfutter|Karma dla kota|Croquettes chat|Pienso gato|Cibo per gatti|Krmivo pro kočky|Kattenvoer
petshampoo|pets|pet|pcs|-|Pet shampoo|Шампунь для тварин|Шампунь для животных|Tiershampoo|Szampon dla zwierząt|Shampooing animal|Champú mascotas|Shampoo animali|Šampon pro zvířata|Dierenshampoo
leash|pets|pet|pcs|-|Leash|Повідець|Поводок|Leine|Smycz|Laisse|Correa|Guinzaglio|Vodítko|Riem
birdfood|pets|pet|pcs|-|Bird food|Корм для птахів|Корм для птиц|Vogelfutter|Karma dla ptaków|Graines oiseaux|Comida pájaros|Cibo per uccelli|Krmivo pro ptáky|Vogelvoer
fishfood|pets|pet|pcs|-|Fish food|Корм для риб|Корм для рыб|Fischfutter|Pokarm dla ryb|Nourriture poissons|Comida peces|Mangime pesci|Krmivo pro ryby|Visvoer
babycream|family|care|pcs|-|Baby cream|Дитячий крем|Детский крем|Babycreme|Krem dla dzieci|Crème bébé|Crema bebé|Crema baby|Dětský krém|Babycrème
bottle|family|care|pcs|-|Baby bottle|Пляшечка|Бутылочка|Babyflasche|Butelka|Biberon|Biberón|Biberon|Kojenecká lahev|Babyfles
cattreat|pets|pet|pcs|-|Cat treats|Ласощі для котів|Лакомства для кошек|Katzensnacks|Przysmaki dla kota|Friandises chat|Snacks gato|Snack per gatti|Pamlsky pro kočky|Kattensnacks
puppyfood|pets|pet|kg|-|Puppy food|Корм для цуценят|Корм для щенков|Welpenfutter|Karma dla szczeniąt|Croquettes chiot|Pienso cachorro|Cibo per cuccioli|Krmivo pro štěňata|Puppyvoer
pickles|canned|canned|pcs|-|Pickles|Огірки консервовані|Огурцы консервированные|Gurken|Ogórki konserwowe|Cornichons|Pepinillos|Cetriolini|Okurky sterilované|Augurken
jam|canned|canned|pcs|-|Jam|Джем|Джем|Marmelade|Dżem|Confiture|Mermelada|Marmellata|Džem|Jam
ricecakes|diet|diet|pcs|-|Rice cakes|Рисові хлібці|Рисовые хлебцы|Reiswaffeln|Wafle ryżowe|Galettes de riz|Tortitas de arroz|Gallette di riso|Rýžové chlebíčky|Rijstwafels
plate|housewares|housewares|pcs|-|Plate|Тарілка|Тарелка|Teller|Talerz|Assiette|Plato|Piatto|Talíř|Bord
pot|housewares|housewares|pcs|-|Saucepan|Каструля|Кастрюля|Topf|Garnek|Casserole|Cazo|Pentola|Hrnec|Pan
vitamins|pharmacy|pharmacy|pcs|-|Vitamins|Вітаміни|Витамины|Vitamine|Witaminy|Vitamines|Vitaminas|Vitamine|Vitamíny|Vitaminen
plaster|pharmacy|pharmacy|pcs|-|Plasters|Пластир|Пластырь|Pflaster|Plastry|Pansements|Tiritas|Cerotti|Náplasti|Pleisters
socks|clothing|clothing|pcs|-|Socks|Шкарпетки|Носки|Socken|Skarpety|Chaussettes|Calcetines|Calzini|Ponožky|Sokken
tshirt|clothing|clothing|pcs|-|T-shirt|Футболка|Футболка|T-Shirt|Koszulka|T-shirt|Camiseta|Maglietta|Tričko|T-shirt
`.trim();

function parse() {
  const items: QuickItem[] = [];
  const names = new Map<string, Record<CatalogLang, string>>();
  for (const line of RAW.split("\n")) {
    const part = line.split("|");
    if (part.length !== 15) continue;
    const [id, group, categoryId, unit, product, ...labels] = part;
    items.push({
      id,
      group: group as QuickGroup,
      categoryId,
      unit: unit as Unit,
      productId: product === "-" ? undefined : product,
    });
    const record = {} as Record<CatalogLang, string>;
    CATALOG_LANGS.forEach((lang, index) => {
      record[lang] = labels[index] ?? labels[0] ?? id;
    });
    names.set(id, record);
  }
  return { items, names };
}

const parsed = parse();
export const QUICK_ITEMS: QuickItem[] = parsed.items;
const NAMES = parsed.names;
const byId = new Map(QUICK_ITEMS.map((item) => [item.id, item]));

export function quickItem(id: string) {
  return byId.get(id);
}

export function catalogCanonicalName(id: string) {
  return NAMES.get(id)?.en ?? id;
}

export function catalogSearchLabels(id: string) {
  const labels = NAMES.get(id);
  return labels ? Object.values(labels) : [];
}

export function matchQuickName(name: string) {
  const key = normalizeName(name);
  if (!key) return undefined;
  for (const item of QUICK_ITEMS) {
    const labels = NAMES.get(item.id);
    if (normalizeName(item.id) === key) return item;
    if (labels && Object.values(labels).some((label) => normalizeName(label) === key)) return item;
  }
  if (key.length < 3) return undefined;
  let best: { item: QuickItem; score: number } | undefined;
  for (const item of QUICK_ITEMS) {
    const labels = NAMES.get(item.id);
    if (!labels) continue;
    for (const label of Object.values(labels)) {
      const normalized = normalizeName(label);
      if (normalized.length < 3) continue;
      if (!key.includes(normalized) && !normalized.includes(key)) continue;
      const score = Math.min(key.length, normalized.length);
      if (!best || score > best.score) best = { item, score };
    }
  }
  return best?.item;
}

const GROUP_HINTS: [QuickGroup, string[]][] = [
  ["fish", ["fish", "риба", "рыба", "лосось", "лосос", "кревет", "тунец", "тунець", "fisch", "poisson", "pescado", "pesce", "vis"]],
  ["meat", ["meat", "м'ясо", "мясо", "курица", "курка", "фарш", "ковбас", "колбас", "fleisch", "viande", "carne", "vlees"]],
  ["dairy", ["milk", "молоко", "йогурт", "яйц", "яйк", "сир", "сыр", "творог", "milch", "lait", "leche", "latte", "melk"]],
  ["bakery", ["bread", "хліб", "хлеб", "булоч", "булк", "багет", "brot", "pain", "pan", "brood"]],
  ["produce", ["apple", "яблук", "яблок", "овоч", "фрукт", "картоп", "морков", "моркв", "помидор", "томат", "банан"]],
  ["canned", ["canned", "консерв", "джем", "варенн", "pickle"]],
  ["frozen", ["frozen", "заморож", "морожен", "пельмен", "піца", "пицца", "tiefkühl", "surgel"]],
  ["snacks", ["chocolate", "шоколад", "чипс", "чіпс", "печен", "цукер", "конфет", "snack"]],
  ["drinks", ["water", "вода", "сік", "сок", "кава", "кофе", "чай", "tea", "coffee", "cola", "пиво", "вино"]],
  ["diet", ["diet", "дієт", "диет", "без глютен", "gluten", "дитяче харч", "детское питан"]],
  ["paper", ["paper", "папір", "бумаг", "сервет", "салфет", "фольг", "плівк", "пленк"]],
  ["electronics", ["battery", "батарей", "лампоч", "bulb", "заряд"]],
  ["housewares", ["plate", "таріл", "тарел", "каструл", "посуд", "посуда", "стул", "стілец", "стільц", "chair", "мебел", "меблі", "furniture", "диван", "sofa", "шкаф", "шафа", "комод", "крісл", "кресл", "табурет", "stool"]],
  ["pharmacy", ["vitamin", "вітамін", "витамин", "пластир", "пластыр", "аптек", "ліки", "лекар"]],
  ["pets", ["dog", "cat", "собак", "кіш", "кош", "корм для", "наповнювач", "наполнитель"]],
  ["family", ["diaper", "підгуз", "подгуз", "дитяч", "детск", "baby"]],
  ["clothing", ["sock", "шкарпет", "носк", "футболк", "взутт", "обув", "shirt"]],
  ["home", ["soap", "мило", "порошок", "прибиран", "уборк", "detergent"]],
  ["care", ["shampoo", "шампун", "паста", "зубн", "дезодорант"]],
];

const FURNITURE_HINTS = ["стул", "стілец", "стільц", "chair", "мебел", "меблі", "furniture", "диван", "sofa", "шкаф", "шафа", "комод", "крісл", "кресл", "табурет", "stool"];

export function guessGroup(name: string): QuickGroup {
  const key = normalizeName(name);
  for (const [group, hints] of GROUP_HINTS) {
    if (hints.some((hint) => key.includes(normalizeName(hint)))) return group;
  }
  return "pantry";
}

/** Spend category for a free-text line. Furniture stays out of groceries. */
export function guessSpend(name: string): string {
  const key = normalizeName(name);
  if (FURNITURE_HINTS.some((hint) => key.includes(normalizeName(hint)))) return "repair";
  return guessGroup(name);
}

export function quickByProductId(productId: string) {
  const id = productId.trim();
  if (!id) return undefined;
  return QUICK_ITEMS.find((item) => item.productId === id || item.id === id);
}

export function isPlaceholderName(name?: string | null) {
  const text = name?.trim() ?? "";
  return !text || /^item$/i.test(text);
}

const FOOD_GROUPS = new Set(["produce", "dairy", "meat", "fish", "bakery", "pantry", "canned", "snacks", "frozen", "drinks", "diet"]);
const HOME_GROUPS = new Set(["home", "paper", "housewares"]);
const CARE_GROUPS = new Set(["care", "pharmacy", "clothing"]);

export type TripBucket = "groceries" | "home" | "care" | "auto" | "other";

export const LIST_STOPS: ListStop[] = ["shop", "fuel", "barber", "cafe", "other"];

export function defaultStop(bucket: TripBucket): ListStop {
  if (bucket === "auto") return "fuel";
  if (bucket === "other") return "other";
  return "shop";
}

export function stopFor(item: { stop?: string; categoryId?: string; catalogId?: string; customName?: string; productId?: string }, name = ""): ListStop {
  if (item.stop === "shop" || item.stop === "fuel" || item.stop === "barber" || item.stop === "cafe" || item.stop === "other") return item.stop;
  return defaultStop(tripBucket(item, name));
}

export function isPlannedReturn(item: { categoryId?: string }) {
  return item.categoryId === "return" || item.categoryId === "deposit";
}

export function tripBucket(item: { categoryId?: string; catalogId?: string; customName?: string; productId?: string }, name = ""): TripBucket {
  const id = item.categoryId;
  if (id === "transport" || id === "auto") return "auto";
  if (id === "home" || id === "household") return "home";
  if (id === "care" || id === "beauty" || id === "health" || id === "pharmacy" || id === "pets") return "care";
  if (id === "groceries" || id === "pantry" || id === "dining" || id === "coffee") return "groceries";
  if (id === "personal" || id === "other") return "other";
  const section = sectionOf(item, name);
  if (FOOD_GROUPS.has(section)) return "groceries";
  if (HOME_GROUPS.has(section)) return "home";
  if (CARE_GROUPS.has(section)) return "care";
  return "other";
}

export function sectionOf(item: { catalogId?: string; categoryId?: string; customName?: string; productId?: string }, name = "") {
  if (item.catalogId) {
    const quick = byId.get(item.catalogId);
    if (quick) return quick.group;
  }
  const matched = matchQuickName(name);
  if (matched) return matched.group;
  if (item.categoryId && (QUICK_GROUPS as readonly string[]).includes(item.categoryId)) return item.categoryId as QuickGroup;
  if (name.trim()) return guessGroup(name);
  return "pantry";
}

const PRODUCT_CATEGORY = new Map<string, string>();
for (const item of QUICK_ITEMS) {
  if (item.productId) PRODUCT_CATEGORY.set(item.productId, item.categoryId);
}
for (const [id, categoryId] of [["olive", "pantry"], ["towels", "home"], ["dog", "pet"]] as const) {
  PRODUCT_CATEGORY.set(id, categoryId);
}

function agrees(left: string, right?: string) {
  if (!right) return true;
  return catalogCategory(left) === catalogCategory(right);
}

export function categoryForLine(item: { catalogId?: string; productId?: string; categoryId?: string }, productCategory?: string) {
  if (item.catalogId) {
    const quick = byId.get(item.catalogId);
    if (quick && agrees(quick.categoryId, productCategory)) return quick.categoryId;
  }
  if (item.productId) {
    const known = PRODUCT_CATEGORY.get(item.productId);
    if (known && agrees(known, productCategory)) return known;
  }
  if (item.categoryId) return item.categoryId;
  if (productCategory) return productCategory;
  return "pantry";
}

/** Prefer a name-based non-food category when the stored value fell back to groceries. */
export function categoryForNamedLine(
  item: { catalogId?: string; productId?: string; categoryId?: string; customName?: string },
  productCategory?: string,
  name = "",
) {
  const stored = item.categoryId?.trim() || "";
  const label = name.trim() || item.customName?.trim() || "";
  const guessed = label ? guessSpend(label) : "";
  const storedBucket = stored ? catalogCategory(stored) : "";
  const guessedBucket = guessed ? catalogCategory(guessed) : "";
  const productBucket = productCategory ? catalogCategory(productCategory) : "";
  if (!stored || storedBucket === "groceries") {
    if (guessed && guessed !== "pantry" && guessedBucket !== "groceries") return guessed;
    if (productCategory) return productCategory;
    return categoryForLine(item, productCategory);
  }
  if (productBucket && guessedBucket && productBucket === guessedBucket && productBucket !== storedBucket) return productCategory!;
  return stored;
}

export function catalogMessages(lang: string): Record<string, string> {
  const code = (CATALOG_LANGS as readonly string[]).includes(lang) ? (lang as CatalogLang) : "en";
  const out: Record<string, string> = {};
  for (const item of QUICK_ITEMS) {
    out[`quick.item.${item.id}`] = NAMES.get(item.id)?.[code] ?? NAMES.get(item.id)?.en ?? item.id;
  }
  return out;
}

export function readRecent(): string[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string" && byId.has(id)).slice(0, 16) : [];
  } catch {
    return [];
  }
}

export function rememberQuick(id: string) {
  if (typeof localStorage === "undefined" || !byId.has(id)) return;
  const next = [id, ...readRecent().filter((entry) => entry !== id)].slice(0, 16);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}
