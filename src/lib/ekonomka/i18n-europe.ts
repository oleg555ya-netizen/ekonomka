const CODES = [
  "AT", "BE", "BG", "HR", "CY", "DK", "EE", "FI", "GR", "HU",
  "IE", "LV", "LT", "LU", "MT", "PT", "RO", "SK", "SI", "SE",
  "NO", "CH", "LI", "GB", "IS", "RS", "BA", "ME", "MK", "AL",
  "MD", "AD", "MC", "SM", "VA",
] as const;

function countries(names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  CODES.forEach((code, index) => {
    out[`country.${code}`] = names[index] ?? code;
  });
  return out;
}

const ALL_CODES = [
  "UA", "DE", "PL", "FR", "ES", "IT", "NL", "CZ", "US", "CA",
  ...CODES,
] as const;

function allCountries(names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  ALL_CODES.forEach((code, index) => {
    out[`country.${code}`] = names[index] ?? code;
  });
  return out;
}

/** New country names only. Spread after each existing dictionary so old keys stay put. */
export const countryNamePatch: Record<string, Record<string, string>> = {
  en: countries(["Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Denmark", "Estonia", "Finland", "Greece", "Hungary", "Ireland", "Latvia", "Lithuania", "Luxembourg", "Malta", "Portugal", "Romania", "Slovakia", "Slovenia", "Sweden", "Norway", "Switzerland", "Liechtenstein", "United Kingdom", "Iceland", "Serbia", "Bosnia and Herzegovina", "Montenegro", "North Macedonia", "Albania", "Moldova", "Andorra", "Monaco", "San Marino", "Vatican City"]),
  uk: countries(["Австрія", "Бельгія", "Болгарія", "Хорватія", "Кіпр", "Данія", "Естонія", "Фінляндія", "Греція", "Угорщина", "Ірландія", "Латвія", "Литва", "Люксембург", "Мальта", "Португалія", "Румунія", "Словаччина", "Словенія", "Швеція", "Норвегія", "Швейцарія", "Ліхтенштейн", "Велика Британія", "Ісландія", "Сербія", "Боснія і Герцеговина", "Чорногорія", "Північна Македонія", "Албанія", "Молдова", "Андорра", "Монако", "Сан-Марино", "Ватикан"]),
  ru: countries(["Австрия", "Бельгия", "Болгария", "Хорватия", "Кипр", "Дания", "Эстония", "Финляндия", "Греция", "Венгрия", "Ирландия", "Латвия", "Литва", "Люксембург", "Мальта", "Португалия", "Румыния", "Словакия", "Словения", "Швеция", "Норвегия", "Швейцария", "Лихтенштейн", "Великобритания", "Исландия", "Сербия", "Босния и Герцеговина", "Черногория", "Северная Македония", "Албания", "Молдова", "Андорра", "Монако", "Сан-Марино", "Ватикан"]),
  de: countries(["Österreich", "Belgien", "Bulgarien", "Kroatien", "Zypern", "Dänemark", "Estland", "Finnland", "Griechenland", "Ungarn", "Irland", "Lettland", "Litauen", "Luxemburg", "Malta", "Portugal", "Rumänien", "Slowakei", "Slowenien", "Schweden", "Norwegen", "Schweiz", "Liechtenstein", "Vereinigtes Königreich", "Island", "Serbien", "Bosnien und Herzegowina", "Montenegro", "Nordmazedonien", "Albanien", "Moldau", "Andorra", "Monaco", "San Marino", "Vatikanstadt"]),
  pl: countries(["Austria", "Belgia", "Bułgaria", "Chorwacja", "Cypr", "Dania", "Estonia", "Finlandia", "Grecja", "Węgry", "Irlandia", "Łotwa", "Litwa", "Luksemburg", "Malta", "Portugalia", "Rumunia", "Słowacja", "Słowenia", "Szwecja", "Norwegia", "Szwajcaria", "Liechtenstein", "Wielka Brytania", "Islandia", "Serbia", "Bośnia i Hercegowina", "Czarnogóra", "Macedonia Północna", "Albania", "Mołdawia", "Andora", "Monako", "San Marino", "Watykan"]),
  fr: countries(["Autriche", "Belgique", "Bulgarie", "Croatie", "Chypre", "Danemark", "Estonie", "Finlande", "Grèce", "Hongrie", "Irlande", "Lettonie", "Lituanie", "Luxembourg", "Malte", "Portugal", "Roumanie", "Slovaquie", "Slovénie", "Suède", "Norvège", "Suisse", "Liechtenstein", "Royaume-Uni", "Islande", "Serbie", "Bosnie-Herzégovine", "Monténégro", "Macédoine du Nord", "Albanie", "Moldavie", "Andorre", "Monaco", "Saint-Marin", "Vatican"]),
  es: countries(["Austria", "Bélgica", "Bulgaria", "Croacia", "Chipre", "Dinamarca", "Estonia", "Finlandia", "Grecia", "Hungría", "Irlanda", "Letonia", "Lituania", "Luxemburgo", "Malta", "Portugal", "Rumanía", "Eslovaquia", "Eslovenia", "Suecia", "Noruega", "Suiza", "Liechtenstein", "Reino Unido", "Islandia", "Serbia", "Bosnia y Herzegovina", "Montenegro", "Macedonia del Norte", "Albania", "Moldavia", "Andorra", "Mónaco", "San Marino", "Ciudad del Vaticano"]),
  it: countries(["Austria", "Belgio", "Bulgaria", "Croazia", "Cipro", "Danimarca", "Estonia", "Finlandia", "Grecia", "Ungheria", "Irlanda", "Lettonia", "Lituania", "Lussemburgo", "Malta", "Portogallo", "Romania", "Slovacchia", "Slovenia", "Svezia", "Norvegia", "Svizzera", "Liechtenstein", "Regno Unito", "Islanda", "Serbia", "Bosnia ed Erzegovina", "Montenegro", "Macedonia del Nord", "Albania", "Moldavia", "Andorra", "Monaco", "San Marino", "Città del Vaticano"]),
  cs: countries(["Rakousko", "Belgie", "Bulharsko", "Chorvatsko", "Kypr", "Dánsko", "Estonsko", "Finsko", "Řecko", "Maďarsko", "Irsko", "Lotyšsko", "Litva", "Lucembursko", "Malta", "Portugalsko", "Rumunsko", "Slovensko", "Slovinsko", "Švédsko", "Norsko", "Švýcarsko", "Lichtenštejnsko", "Spojené království", "Island", "Srbsko", "Bosna a Hercegovina", "Černá Hora", "Severní Makedonie", "Albánie", "Moldavsko", "Andorra", "Monako", "San Marino", "Vatikán"]),
  nl: countries(["Oostenrijk", "België", "Bulgarije", "Kroatië", "Cyprus", "Denemarken", "Estland", "Finland", "Griekenland", "Hongarije", "Ierland", "Letland", "Litouwen", "Luxemburg", "Malta", "Portugal", "Roemenië", "Slowakije", "Slovenië", "Zweden", "Noorwegen", "Zwitserland", "Liechtenstein", "Verenigd Koninkrijk", "IJsland", "Servië", "Bosnië en Herzegovina", "Montenegro", "Noord-Macedonië", "Albanië", "Moldavië", "Andorra", "Monaco", "San Marino", "Vaticaanstad"]),
};

const UI_KEYS = [
  "nav.home", "nav.cart", "nav.wallet", "nav.insights", "nav.add", "nav.sections",
  "common.back", "common.settings", "common.save", "common.close", "common.add", "common.all", "common.remove",
  "home.today", "home.pantry", "home.live", "home.spentHint", "home.cartHint",
  "onb.language", "onb.where", "onb.country", "onb.budgetTitle",
  "set.language", "set.title", "set.asAuthor", "set.asHousehold",
  "deals.refresh", "deals.pickCity", "deals.list", "deals.locations",
  "list.fillStock", "list.frequent", "list.toStore",
] as const;

function ui(values: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  UI_KEYS.forEach((key, index) => {
    out[key] = values[index] ?? key;
  });
  return out;
}

function pack(shell: string[], countryList: string[]): Record<string, string> {
  return { ...ui(shell), ...allCountries(countryList) };
}

export const europeLanguagePacks: Record<string, Record<string, string>> = {
  sv: pack(
    ["Hem", "Kundvagn", "Plånbok", "Analys", "Lägg till", "Avsnitt", "Tillbaka", "Inställningar", "Spara", "Stäng", "Lägg till", "Alla", "Ta bort", "Idag", "Förråd", "Budget", "Bokat den här perioden", "Planerat i korgen", "Språk", "Var handlar du?", "Vilket land?", "Budget och valuta", "Språk", "Inställningar", "Som författaren ser", "Som familjen ser", "Uppdatera", "Stad", "Erbjudandelista", "Platser", "Fyll från förrådet", "Vanliga varor", "Till butiken"],
    ["Ukraina", "Tyskland", "Polen", "Frankrike", "Spanien", "Italien", "Nederländerna", "Tjeckien", "USA", "Kanada", "Österrike", "Belgien", "Bulgarien", "Kroatien", "Cypern", "Danmark", "Estland", "Finland", "Grekland", "Ungern", "Irland", "Lettland", "Litauen", "Luxemburg", "Malta", "Portugal", "Rumänien", "Slovakien", "Slovenien", "Sverige", "Norge", "Schweiz", "Liechtenstein", "Storbritannien", "Island", "Serbien", "Bosnien och Hercegovina", "Montenegro", "Nordmakedonien", "Albanien", "Moldavien", "Andorra", "Monaco", "San Marino", "Vatikanstaten"],
  ),
  da: pack(
    ["Hjem", "Kurv", "Tegnebog", "Analyse", "Tilføj", "Afsnit", "Tilbage", "Indstillinger", "Gem", "Luk", "Tilføj", "Alle", "Fjern", "I dag", "Forråd", "Budget", "Bogført i perioden", "Planlagt i kurven", "Sprog", "Hvor handler du?", "Hvilket land?", "Budget og valuta", "Sprog", "Indstillinger", "Som forfatteren ser", "Som familien ser", "Opdater", "By", "Tilbudsliste", "Steder", "Fyld fra forrådet", "Hyppige varer", "Til butikken"],
    ["Ukraine", "Tyskland", "Polen", "Frankrig", "Spanien", "Italien", "Nederlandene", "Tjekkiet", "USA", "Canada", "Østrig", "Belgien", "Bulgarien", "Kroatien", "Cypern", "Danmark", "Estland", "Finland", "Grækenland", "Ungarn", "Irland", "Letland", "Litauen", "Luxembourg", "Malta", "Portugal", "Rumænien", "Slovakiet", "Slovenien", "Sverige", "Norge", "Schweiz", "Liechtenstein", "Storbritannien", "Island", "Serbien", "Bosnien-Hercegovina", "Montenegro", "Nordmakedonien", "Albanien", "Moldova", "Andorra", "Monaco", "San Marino", "Vatikanstaten"],
  ),
  nb: pack(
    ["Hjem", "Handlekurv", "Lommebok", "Analyse", "Legg til", "Deler", "Tilbake", "Innstillinger", "Lagre", "Lukk", "Legg til", "Alle", "Fjern", "I dag", "Lager", "Budsjett", "Ført denne perioden", "Planlagt i kurven", "Språk", "Hvor handler du?", "Hvilket land?", "Budsjett og valuta", "Språk", "Innstillinger", "Slik forfatteren ser", "Slik familien ser", "Oppdater", "By", "Tilbudsliste", "Steder", "Fyll fra lageret", "Vanlige varer", "Til butikken"],
    ["Ukraina", "Tyskland", "Polen", "Frankrike", "Spania", "Italia", "Nederland", "Tsjekkia", "USA", "Canada", "Østerrike", "Belgia", "Bulgaria", "Kroatia", "Kypros", "Danmark", "Estland", "Finland", "Hellas", "Ungarn", "Irland", "Latvia", "Litauen", "Luxembourg", "Malta", "Portugal", "Romania", "Slovakia", "Slovenia", "Sverige", "Norge", "Sveits", "Liechtenstein", "Storbritannia", "Island", "Serbia", "Bosnia-Hercegovina", "Montenegro", "Nord-Makedonia", "Albania", "Moldova", "Andorra", "Monaco", "San Marino", "Vatikanstaten"],
  ),
  fi: pack(
    ["Koti", "Kori", "Lompakko", "Analyysi", "Lisää", "Osiot", "Takaisin", "Asetukset", "Tallenna", "Sulje", "Lisää", "Kaikki", "Poista", "Tänään", "Varasto", "Budjetti", "Kirjattu kaudella", "Suunniteltu korissa", "Kieli", "Missä ostat?", "Mikä maa?", "Budjetti ja valuutta", "Kieli", "Asetukset", "Kuten tekijä näkee", "Kuten perhe näkee", "Päivitä", "Kaupunki", "Tarjouslista", "Paikat", "Täytä varastosta", "Usein ostetut", "Kauppaan"],
    ["Ukraina", "Saksa", "Puola", "Ranska", "Espanja", "Italia", "Alankomaat", "Tšekki", "Yhdysvallat", "Kanada", "Itävalta", "Belgia", "Bulgaria", "Kroatia", "Kypros", "Tanska", "Viro", "Suomi", "Kreikka", "Unkari", "Irlanti", "Latvia", "Liettua", "Luxemburg", "Malta", "Portugali", "Romania", "Slovakia", "Slovenia", "Ruotsi", "Norja", "Sveitsi", "Liechtenstein", "Yhdistynyt kuningaskunta", "Islanti", "Serbia", "Bosnia ja Hertsegovina", "Montenegro", "Pohjois-Makedonia", "Albania", "Moldova", "Andorra", "Monaco", "San Marino", "Vatikaanivaltio"],
  ),
  et: pack(
    ["Avaleht", "Ostukorv", "Rahakott", "Analüüs", "Lisa", "Jaotised", "Tagasi", "Seaded", "Salvesta", "Sulge", "Lisa", "Kõik", "Eemalda", "Täna", "Varu", "Eelarve", "Kirja pandud sel perioodil", "Korvis plaanitud", "Keel", "Kus ostad?", "Milline riik?", "Eelarve ja valuuta", "Keel", "Seaded", "Nagu autor näeb", "Nagu pere näeb", "Värskenda", "Linn", "Pakkumiste loend", "Kohad", "Täida varust", "Sagedased kaubad", "Poodi"],
    ["Ukraina", "Saksamaa", "Poola", "Prantsusmaa", "Hispaania", "Itaalia", "Holland", "Tšehhi", "USA", "Kanada", "Austria", "Belgia", "Bulgaaria", "Horvaatia", "Küpros", "Taani", "Eesti", "Soome", "Kreeka", "Ungari", "Iirimaa", "Läti", "Leedu", "Luksemburg", "Malta", "Portugal", "Rumeenia", "Slovakkia", "Sloveenia", "Rootsi", "Norra", "Šveits", "Liechtenstein", "Ühendkuningriik", "Island", "Serbia", "Bosnia ja Hertsegoviina", "Montenegro", "Põhja-Makedoonia", "Albaania", "Moldova", "Andorra", "Monaco", "San Marino", "Vatikan"],
  ),
  lv: pack(
    ["Sākums", "Grozs", "Maks", "Analīze", "Pievienot", "Sadaļas", "Atpakaļ", "Iestatījumi", "Saglabāt", "Aizvērt", "Pievienot", "Visi", "Noņemt", "Šodien", "Krājumi", "Budžets", "Ierakstīts šajā periodā", "Ieplānots grozā", "Valoda", "Kur pērkat?", "Kura valsts?", "Budžets un valūta", "Valoda", "Iestatījumi", "Kā redz autors", "Kā redz ģimene", "Atjaunināt", "Pilsēta", "Akciju saraksts", "Vietas", "Aizpildīt no krājumiem", "Biežās preces", "Uz veikalu"],
    ["Ukraina", "Vācija", "Polija", "Francija", "Spānija", "Itālija", "Nīderlande", "Čehija", "ASV", "Kanāda", "Austrija", "Beļģija", "Bulgārija", "Horvātija", "Kipra", "Dānija", "Igaunija", "Somija", "Grieķija", "Ungārija", "Īrija", "Latvija", "Lietuva", "Luksemburga", "Malta", "Portugāle", "Rumānija", "Slovākija", "Slovēnija", "Zviedrija", "Norvēģija", "Šveice", "Lihtenšteina", "Apvienotā Karaliste", "Islande", "Serbija", "Bosnija un Hercegovina", "Melnkalne", "Ziemeļmaķedonija", "Albānija", "Moldova", "Andora", "Monako", "Sanmarīno", "Vatikāns"],
  ),
  lt: pack(
    ["Pradžia", "Krepšelis", "Piniginė", "Analizė", "Pridėti", "Skyriai", "Atgal", "Nustatymai", "Išsaugoti", "Uždaryti", "Pridėti", "Visi", "Pašalinti", "Šiandien", "Atsargos", "Biudžetas", "Įrašyta šiuo laikotarpiu", "Suplanuota krepšelyje", "Kalba", "Kur perkate?", "Kuri šalis?", "Biudžetas ir valiuta", "Kalba", "Nustatymai", "Kaip mato autorius", "Kaip mato šeima", "Atnaujinti", "Miestas", "Akcijų sąrašas", "Vietos", "Užpildyti iš atsargų", "Dažnos prekės", "Į parduotuvę"],
    ["Ukraina", "Vokietija", "Lenkija", "Prancūzija", "Ispanija", "Italija", "Nyderlandai", "Čekija", "JAV", "Kanada", "Austrija", "Belgija", "Bulgarija", "Kroatija", "Kipras", "Danija", "Estija", "Suomija", "Graikija", "Vengrija", "Airija", "Latvija", "Lietuva", "Liuksemburgas", "Malta", "Portugalija", "Rumunija", "Slovakija", "Slovėnija", "Švedija", "Norvegija", "Šveicarija", "Lichtenšteinas", "Jungtinė Karalystė", "Islandija", "Serbija", "Bosnija ir Hercegovina", "Juodkalnija", "Šiaurės Makedonija", "Albanija", "Moldova", "Andora", "Monakas", "San Marinas", "Vatikanas"],
  ),
  sk: pack(
    ["Domov", "Košík", "Peňaženka", "Analýza", "Pridať", "Časti", "Späť", "Nastavenia", "Uložiť", "Zavrieť", "Pridať", "Všetko", "Odstrániť", "Dnes", "Zásoby", "Rozpočet", "Zaznamenané v období", "Naplánované v košíku", "Jazyk", "Kde nakupujete?", "Ktorá krajina?", "Rozpočet a mena", "Jazyk", "Nastavenia", "Ako vidí autor", "Ako vidí rodina", "Obnoviť", "Mesto", "Zoznam akcií", "Miesta", "Doplniť zo zásob", "Časté tovary", "Do obchodu"],
    ["Ukrajina", "Nemecko", "Poľsko", "Francúzsko", "Španielsko", "Taliansko", "Holandsko", "Česko", "USA", "Kanada", "Rakúsko", "Belgicko", "Bulharsko", "Chorvátsko", "Cyprus", "Dánsko", "Estónsko", "Fínsko", "Grécko", "Maďarsko", "Írsko", "Lotyšsko", "Litva", "Luxembursko", "Malta", "Portugalsko", "Rumunsko", "Slovensko", "Slovinsko", "Švédsko", "Nórsko", "Švajčiarsko", "Lichtenštajnsko", "Spojené kráľovstvo", "Island", "Srbsko", "Bosna a Hercegovina", "Čierna Hora", "Severné Macedónsko", "Albánsko", "Moldavsko", "Andorra", "Monako", "San Maríno", "Vatikán"],
  ),
  sl: pack(
    ["Domov", "Košarica", "Denarnica", "Analiza", "Dodaj", "Razdelki", "Nazaj", "Nastavitve", "Shrani", "Zapri", "Dodaj", "Vse", "Odstrani", "Danes", "Zaloge", "Proračun", "Zabeleženo v obdobju", "Načrtovano v košarici", "Jezik", "Kje kupujete?", "Katera država?", "Proračun in valuta", "Jezik", "Nastavitve", "Kot vidi avtor", "Kot vidi družina", "Osveži", "Mesto", "Seznam akcij", "Lokacije", "Napolni iz zalog", "Pogosti izdelki", "V trgovino"],
    ["Ukrajina", "Nemčija", "Poljska", "Francija", "Španija", "Italija", "Nizozemska", "Češka", "ZDA", "Kanada", "Avstrija", "Belgija", "Bolgarija", "Hrvaška", "Ciper", "Danska", "Estonija", "Finska", "Grčija", "Madžarska", "Irska", "Latvija", "Litva", "Luksemburg", "Malta", "Portugalska", "Romunija", "Slovaška", "Slovenija", "Švedska", "Norveška", "Švica", "Lihtenštajn", "Združeno kraljestvo", "Islandija", "Srbija", "Bosna in Hercegovina", "Črna gora", "Severna Makedonija", "Albanija", "Moldavija", "Andora", "Monako", "San Marino", "Vatikan"],
  ),
  hr: pack(
    ["Početna", "Košarica", "Novčanik", "Analitika", "Dodaj", "Odjeljci", "Natrag", "Postavke", "Spremi", "Zatvori", "Dodaj", "Sve", "Ukloni", "Danas", "Zalihe", "Proračun", "Zabilježeno u razdoblju", "Planirano u košarici", "Jezik", "Gdje kupujete?", "Koja država?", "Proračun i valuta", "Jezik", "Postavke", "Kako vidi autor", "Kako vidi obitelj", "Osvježi", "Grad", "Popis akcija", "Lokacije", "Ispuni iz zaliha", "Česti proizvodi", "U trgovinu"],
    ["Ukrajina", "Njemačka", "Poljska", "Francuska", "Španjolska", "Italija", "Nizozemska", "Češka", "SAD", "Kanada", "Austrija", "Belgija", "Bugarska", "Hrvatska", "Cipar", "Danska", "Estonija", "Finska", "Grčka", "Mađarska", "Irska", "Latvija", "Litva", "Luksemburg", "Malta", "Portugal", "Rumunjska", "Slovačka", "Slovenija", "Švedska", "Norveška", "Švicarska", "Lihtenštajn", "Ujedinjeno Kraljevstvo", "Island", "Srbija", "Bosna i Hercegovina", "Crna Gora", "Sjeverna Makedonija", "Albanija", "Moldavija", "Andora", "Monako", "San Marino", "Vatikan"],
  ),
  sr: pack(
    ["Početna", "Korpa", "Novčanik", "Analitika", "Dodaj", "Odeljci", "Nazad", "Podešavanja", "Sačuvaj", "Zatvori", "Dodaj", "Sve", "Ukloni", "Danas", "Zalihe", "Budžet", "Zabeleženo u periodu", "Planirano u korpi", "Jezik", "Gde kupujete?", "Koja država?", "Budžet i valuta", "Jezik", "Podešavanja", "Kako vidi autor", "Kako vidi porodica", "Osveži", "Grad", "Lista akcija", "Lokacije", "Popuni iz zaliha", "Česti proizvodi", "U prodavnicu"],
    ["Ukrajina", "Nemačka", "Poljska", "Francuska", "Španija", "Italija", "Holandija", "Češka", "SAD", "Kanada", "Austrija", "Belgija", "Bugarska", "Hrvatska", "Kipar", "Danska", "Estonija", "Finska", "Grčka", "Mađarska", "Irska", "Letonija", "Litvanija", "Luksemburg", "Malta", "Portugalija", "Rumunija", "Slovačka", "Slovenija", "Švedska", "Norveška", "Švajcarska", "Lihtenštajn", "Ujedinjeno Kraljevstvo", "Island", "Srbija", "Bosna i Hercegovina", "Crna Gora", "Severna Makedonija", "Albanija", "Moldavija", "Andora", "Monako", "San Marino", "Vatikan"],
  ),
  bs: pack(
    ["Početna", "Korpa", "Novčanik", "Analitika", "Dodaj", "Odjeljci", "Nazad", "Postavke", "Sačuvaj", "Zatvori", "Dodaj", "Sve", "Ukloni", "Danas", "Zalihe", "Budžet", "Zabilježeno u periodu", "Planirano u korpi", "Jezik", "Gdje kupujete?", "Koja država?", "Budžet i valuta", "Jezik", "Postavke", "Kako vidi autor", "Kako vidi porodica", "Osvježi", "Grad", "Lista akcija", "Lokacije", "Popuni iz zaliha", "Česti proizvodi", "U prodavnicu"],
    ["Ukrajina", "Njemačka", "Poljska", "Francuska", "Španija", "Italija", "Nizozemska", "Češka", "SAD", "Kanada", "Austrija", "Belgija", "Bugarska", "Hrvatska", "Kipar", "Danska", "Estonija", "Finska", "Grčka", "Mađarska", "Irska", "Latvija", "Litvanija", "Luksemburg", "Malta", "Portugal", "Rumunija", "Slovačka", "Slovenija", "Švedska", "Norveška", "Švicarska", "Lihtenštajn", "Ujedinjeno Kraljevstvo", "Island", "Srbija", "Bosna i Hercegovina", "Crna Gora", "Sjeverna Makedonija", "Albanija", "Moldavija", "Andora", "Monako", "San Marino", "Vatikan"],
  ),
  hu: pack(
    ["Kezdőlap", "Kosár", "Tárca", "Elemzés", "Hozzáadás", "Részek", "Vissza", "Beállítások", "Mentés", "Bezárás", "Hozzáadás", "Összes", "Törlés", "Ma", "Készlet", "Költségvetés", "Rögzítve ebben az időszakban", "Tervezve a kosárban", "Nyelv", "Hol vásárol?", "Melyik ország?", "Költségvetés és pénznem", "Nyelv", "Beállítások", "Ahogy a szerző látja", "Ahogy a család látja", "Frissítés", "Város", "Akciólista", "Helyek", "Feltöltés a készletből", "Gyakori termékek", "A boltba"],
    ["Ukrajna", "Németország", "Lengyelország", "Franciaország", "Spanyolország", "Olaszország", "Hollandia", "Csehország", "USA", "Kanada", "Ausztria", "Belgium", "Bulgária", "Horvátország", "Ciprus", "Dánia", "Észtország", "Finnország", "Görögország", "Magyarország", "Írország", "Lettország", "Litvánia", "Luxemburg", "Málta", "Portugália", "Románia", "Szlovákia", "Szlovénia", "Svédország", "Norvégia", "Svájc", "Liechtenstein", "Egyesült Királyság", "Izland", "Szerbia", "Bosznia-Hercegovina", "Montenegró", "Észak-Macedónia", "Albánia", "Moldova", "Andorra", "Monaco", "San Marino", "Vatikán"],
  ),
  ro: pack(
    ["Acasă", "Coș", "Portofel", "Analiză", "Adaugă", "Secțiuni", "Înapoi", "Setări", "Salvează", "Închide", "Adaugă", "Toate", "Elimină", "Azi", "Stoc", "Buget", "Înregistrat în perioadă", "Planificat în coș", "Limbă", "Unde cumpărați?", "Ce țară?", "Buget și monedă", "Limbă", "Setări", "Cum vede autorul", "Cum vede familia", "Actualizează", "Oraș", "Lista ofertelor", "Locații", "Completează din stoc", "Produse frecvente", "La magazin"],
    ["Ucraina", "Germania", "Polonia", "Franța", "Spania", "Italia", "Țările de Jos", "Cehia", "SUA", "Canada", "Austria", "Belgia", "Bulgaria", "Croația", "Cipru", "Danemarca", "Estonia", "Finlanda", "Grecia", "Ungaria", "Irlanda", "Letonia", "Lituania", "Luxemburg", "Malta", "Portugalia", "România", "Slovacia", "Slovenia", "Suedia", "Norvegia", "Elveția", "Liechtenstein", "Regatul Unit", "Islanda", "Serbia", "Bosnia și Herțegovina", "Muntenegru", "Macedonia de Nord", "Albania", "Moldova", "Andorra", "Monaco", "San Marino", "Vatican"],
  ),
  bg: pack(
    ["Начало", "Количка", "Портфейл", "Анализ", "Добави", "Раздели", "Назад", "Настройки", "Запази", "Затвори", "Добави", "Всички", "Премахни", "Днес", "Запаси", "Бюджет", "Записано за периода", "Планирано в количката", "Език", "Къде пазарувате?", "Коя държава?", "Бюджет и валута", "Език", "Настройки", "Както вижда авторът", "Както вижда семейството", "Обнови", "Град", "Списък с акции", "Места", "Попълни от запасите", "Чести стоки", "Към магазина"],
    ["Украйна", "Германия", "Полша", "Франция", "Испания", "Италия", "Нидерландия", "Чехия", "САЩ", "Канада", "Австрия", "Белгия", "България", "Хърватия", "Кипър", "Дания", "Естония", "Финландия", "Гърция", "Унгария", "Ирландия", "Латвия", "Литва", "Люксембург", "Малта", "Португалия", "Румъния", "Словакия", "Словения", "Швеция", "Норвегия", "Швейцария", "Лихтенщайн", "Обединено кралство", "Исландия", "Сърбия", "Босна и Херцеговина", "Черна гора", "Северна Македония", "Албания", "Молдова", "Андора", "Монако", "Сан Марино", "Ватикан"],
  ),
  el: pack(
    ["Αρχική", "Καλάθι", "Πορτοφόλι", "Ανάλυση", "Προσθήκη", "Ενότητες", "Πίσω", "Ρυθμίσεις", "Αποθήκευση", "Κλείσιμο", "Προσθήκη", "Όλα", "Αφαίρεση", "Σήμερα", "Αποθέματα", "Προϋπολογισμός", "Καταχωρισμένα στην περίοδο", "Σχεδιασμένα στο καλάθι", "Γλώσσα", "Πού ψωνίζετε;", "Ποια χώρα;", "Προϋπολογισμός και νόμισμα", "Γλώσσα", "Ρυθμίσεις", "Όπως βλέπει ο συγγραφέας", "Όπως βλέπει η οικογένεια", "Ενημέρωση", "Πόλη", "Λίστα προσφορών", "Τοποθεσίες", "Συμπλήρωση από τα αποθέματα", "Συχνά είδη", "Στο κατάστημα"],
    ["Ουκρανία", "Γερμανία", "Πολωνία", "Γαλλία", "Ισπανία", "Ιταλία", "Ολλανδία", "Τσεχία", "ΗΠΑ", "Καναδάς", "Αυστρία", "Βέλγιο", "Βουλγαρία", "Κροατία", "Κύπρος", "Δανία", "Εσθονία", "Φινλανδία", "Ελλάδα", "Ουγγαρία", "Ιρλανδία", "Λετονία", "Λιθουανία", "Λουξεμβούργο", "Μάλτα", "Πορτογαλία", "Ρουμανία", "Σλοβακία", "Σλοβενία", "Σουηδία", "Νορβηγία", "Ελβετία", "Λιχτενστάιν", "Ηνωμένο Βασίλειο", "Ισλανδία", "Σερβία", "Βοσνία και Ερζεγοβίνη", "Μαυροβούνιο", "Βόρεια Μακεδονία", "Αλβανία", "Μολδαβία", "Ανδόρα", "Μονακό", "Άγιος Μαρίνος", "Βατικανό"],
  ),
  pt: pack(
    ["Início", "Cesto", "Carteira", "Análise", "Adicionar", "Secções", "Voltar", "Definições", "Guardar", "Fechar", "Adicionar", "Tudo", "Remover", "Hoje", "Despensa", "Orçamento", "Registado no período", "Planeado no cesto", "Idioma", "Onde compra?", "Que país?", "Orçamento e moeda", "Idioma", "Definições", "Como o autor vê", "Como a família vê", "Atualizar", "Cidade", "Lista de promoções", "Locais", "Encher da despensa", "Produtos frequentes", "À loja"],
    ["Ucrânia", "Alemanha", "Polónia", "França", "Espanha", "Itália", "Países Baixos", "Chéquia", "EUA", "Canadá", "Áustria", "Bélgica", "Bulgária", "Croácia", "Chipre", "Dinamarca", "Estónia", "Finlândia", "Grécia", "Hungria", "Irlanda", "Letónia", "Lituânia", "Luxemburgo", "Malta", "Portugal", "Roménia", "Eslováquia", "Eslovénia", "Suécia", "Noruega", "Suíça", "Listenstaine", "Reino Unido", "Islândia", "Sérvia", "Bósnia e Herzegovina", "Montenegro", "Macedónia do Norte", "Albânia", "Moldávia", "Andorra", "Mónaco", "São Marinho", "Vaticano"],
  ),
  ga: pack(
    ["Baile", "Ciseán", "Sparán", "Anailís", "Cuir leis", "Rannóga", "Ar ais", "Socruithe", "Sábháil", "Dún", "Cuir leis", "Uile", "Bain", "Inniu", "Stór", "Buiséad", "Taifeadta sa tréimhse", "Beartaithe sa chiseán", "Teanga", "Cá ndéanann tú siopadóireacht?", "Cén tír?", "Buiséad agus airgeadra", "Teanga", "Socruithe", "Mar a fheiceann an t-údar", "Mar a fheiceann an teaghlach", "Nuashonraigh", "Cathair", "Liosta tairiscintí", "Áiteanna", "Líon ón stór", "Earraí coitianta", "Chun an tsiopa"],
    ["An Úcráin", "An Ghearmáin", "An Pholainn", "An Fhrainc", "An Spáinn", "An Iodáil", "An Ísiltír", "An tSeicia", "SAM", "Ceanada", "An Ostair", "An Bheilg", "An Bhulgáir", "An Chróit", "An Chipir", "An Danmhairg", "An Eastóin", "An Fhionlainn", "An Ghréig", "An Ungáir", "Éire", "An Laitvia", "An Liotuáin", "Lucsamburg", "Málta", "An Phortaingéil", "An Rómáin", "An tSlóvaic", "An tSlóivéin", "An tSualainn", "An Iorua", "An Eilvéis", "Lichtinstéin", "An Ríocht Aontaithe", "An Íoslainn", "An tSeirbia", "An Bhoisnia agus an Heirseagaivéin", "Montainéagró", "An Mhacadóin Thuaidh", "An Albáin", "An Mholdóiv", "Andóra", "Monacó", "San Mairíne", "Cathair na Vatacáine"],
  ),
  mt: pack(
    ["Dar", "Basket", "Kartiera", "Analiżi", "Żid", "Taqsimiet", "Lura", "Settings", "Issejvja", "Agħlaq", "Żid", "Kollha", "Neħħi", "Illum", "Ħażna", "Baġit", "Irreġistrat fil-perjodu", "Ippjanat fil-basket", "Lingwa", "Fejn tixtri?", "Liema pajjiż?", "Baġit u munita", "Lingwa", "Settings", "Kif jara l-awtur", "Kif tara l-familja", "Aġġorna", "Belt", "Lista ta’ offerti", "Postijiet", "Imla mill-ħażna", "Oġġetti frekwenti", "Lejn il-ħanut"],
    ["Ukrajna", "Il-Ġermanja", "Il-Polonja", "Franza", "Spanja", "L-Italja", "L-Olanda", "Iċ-Ċekja", "L-Istati Uniti", "Il-Kanada", "L-Awstrija", "Il-Belġju", "Il-Bulgarija", "Il-Kroazja", "Ċipru", "Id-Danimarka", "L-Estonja", "Il-Finlandja", "Il-Greċja", "L-Ungerija", "L-Irlanda", "Il-Latvja", "Il-Litwanja", "Il-Lussemburgu", "Malta", "Il-Portugall", "Ir-Rumanija", "Is-Slovakkja", "Is-Slovenja", "L-Iżvezja", "In-Norveġja", "L-Iżvizzera", "Il-Liechtenstein", "Ir-Renju Unit", "L-Iżlanda", "Is-Serbja", "Il-Bożnija u Ħerzegovina", "Il-Montenegro", "Il-Maċedonja ta’ Fuq", "L-Albanija", "Il-Moldova", "Andorra", "Monako", "San Marino", "Il-Vatikan"],
  ),
  lb: pack(
    ["Heem", "Kuerf", "Portmonni", "Analys", "Derbäisetzen", "Deeler", "Zréck", "Astellungen", "Späicheren", "Zoumaachen", "Derbäisetzen", "All", "Ewechhuelen", "Haut", "Vorrat", "Budget", "An dëser Period agedroen", "Am Kuerf geplangt", "Sprooch", "Wou kaaft Dir?", "Wéi e Land?", "Budget a Währung", "Sprooch", "Astellungen", "Wéi den Auteur et gesäit", "Wéi d’Famill et gesäit", "Aktualiséieren", "Stad", "Aktiounslëscht", "Plazen", "Aus dem Vorrat fëllen", "Heefeg Wueren", "An de Buttek"],
    ["Ukrain", "Däitschland", "Polen", "Frankräich", "Spanien", "Italien", "Holland", "Tschechien", "USA", "Kanada", "Éisträich", "Belsch", "Bulgarien", "Kroatien", "Zypern", "Dänemark", "Estland", "Finnland", "Griicheland", "Ungarn", "Irland", "Lettland", "Litauen", "Lëtzebuerg", "Malta", "Portugal", "Rumänien", "Slowakei", "Slowenien", "Schweden", "Norwegen", "Schwäiz", "Liechtenstein", "Vereenegt Kinnekräich", "Island", "Serbien", "Bosnien an Herzegowina", "Montenegro", "Nordmazedonien", "Albanien", "Moldawien", "Andorra", "Monaco", "San Marino", "Vatikanstad"],
  ),
  is: pack(
    ["Heim", "Karfa", "Veski", "Greining", "Bæta við", "Hlutar", "Til baka", "Stillingar", "Vista", "Loka", "Bæta við", "Allt", "Fjarlægja", "Í dag", "Birgðir", "Fjárhagsáætlun", "Skráð á tímabilinu", "Skipulagt í körfu", "Tungumál", "Hvar verslarðu?", "Hvaða land?", "Áætlun og gjaldmiðill", "Tungumál", "Stillingar", "Eins og höfundur sér", "Eins og fjölskyldan sér", "Uppfæra", "Borg", "Tilboðslisti", "Staðir", "Fylla úr birgðum", "Algengar vörur", "Í búðina"],
    ["Úkraína", "Þýskaland", "Pólland", "Frakkland", "Spánn", "Ítalía", "Holland", "Tékkland", "Bandaríkin", "Kanada", "Austurríki", "Belgía", "Búlgaría", "Króatía", "Kýpur", "Danmörk", "Eistland", "Finnland", "Grikkland", "Ungverjaland", "Írland", "Lettland", "Litháen", "Lúxemborg", "Malta", "Portúgal", "Rúmenía", "Slóvakía", "Slóvenía", "Svíþjóð", "Noregur", "Sviss", "Liechtenstein", "Bretland", "Ísland", "Serbía", "Bosnía og Hersegóvína", "Svartfjallaland", "Norður-Makedónía", "Albanía", "Moldóva", "Andorra", "Mónakó", "San Marínó", "Vatíkanið"],
  ),
  mk: pack(
    ["Почетна", "Кошничка", "Паричник", "Анализа", "Додај", "Делови", "Назад", "Поставки", "Зачувај", "Затвори", "Додај", "Сите", "Отстрани", "Денес", "Залихи", "Буџет", "Запишано во периодот", "Планирано во кошничка", "Јазик", "Каде купувате?", "Која држава?", "Буџет и валута", "Јазик", "Поставки", "Како гледа авторот", "Како гледа семејството", "Освежи", "Град", "Список на акции", "Локации", "Пополни од залихи", "Чести производи", "Во продавница"],
    ["Украина", "Германија", "Полска", "Франција", "Шпанија", "Италија", "Холандија", "Чешка", "САД", "Канада", "Австрија", "Белгија", "Бугарија", "Хрватска", "Кипар", "Данска", "Естонија", "Финска", "Грција", "Унгарија", "Ирска", "Латвија", "Литванија", "Луксембург", "Малта", "Португалија", "Романија", "Словачка", "Словенија", "Шведска", "Норвешка", "Швајцарија", "Лихтенштајн", "Обединето Кралство", "Исланд", "Србија", "Босна и Херцеговина", "Црна Гора", "Северна Македонија", "Албанија", "Молдавија", "Андора", "Монако", "Сан Марино", "Ватикан"],
  ),
  sq: pack(
    ["Kreu", "Shporta", "Portofoli", "Analiza", "Shto", "Seksione", "Prapa", "Cilësimet", "Ruaj", "Mbyll", "Shto", "Të gjitha", "Hiq", "Sot", "Rezervat", "Buxheti", "Regjistruar në periudhë", "Planifikuar në shportë", "Gjuha", "Ku blini?", "Cili shtet?", "Buxheti dhe monedha", "Gjuha", "Cilësimet", "Si e sheh autori", "Si e sheh familja", "Rifresko", "Qyteti", "Lista e ofertave", "Vendet", "Plotëso nga rezervat", "Produkte të shpeshta", "Në dyqan"],
    ["Ukraina", "Gjermania", "Polonia", "Franca", "Spanja", "Italia", "Holanda", "Çekia", "SHBA", "Kanada", "Austria", "Belgjika", "Bullgaria", "Kroacia", "Qiproja", "Danimarka", "Estonia", "Finlanda", "Greqia", "Hungaria", "Irlanda", "Letonia", "Lituania", "Luksemburgu", "Malta", "Portugalia", "Rumania", "Sllovakia", "Sllovenia", "Suedia", "Norvegjia", "Zvicra", "Lihtenshtajni", "Mbretëria e Bashkuar", "Islanda", "Serbia", "Bosnja dhe Hercegovina", "Mali i Zi", "Maqedonia e Veriut", "Shqipëria", "Moldavia", "Andorra", "Monako", "San Marino", "Vatikani"],
  ),
};
