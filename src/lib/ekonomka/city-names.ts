/** Display names for radar cities. Keys stay off the shared spec index. Stored place ids remain English. */
const IDS = [
  "Kyiv", "Lviv", "Kharkiv", "Odesa", "Dnipro",
  "Berlin", "Hamburg", "Munich", "Cologne", "Frankfurt",
  "Warsaw", "Krakow", "Gdansk", "Wroclaw",
  "Paris", "Lyon", "Marseille",
  "Madrid", "Barcelona", "Seville",
  "Milan", "Rome", "Verona",
  "Amsterdam", "Rotterdam", "Utrecht",
  "Prague", "Brno",
  "Austin", "New York", "Los Angeles", "Chicago",
  "Toronto", "Montreal", "Vancouver",
  "Vienna", "Innsbruck", "Graz",
  "Brussels", "Antwerp", "Liege",
  "Sofia", "Plovdiv", "Varna",
  "Zagreb", "Split", "Rijeka",
  "Nicosia", "Limassol",
  "Copenhagen", "Aarhus", "Odense",
  "Tallinn", "Tartu",
  "Helsinki", "Tampere", "Turku",
  "Athens", "Thessaloniki",
  "Budapest", "Szeged", "Debrecen",
  "Dublin", "Cork", "Galway",
  "Riga", "Liepaja",
  "Vilnius", "Kaunas",
  "Luxembourg", "Valletta",
  "Lisbon", "Porto",
  "Bucharest", "Cluj-Napoca",
  "Bratislava", "Kosice",
  "Ljubljana", "Maribor",
  "Stockholm", "Gothenburg", "Malmo",
  "Oslo", "Bergen",
  "Bern", "Zurich", "Geneva",
  "Vaduz", "London", "Manchester", "Edinburgh",
  "Reykjavik", "Belgrade", "Novi Sad",
  "Sarajevo", "Tuzla", "Podgorica", "Skopje", "Tirana",
  "Chisinau", "Andorra la Vella", "Monaco", "San Marino", "Vatican City",
] as const;

function table(raw: string, from?: string) {
  const parts = raw.split("|");
  const oblique = from?.split("|");
  const out: Record<string, string> = {};
  IDS.forEach((id, index) => {
    out[`city.${id}`] = parts[index] || id;
    const afterPrep = oblique?.[index];
    if (afterPrep) out[`city.from.${id}`] = afterPrep;
  });
  return out;
}

const en = table(IDS.join("|"));

export const cityNamePatch: Record<string, Record<string, string>> = {
  en,
  uk: table(
    "Київ|Львів|Харків|Одеса|Дніпро|Берлін|Гамбург|Мюнхен|Кельн|Франкфурт|Варшава|Краків|Гданськ|Вроцлав|Париж|Ліон|Марсель|Мадрид|Барселона|Севілья|Мілан|Рим|Верона|Амстердам|Роттердам|Утрехт|Прага|Брно|Остін|Нью-Йорк|Лос-Анджелес|Чикаго|Торонто|Монреаль|Ванкувер|Відень|Інсбрук|Грац|Брюссель|Антверпен|Льєж|Софія|Пловдив|Варна|Загреб|Спліт|Рієка|Нікосія|Лімасол|Копенгаген|Орхус|Оденсе|Таллінн|Тарту|Гельсінкі|Тампере|Турку|Афіни|Салоніки|Будапешт|Сегед|Дебрецен|Дублін|Корк|Голвей|Рига|Лієпая|Вільнюс|Каунас|Люксембург|Валлетта|Лісабон|Порту|Бухарест|Клуж-Напока|Братислава|Кошице|Любляна|Марибор|Стокгольм|Гетеборг|Мальме|Осло|Берген|Берн|Цюрих|Женева|Вадуц|Лондон|Манчестер|Единбург|Рейк'явік|Белград|Новий Сад|Сараєво|Тузла|Подгориця|Скоп'є|Тирана|Кишинів|Андорра-ла-Велья|Монако|Сан-Марино|Ватикан",
    "Києва|Львова|Харкова|Одеси|Дніпра|Берліна|Гамбурга|Мюнхена|Кельна|Франкфурта|Варшави|Кракова|Гданська|Вроцлава|Парижа|Ліона|Марселя|Мадрида|Барселони|Севільї|Мілана|Рима|Верони|Амстердама|Роттердама|Утрехта|Праги|Брно|Остіна|Нью-Йорка|Лос-Анджелеса|Чикаго|Торонто|Монреаля|Ванкувера|Відня|Інсбрука|Граца|Брюсселя|Антверпена|Льєжа|Софії|Пловдива|Варни|Загреба|Спліта|Рієки|Нікосії|Лімасола|Копенгагена|Орхуса|Оденсе|Таллінна|Тарту|Гельсінкі|Тампере|Турку|Афін|Салонік|Будапешта|Сегеда|Дебрецена|Дубліна|Корка|Голвея|Риги|Лієпаї|Вільнюса|Каунаса|Люксембурга|Валлетти|Лісабона|Порту|Бухареста|Клуж-Напоки|Братислави|Кошице|Любляни|Марибора|Стокгольма|Гетеборга|Мальме|Осло|Бергена|Берна|Цюриха|Женеви|Вадуца|Лондона|Манчестера|Единбурга|Рейк'явіка|Белграда|Нового Сада|Сараєва|Тузли|Подгориці|Скоп'є|Тирани|Кишинева|Андорра-ла-Вельї|Монако|Сан-Марино|Ватикана",
  ),
  ru: table(
    "Киев|Львов|Харьков|Одесса|Днепр|Берлин|Гамбург|Мюнхен|Кёльн|Франкфурт|Варшава|Краков|Гданьск|Вроцлав|Париж|Лион|Марсель|Мадрид|Барселона|Севилья|Милан|Рим|Верона|Амстердам|Роттердам|Утрехт|Прага|Брно|Остин|Нью-Йорк|Лос-Анджелес|Чикаго|Торонто|Монреаль|Ванкувер|Вена|Инсбрук|Грац|Брюссель|Антверпен|Льеж|София|Пловдив|Варна|Загреб|Сплит|Риека|Никосия|Лимасол|Копенгаген|Орхус|Оденсе|Таллин|Тарту|Хельсинки|Тампере|Турку|Афины|Салоники|Будапешт|Сегед|Дебрецен|Дублин|Корк|Голуэй|Рига|Лиепая|Вильнюс|Каунас|Люксембург|Валлетта|Лиссабон|Порту|Бухарест|Клуж-Напока|Братислава|Кошице|Любляна|Марибор|Стокгольм|Гётеборг|Мальмё|Осло|Берген|Берн|Цюрих|Женева|Вадуц|Лондон|Манчестер|Эдинбург|Рейкьявик|Белград|Нови-Сад|Сараево|Тузла|Подгорица|Скопье|Тирана|Кишинёв|Андорра-ла-Велья|Монако|Сан-Марино|Ватикан",
    "Киева|Львова|Харькова|Одессы|Днепра|Берлина|Гамбурга|Мюнхена|Кёльна|Франкфурта|Варшавы|Кракова|Гданьска|Вроцлава|Парижа|Лиона|Марселя|Мадрида|Барселоны|Севильи|Милана|Рима|Вероны|Амстердама|Роттердама|Утрехта|Праги|Брно|Остина|Нью-Йорка|Лос-Анджелеса|Чикаго|Торонто|Монреаля|Ванкувера|Вены|Инсбрука|Граца|Брюсселя|Антверпена|Льежа|Софии|Пловдива|Варны|Загреба|Сплита|Риеки|Никосии|Лимасола|Копенгагена|Орхуса|Оденсе|Таллина|Тарту|Хельсинки|Тампере|Турку|Афин|Салоник|Будапешта|Сегеда|Дебрецена|Дублина|Корка|Голуэя|Риги|Лиепаи|Вильнюса|Каунаса|Люксембурга|Валлетты|Лиссабона|Порту|Бухареста|Клуж-Напоки|Братиславы|Кошице|Любляны|Марибора|Стокгольма|Гётеборга|Мальмё|Осло|Бергена|Берна|Цюриха|Женевы|Вадуца|Лондона|Манчестера|Эдинбурга|Рейкьявика|Белграда|Нови-Сада|Сараева|Тузлы|Подгорицы|Скопье|Тираны|Кишинёва|Андорра-ла-Вельи|Монако|Сан-Марино|Ватикана",
  ),
  de: table("Kiew|Lwiw|Charkiw|Odessa|Dnipro|Berlin|Hamburg|München|Köln|Frankfurt|Warschau|Krakau|Danzig|Breslau|Paris|Lyon|Marseille|Madrid|Barcelona|Sevilla|Mailand|Rom|Verona|Amsterdam|Rotterdam|Utrecht|Prag|Brünn|Austin|New York|Los Angeles|Chicago|Toronto|Montreal|Vancouver|Wien|Innsbruck|Graz|Brüssel|Antwerpen|Lüttich|Sofia|Plowdiw|Warna|Zagreb|Split|Rijeka|Nikosia|Limassol|Kopenhagen|Aarhus|Odense|Tallinn|Tartu|Helsinki|Tampere|Turku|Athen|Thessaloniki|Budapest|Szeged|Debrecen|Dublin|Cork|Galway|Riga|Liepāja|Vilnius|Kaunas|Luxemburg|Valletta|Lissabon|Porto|Bukarest|Klausenburg|Bratislava|Kaschau|Ljubljana|Maribor|Stockholm|Göteborg|Malmö|Oslo|Bergen|Bern|Zürich|Genf|Vaduz|London|Manchester|Edinburgh|Reykjavík|Belgrad|Novi Sad|Sarajevo|Tuzla|Podgorica|Skopje|Tirana|Chișinău|Andorra la Vella|Monaco|San Marino|Vatikanstadt"),
  pl: table(
    "Kijów|Lwów|Charków|Odessa|Dniepr|Berlin|Hamburg|Monachium|Kolonia|Frankfurt|Warszawa|Kraków|Gdańsk|Wrocław|Paryż|Lyon|Marsylia|Madryt|Barcelona|Sewilla|Mediolan|Rzym|Werona|Amsterdam|Rotterdam|Utrecht|Praga|Brno|Austin|Nowy Jork|Los Angeles|Chicago|Toronto|Montreal|Vancouver|Wiedeń|Innsbruck|Graz|Bruksela|Antwerpia|Liège|Sofia|Płowdiw|Warna|Zagrzeb|Split|Rijeka|Nikozja|Limassol|Kopenhaga|Aarhus|Odense|Tallinn|Tartu|Helsinki|Tampere|Turku|Ateny|Saloniki|Budapeszt|Segedyn|Debreczyn|Dublin|Cork|Galway|Ryga|Lipawa|Wilno|Kowno|Luksemburg|Valletta|Lizbona|Porto|Bukareszt|Kluż-Napoka|Bratysława|Koszyce|Lublana|Maribor|Sztokholm|Göteborg|Malmö|Oslo|Bergen|Berno|Zurych|Genewa|Vaduz|Londyn|Manchester|Edynburg|Reykjavík|Belgrad|Nowy Sad|Sarajewo|Tuzla|Podgorica|Skopje|Tirana|Kiszyniów|Andora|Monako|San Marino|Watykan",
    "Kijowa|Lwowa|Charkowa|Odessy|Dniepru|Berlina|Hamburga|Monachium|Kolonii|Frankfurtu|Warszawy|Krakowa|Gdańska|Wrocławia|Paryża|Lyonu|Marsylii|Madrytu|Barcelony|Sewilli|Mediolanu|Rzymu|Werony|Amsterdamu|Rotterdamu|Utrechtu|Pragi|Brna|Austin|Nowego Jorku|Los Angeles|Chicago|Toronto|Montrealu|Vancouver|Wiednia|Innsbrucku|Grazu|Brukseli|Antwerpii|Liège|Sofii|Płowdiwu|Warny|Zagrzebia|Splitu|Rijeki|Nikozji|Limassolu|Kopenhagi|Aarhus|Odense|Tallinna|Tartu|Helsinek|Tampere|Turku|Aten|Salonik|Budapesztu|Segedyna|Debreczyna|Dublina|Corku|Galway|Rygi|Lipawy|Wilna|Kowna|Luksemburga|Valletty|Lizbony|Porto|Bukaresztu|Klużu-Napoki|Bratysławy|Koszyc|Lublany|Mariboru|Sztokholmu|Göteborga|Malmö|Oslo|Bergen|Berna|Zurychu|Genewy|Vaduz|Londynu|Manchesteru|Edynburga|Reykjavíku|Belgradu|Nowego Sadu|Sarajewa|Tuzli|Podgoricy|Skopje|Tirany|Kiszyniowa|Andory|Monako|San Marino|Watykanu",
  ),
  fr: table("Kiev|Lviv|Kharkiv|Odessa|Dnipro|Berlin|Hambourg|Munich|Cologne|Francfort|Varsovie|Cracovie|Gdańsk|Wrocław|Paris|Lyon|Marseille|Madrid|Barcelone|Séville|Milan|Rome|Vérone|Amsterdam|Rotterdam|Utrecht|Prague|Brno|Austin|New York|Los Angeles|Chicago|Toronto|Montréal|Vancouver|Vienne|Innsbruck|Graz|Bruxelles|Anvers|Liège|Sofia|Plovdiv|Varna|Zagreb|Split|Rijeka|Nicosie|Limassol|Copenhague|Aarhus|Odense|Tallinn|Tartu|Helsinki|Tampere|Turku|Athènes|Thessalonique|Budapest|Szeged|Debrecen|Dublin|Cork|Galway|Riga|Liepaja|Vilnius|Kaunas|Luxembourg|La Valette|Lisbonne|Porto|Bucarest|Cluj-Napoca|Bratislava|Košice|Ljubljana|Maribor|Stockholm|Göteborg|Malmö|Oslo|Bergen|Berne|Zurich|Genève|Vaduz|Londres|Manchester|Édimbourg|Reykjavik|Belgrade|Novi Sad|Sarajevo|Tuzla|Podgorica|Skopje|Tirana|Chișinău|Andorre-la-Vieille|Monaco|Saint-Marin|Cité du Vatican"),
  es: table("Kiev|Leópolis|Járkov|Odesa|Dnipró|Berlín|Hamburgo|Múnich|Colonia|Fráncfort|Varsovia|Cracovia|Gdansk|Breslavia|París|Lyon|Marsella|Madrid|Barcelona|Sevilla|Milán|Roma|Verona|Ámsterdam|Róterdam|Utrecht|Praga|Brno|Austin|Nueva York|Los Ángeles|Chicago|Toronto|Montreal|Vancouver|Viena|Innsbruck|Graz|Bruselas|Amberes|Lieja|Sofía|Plovdiv|Varna|Zagreb|Split|Rijeka|Nicosia|Limassol|Copenhague|Aarhus|Odense|Tallin|Tartu|Helsinki|Tampere|Turku|Atenas|Salónica|Budapest|Szeged|Debrecen|Dublín|Cork|Galway|Riga|Liepaja|Vilna|Kaunas|Luxemburgo|La Valeta|Lisboa|Oporto|Bucarest|Cluj-Napoca|Bratislava|Košice|Liubliana|Maribor|Estocolmo|Gotemburgo|Malmö|Oslo|Bergen|Berna|Zúrich|Ginebra|Vaduz|Londres|Mánchester|Edimburgo|Reikiavik|Belgrado|Novi Sad|Sarajevo|Tuzla|Podgorica|Skopie|Tirana|Chisináu|Andorra la Vieja|Mónaco|San Marino|Ciudad del Vaticano"),
  it: table("Kiev|Leopoli|Kharkiv|Odessa|Dnipro|Berlino|Amburgo|Monaco di Baviera|Colonia|Francoforte|Varsavia|Cracovia|Danzica|Breslavia|Parigi|Lione|Marsiglia|Madrid|Barcellona|Siviglia|Milano|Roma|Verona|Amsterdam|Rotterdam|Utrecht|Praga|Brno|Austin|New York|Los Angeles|Chicago|Toronto|Montreal|Vancouver|Vienna|Innsbruck|Graz|Bruxelles|Anversa|Liegi|Sofia|Plovdiv|Varna|Zagabria|Spalato|Fiume|Nicosia|Limassol|Copenaghen|Aarhus|Odense|Tallinn|Tartu|Helsinki|Tampere|Turku|Atene|Salonicco|Budapest|Seghedino|Debrecen|Dublino|Cork|Galway|Riga|Liepaja|Vilnius|Kaunas|Lussemburgo|La Valletta|Lisbona|Porto|Bucarest|Cluj-Napoca|Bratislava|Košice|Lubiana|Maribor|Stoccolma|Göteborg|Malmö|Oslo|Bergen|Berna|Zurigo|Ginevra|Vaduz|Londra|Manchester|Edimburgo|Reykjavík|Belgrado|Novi Sad|Sarajevo|Tuzla|Podgorica|Skopje|Tirana|Chișinău|Andorra la Vella|Monaco|San Marino|Città del Vaticano"),
  cs: table(
    "Kyjev|Lvov|Charkov|Oděsa|Dnipro|Berlín|Hamburk|Mnichov|Kolín|Frankfurt|Varšava|Krakov|Gdaňsk|Vratislav|Paříž|Lyon|Marseille|Madrid|Barcelona|Sevilla|Milán|Řím|Verona|Amsterdam|Rotterdam|Utrecht|Praha|Brno|Austin|New York|Los Angeles|Chicago|Toronto|Montreal|Vancouver|Vídeň|Innsbruck|Štýrský Hradec|Brusel|Antverpy|Lutych|Sofie|Plovdiv|Varna|Záhřeb|Split|Rijeka|Nikósie|Limassol|Kodaň|Aarhus|Odense|Tallinn|Tartu|Helsinky|Tampere|Turku|Athény|Soluň|Budapešť|Segedín|Debrecín|Dublin|Cork|Galway|Riga|Liepāja|Vilnius|Kaunas|Lucemburk|Valletta|Lisabon|Porto|Bukurešť|Kluž|Bratislava|Košice|Lublaň|Maribor|Stockholm|Göteborg|Malmö|Oslo|Bergen|Bern|Curych|Ženeva|Vaduz|Londýn|Manchester|Edinburgh|Reykjavík|Bělehrad|Novi Sad|Sarajevo|Tuzla|Podgorica|Skopje|Tirana|Kišiněv|Andorra la Vella|Monako|San Marino|Vatikán",
    "Kyjeva|Lvova|Charkova|Oděsy|Dnipra|Berlína|Hamburku|Mnichova|Kolína|Frankfurtu|Varšavy|Krakova|Gdaňsku|Vratislavi|Paříže|Lyonu|Marseille|Madridu|Barcelony|Sevilly|Milána|Říma|Verony|Amsterdamu|Rotterdamu|Utrechtu|Prahy|Brna|Austinu|New Yorku|Los Angeles|Chicaga|Toronta|Montrealu|Vancouveru|Vídně|Innsbrucku|Štýrského Hradce|Bruselu|Antverp|Lutychu|Sofie|Plovdivu|Varny|Záhřebu|Splitu|Rijeky|Nikósie|Limassolu|Kodaně|Aarhusu|Odense|Tallinnu|Tartu|Helsink|Tampere|Turku|Athén|Soluně|Budapešti|Segedína|Debrecínu|Dublinu|Corku|Galway|Rigy|Liepāji|Vilniusu|Kaunasu|Lucemburku|Valletty|Lisabonu|Porta|Bukurešti|Kluže|Bratislavy|Košic|Lublaně|Mariboru|Stockholmu|Göteborgu|Malmö|Osla|Bergenu|Bernu|Curychu|Ženevy|Vaduzu|Londýna|Manchesteru|Edinburghu|Reykjavíku|Bělehradu|Nového Sadu|Sarajeva|Tuzly|Podgorici|Skopje|Tirany|Kišiněva|Andorry la Vella|Monaka|San Marina|Vatikánu",
  ),
  nl: table("Kiev|Lviv|Charkov|Odessa|Dnipro|Berlijn|Hamburg|München|Keulen|Frankfurt|Warschau|Krakau|Danzig|Wrocław|Parijs|Lyon|Marseille|Madrid|Barcelona|Sevilla|Milaan|Rome|Verona|Amsterdam|Rotterdam|Utrecht|Praag|Brno|Austin|New York|Los Angeles|Chicago|Toronto|Montreal|Vancouver|Wenen|Innsbruck|Graz|Brussel|Antwerpen|Luik|Sofia|Plovdiv|Varna|Zagreb|Split|Rijeka|Nicosia|Limassol|Kopenhagen|Aarhus|Odense|Tallinn|Tartu|Helsinki|Tampere|Turku|Athene|Thessaloniki|Boedapest|Szeged|Debrecen|Dublin|Cork|Galway|Riga|Liepaja|Vilnius|Kaunas|Luxemburg|Valletta|Lissabon|Porto|Boekarest|Cluj-Napoca|Bratislava|Košice|Ljubljana|Maribor|Stockholm|Göteborg|Malmö|Oslo|Bergen|Bern|Zürich|Genève|Vaduz|Londen|Manchester|Edinburgh|Reykjavik|Belgrado|Novi Sad|Sarajevo|Tuzla|Podgorica|Skopje|Tirana|Chisinau|Andorra la Vella|Monaco|San Marino|Vaticaanstad"),
};

const weinheimNames: Record<string, { name: string; from?: string }> = {
  en: { name: "Weinheim" },
  uk: { name: "Вайнгайм", from: "Вайнгайма" },
  ru: { name: "Вайнхайм", from: "Вайнхайма" },
  de: { name: "Weinheim" },
  pl: { name: "Weinheim", from: "Weinheimu" },
  fr: { name: "Weinheim" },
  es: { name: "Weinheim" },
  it: { name: "Weinheim" },
  cs: { name: "Weinheim", from: "Weinheimu" },
  nl: { name: "Weinheim" },
};

for (const [lang, labels] of Object.entries(weinheimNames)) {
  const table = cityNamePatch[lang];
  if (!table) continue;
  table["city.Weinheim"] = labels.name;
  if (labels.from) table["city.from.Weinheim"] = labels.from;
}

export function canonicalCityId(name: string) {
  const key = name.trim().toLowerCase();
  if (key === "weinheim" || key === "вайнхайм" || key === "ванхайм" || key === "вайнхайма" || key === "вайнгайм" || key === "вайнгайма") return "Weinheim";
  return name.trim();
}
