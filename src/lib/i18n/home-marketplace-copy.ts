/**
 * Copy for the international homepage blocks (hero subtitle, value strip, tours showcase,
 * partner call-to-action). Locales without a translation fall back to English.
 * Kept out of the big dictionaries so the homepage never ships the whole Dictionary to the client.
 */

export type HomeMarketplaceCopy = {
  heroBadge: string;
  actionCards: ReadonlyArray<{ title: string; body: string; cta: string }>;
  heroSubtitle: string;
  valueItems: ReadonlyArray<{ title: string; body: string }>;
  airportsEyebrow: string;
  airportsSubtitle: string;
  toursEyebrow: string;
  toursTitle: string;
  toursSubtitle: string;
  toursViewAll: string;
  partnerEyebrow: string;
  partnerTitle: string;
  partnerBody: string;
  partnerBullets: readonly [string, string, string];
  partnerFleetCta: string;
  partnerToursCta: string;
};

const EN: HomeMarketplaceCopy = {
  heroBadge: "Worldwide Airports & Cities • Car Rental & Tours",
  actionCards: [
    { title: "Airport car rental", body: "Pick up at the terminal and return at another airport or city.", cta: "Search cars" },
    { title: "Plan & book tours", body: "Browse excursions and day trips, or ask for a custom itinerary.", cta: "Explore tours" },
    { title: "Destinations worldwide", body: "Airports and cities in many countries, on one platform.", cta: "View locations" },
  ],
  heroSubtitle:
    "Pick up at airports and in cities worldwide, return somewhere else if you like, and add curated tours — all in one place.",
  valueItems: [
    { title: "Worldwide coverage", body: "Airports and cities across many countries" },
    { title: "Transparent terms", body: "Prices, deposit and rules shown before you book" },
    { title: "Trusted partners", body: "Verified local and international fleets and operators" },
    { title: "Instant booking", body: "Reserve online in a few minutes" },
  ],
  airportsEyebrow: "Destinations",
  airportsSubtitle: "Collect your car at the airport or in the city, and return it where it suits you.",
  toursEyebrow: "Tours & experiences",
  toursTitle: "Featured tours & experiences",
  toursSubtitle: "Excursions, day trips and activities from trusted local operators — book them alongside your car.",
  toursViewAll: "View all tours",
  partnerEyebrow: "For partners",
  partnerTitle: "Grow your business with RentAirportCars",
  partnerBody:
    "Local car fleets and tour operators worldwide: list your vehicles or experiences, reach international travelers and manage bookings in one cabinet.",
  partnerBullets: [
    "Reach travelers from around the world",
    "Set your prices in your own currency",
    "One simple partner cabinet",
  ],
  partnerFleetCta: "List your fleet",
  partnerToursCta: "List your tours",
};

const KA: HomeMarketplaceCopy = {
  heroBadge: "მსოფლიო აეროპორტები და ქალაქები • მანქანები და ტურები",
  actionCards: [
    { title: "მანქანა აეროპორტში", body: "აიღეთ მანქანა ტერმინალთან და დააბრუნეთ სხვა აეროპორტში ან ქალაქში.", cta: "მანქანების ძებნა" },
    { title: "დაგეგმეთ და დაჯავშნეთ ტურები", body: "ექსკურსიები და დღიური ტურები, ან ინდივიდუალური მარშრუტი.", cta: "ტურების ნახვა" },
    { title: "მიმართულებები მსოფლიოში", body: "აეროპორტები და ქალაქები მრავალ ქვეყანაში, ერთ პლატფორმაზე.", cta: "ლოკაციები" },
  ],
  heroSubtitle:
    "აიღეთ მანქანა მსოფლიოს აეროპორტებსა და ქალაქებში, დააბრუნეთ სხვა ადგილას და დაამატეთ საუკეთესო ტურები — ყველაფერი ერთ სივრცეში.",
  valueItems: [
    { title: "მსოფლიო გაშუქება", body: "აეროპორტები და ქალაქები მრავალ ქვეყანაში" },
    { title: "გამჭვირვალე პირობები", body: "ფასი, დეპოზიტი და წესები დაჯავშნამდე ჩანს" },
    { title: "სანდო პარტნიორები", body: "გადამოწმებული ადგილობრივი და საერთაშორისო პარტნიორები" },
    { title: "მყისიერი ჯავშანი", body: "დაჯავშნეთ ონლაინ რამდენიმე წუთში" },
  ],
  airportsEyebrow: "მიმართულებები",
  airportsSubtitle: "აიღეთ მანქანა აეროპორტში ან ქალაქში და დააბრუნეთ თქვენთვის მოსახერხებელ ადგილას.",
  toursEyebrow: "ტურები და გამოცდილებები",
  toursTitle: "რჩეული ტურები და ექსკურსიები",
  toursSubtitle: "ექსკურსიები და აქტივობები სანდო ადგილობრივი ოპერატორებისგან — დაჯავშნეთ მანქანასთან ერთად.",
  toursViewAll: "ყველა ტური",
  partnerEyebrow: "პარტნიორებისთვის",
  partnerTitle: "განავითარეთ ბიზნესი RentAirportCars-თან ერთად",
  partnerBody:
    "ადგილობრივი ავტოპარკები და ტურ-ოპერატორები მთელი მსოფლიოდან: განათავსეთ მანქანები ან ტურები, მიიღეთ საერთაშორისო მოგზაურები და მართეთ ჯავშნები ერთ კაბინეტში.",
  partnerBullets: [
    "მოგზაურები მთელი მსოფლიოდან",
    "ფასები თქვენს ვალუტაში",
    "მარტივი პარტნიორის კაბინეტი",
  ],
  partnerFleetCta: "ავტოპარკის დამატება",
  partnerToursCta: "ტურების დამატება",
};

const RU: HomeMarketplaceCopy = {
  heroBadge: "Аэропорты и города мира • Аренда авто и туры",
  actionCards: [
    { title: "Авто в аэропорту", body: "Заберите авто у терминала и верните в другом аэропорту или городе.", cta: "Найти авто" },
    { title: "Планируйте и бронируйте туры", body: "Экскурсии и однодневные туры или индивидуальный маршрут.", cta: "Смотреть туры" },
    { title: "Направления по всему миру", body: "Аэропорты и города во многих странах на одной платформе.", cta: "Локации" },
  ],
  heroSubtitle:
    "Забирайте авто в аэропортах и городах по всему миру, возвращайте в другом месте и добавляйте лучшие туры — всё в одном сервисе.",
  valueItems: [
    { title: "Покрытие по миру", body: "Аэропорты и города во многих странах" },
    { title: "Прозрачные условия", body: "Цена, депозит и правила видны до бронирования" },
    { title: "Надёжные партнёры", body: "Проверенные местные и международные партнёры" },
    { title: "Мгновенная бронь", body: "Бронируйте онлайн за несколько минут" },
  ],
  airportsEyebrow: "Направления",
  airportsSubtitle: "Получите авто в аэропорту или в городе и верните там, где удобно.",
  toursEyebrow: "Туры и впечатления",
  toursTitle: "Избранные туры и экскурсии",
  toursSubtitle: "Экскурсии и активности от проверенных местных операторов — бронируйте вместе с авто.",
  toursViewAll: "Все туры",
  partnerEyebrow: "Для партнёров",
  partnerTitle: "Развивайте бизнес вместе с RentAirportCars",
  partnerBody:
    "Местные автопарки и туроператоры со всего мира: размещайте авто или туры, привлекайте международных путешественников и управляйте бронированиями в одном кабинете.",
  partnerBullets: [
    "Путешественники со всего мира",
    "Цены в вашей валюте",
    "Простой кабинет партнёра",
  ],
  partnerFleetCta: "Добавить автопарк",
  partnerToursCta: "Добавить туры",
};

const DE: HomeMarketplaceCopy = {
  heroBadge: "Flughäfen & Städte weltweit • Mietwagen & Touren",
  actionCards: [
    { title: "Mietwagen am Flughafen", body: "Am Terminal abholen und an einem anderen Flughafen oder in einer Stadt zurückgeben.", cta: "Autos suchen" },
    { title: "Touren planen & buchen", body: "Ausflüge und Tagestouren entdecken oder eine individuelle Route anfragen.", cta: "Touren ansehen" },
    { title: "Reiseziele weltweit", body: "Flughäfen und Städte in vielen Ländern auf einer Plattform.", cta: "Standorte" },
  ],
  heroSubtitle:
    "Holen Sie Ihr Auto an Flughäfen und in Städten weltweit ab, geben Sie es woanders zurück und buchen Sie ausgewählte Touren — alles an einem Ort.",
  valueItems: [
    { title: "Weltweite Abdeckung", body: "Flughäfen und Städte in vielen Ländern" },
    { title: "Transparente Bedingungen", body: "Preis, Kaution und Regeln vor der Buchung" },
    { title: "Vertrauenswürdige Partner", body: "Geprüfte lokale und internationale Anbieter" },
    { title: "Sofort buchen", body: "Online in wenigen Minuten reservieren" },
  ],
  airportsEyebrow: "Reiseziele",
  airportsSubtitle: "Abholung am Flughafen oder in der Stadt, Rückgabe, wo es Ihnen passt.",
  toursEyebrow: "Touren & Erlebnisse",
  toursTitle: "Ausgewählte Touren & Erlebnisse",
  toursSubtitle: "Ausflüge und Aktivitäten lokaler Anbieter — zusammen mit Ihrem Mietwagen buchbar.",
  toursViewAll: "Alle Touren",
  partnerEyebrow: "Für Partner",
  partnerTitle: "Wachsen Sie mit RentAirportCars",
  partnerBody:
    "Lokale Fahrzeugflotten und Tourveranstalter weltweit: Fahrzeuge oder Erlebnisse einstellen, internationale Reisende erreichen und Buchungen in einem Bereich verwalten.",
  partnerBullets: [
    "Reisende aus aller Welt",
    "Preise in Ihrer eigenen Währung",
    "Ein einfacher Partnerbereich",
  ],
  partnerFleetCta: "Flotte eintragen",
  partnerToursCta: "Touren eintragen",
};

const ES: HomeMarketplaceCopy = {
  heroBadge: "Aeropuertos y ciudades del mundo • Coches y tours",
  actionCards: [
    { title: "Alquiler en el aeropuerto", body: "Recoge en la terminal y devuelve en otro aeropuerto o ciudad.", cta: "Buscar coches" },
    { title: "Planifica y reserva tours", body: "Explora excursiones y rutas de un día, o pide un itinerario a medida.", cta: "Ver tours" },
    { title: "Destinos en todo el mundo", body: "Aeropuertos y ciudades de muchos países en una sola plataforma.", cta: "Ver ubicaciones" },
  ],
  heroSubtitle:
    "Recoge tu coche en aeropuertos y ciudades de todo el mundo, devuélvelo en otro lugar si quieres y añade tours seleccionados — todo en un solo sitio.",
  valueItems: [
    { title: "Cobertura mundial", body: "Aeropuertos y ciudades en muchos países" },
    { title: "Condiciones claras", body: "Precio, depósito y normas antes de reservar" },
    { title: "Socios de confianza", body: "Flotas y operadores locales e internacionales verificados" },
    { title: "Reserva inmediata", body: "Reserva online en pocos minutos" },
  ],
  airportsEyebrow: "Destinos",
  airportsSubtitle: "Recoge el coche en el aeropuerto o en la ciudad y devuélvelo donde te convenga.",
  toursEyebrow: "Tours y experiencias",
  toursTitle: "Tours y experiencias destacados",
  toursSubtitle: "Excursiones y actividades de operadores locales de confianza — resérvalas junto con tu coche.",
  toursViewAll: "Ver todos los tours",
  partnerEyebrow: "Para socios",
  partnerTitle: "Haz crecer tu negocio con RentAirportCars",
  partnerBody:
    "Flotas de coches y operadores de tours de todo el mundo: publica tus vehículos o experiencias, llega a viajeros internacionales y gestiona las reservas en un solo panel.",
  partnerBullets: [
    "Viajeros de todo el mundo",
    "Precios en tu propia moneda",
    "Un panel de socio sencillo",
  ],
  partnerFleetCta: "Añadir tu flota",
  partnerToursCta: "Añadir tus tours",
};

const FR: HomeMarketplaceCopy = {
  heroBadge: "Aéroports et villes du monde • Voitures et visites",
  actionCards: [
    { title: "Location à l’aéroport", body: "Récupérez à l’aérogare et rendez dans un autre aéroport ou une autre ville.", cta: "Chercher une voiture" },
    { title: "Planifiez et réservez vos visites", body: "Excursions et sorties à la journée, ou itinéraire sur mesure.", cta: "Voir les visites" },
    { title: "Destinations dans le monde", body: "Aéroports et villes de nombreux pays sur une seule plateforme.", cta: "Voir les lieux" },
  ],
  heroSubtitle:
    "Récupérez votre voiture dans les aéroports et les villes du monde entier, rendez-la ailleurs si vous le souhaitez et ajoutez des visites sélectionnées — tout au même endroit.",
  valueItems: [
    { title: "Couverture mondiale", body: "Aéroports et villes dans de nombreux pays" },
    { title: "Conditions transparentes", body: "Prix, caution et règles affichés avant la réservation" },
    { title: "Partenaires de confiance", body: "Loueurs et opérateurs locaux et internationaux vérifiés" },
    { title: "Réservation instantanée", body: "Réservez en ligne en quelques minutes" },
  ],
  airportsEyebrow: "Destinations",
  airportsSubtitle: "Récupérez la voiture à l’aéroport ou en ville et rendez-la où cela vous arrange.",
  toursEyebrow: "Visites et expériences",
  toursTitle: "Visites et expériences à la une",
  toursSubtitle: "Excursions et activités d’opérateurs locaux de confiance — à réserver avec votre voiture.",
  toursViewAll: "Toutes les visites",
  partnerEyebrow: "Pour les partenaires",
  partnerTitle: "Développez votre activité avec RentAirportCars",
  partnerBody:
    "Loueurs de voitures et opérateurs de visites du monde entier : publiez vos véhicules ou expériences, touchez des voyageurs internationaux et gérez les réservations dans un seul espace.",
  partnerBullets: [
    "Des voyageurs du monde entier",
    "Des prix dans votre devise",
    "Un espace partenaire simple",
  ],
  partnerFleetCta: "Ajouter votre flotte",
  partnerToursCta: "Ajouter vos visites",
};

const IT: HomeMarketplaceCopy = {
  heroBadge: "Aeroporti e città nel mondo • Auto e tour",
  actionCards: [
    { title: "Noleggio in aeroporto", body: "Ritira al terminal e restituisci in un altro aeroporto o città.", cta: "Cerca auto" },
    { title: "Pianifica e prenota tour", body: "Escursioni e gite di un giorno, o un itinerario su misura.", cta: "Scopri i tour" },
    { title: "Destinazioni nel mondo", body: "Aeroporti e città di molti paesi su un’unica piattaforma.", cta: "Vedi le sedi" },
  ],
  heroSubtitle:
    "Ritira l’auto negli aeroporti e nelle città di tutto il mondo, restituiscila altrove se vuoi e aggiungi tour selezionati — tutto in un unico posto.",
  valueItems: [
    { title: "Copertura mondiale", body: "Aeroporti e città in molti paesi" },
    { title: "Condizioni trasparenti", body: "Prezzo, cauzione e regole prima di prenotare" },
    { title: "Partner affidabili", body: "Flotte e operatori locali e internazionali verificati" },
    { title: "Prenotazione immediata", body: "Prenota online in pochi minuti" },
  ],
  airportsEyebrow: "Destinazioni",
  airportsSubtitle: "Ritira l’auto in aeroporto o in città e restituiscila dove preferisci.",
  toursEyebrow: "Tour ed esperienze",
  toursTitle: "Tour ed esperienze in evidenza",
  toursSubtitle: "Escursioni e attività di operatori locali affidabili — prenotabili insieme all’auto.",
  toursViewAll: "Tutti i tour",
  partnerEyebrow: "Per i partner",
  partnerTitle: "Fai crescere la tua attività con RentAirportCars",
  partnerBody:
    "Flotte locali e operatori di tour di tutto il mondo: pubblica i tuoi veicoli o le tue esperienze, raggiungi viaggiatori internazionali e gestisci le prenotazioni in un unico pannello.",
  partnerBullets: [
    "Viaggiatori da tutto il mondo",
    "Prezzi nella tua valuta",
    "Un pannello partner semplice",
  ],
  partnerFleetCta: "Aggiungi la tua flotta",
  partnerToursCta: "Aggiungi i tuoi tour",
};

const COPY: Record<string, HomeMarketplaceCopy> = {
  en: EN,
  ka: KA,
  ru: RU,
  de: DE,
  es: ES,
  fr: FR,
  it: IT,
  nl: {
    ...EN,
    toursEyebrow: "Tours en ervaringen",
    toursTitle: "Uitgelichte tours en ervaringen",
    toursSubtitle: "Excursies, dagtochten en activiteiten van betrouwbare lokale operators — boek ze samen met uw auto.",
    toursViewAll: "Alle tours bekijken",
    partnerToursCta: "Plaats uw tours",
  },
  pl: {
    ...EN,
    toursEyebrow: "Wycieczki i atrakcje",
    toursTitle: "Polecane wycieczki i atrakcje",
    toursSubtitle: "Wycieczki, wyjazdy jednodniowe i atrakcje od zaufanych lokalnych organizatorów — zarezerwuj je razem z autem.",
    toursViewAll: "Zobacz wszystkie wycieczki",
    partnerToursCta: "Dodaj swoje wycieczki",
  },
  tr: {
    ...EN,
    toursEyebrow: "Turlar ve deneyimler",
    toursTitle: "Öne çıkan turlar ve deneyimler",
    toursSubtitle: "Güvenilir yerel operatörlerden geziler, günübirlik turlar ve aktiviteler — aracınızla birlikte ayırtın.",
    toursViewAll: "Tüm turları gör",
    partnerToursCta: "Turlarınızı ekleyin",
  },
  ar: {
    ...EN,
    toursEyebrow: "جولات وتجارب",
    toursTitle: "جولات وتجارب مميزة",
    toursSubtitle: "رحلات وجولات يومية وأنشطة من منظمين محليين موثوقين — احجزها مع سيارتك.",
    toursViewAll: "عرض كل الجولات",
    partnerToursCta: "أضف جولاتك",
  },
  zh: {
    ...EN,
    toursEyebrow: "行程与体验",
    toursTitle: "精选行程与体验",
    toursSubtitle: "来自可靠当地运营商的短途游、一日游和活动 — 可与租车一起预订。",
    toursViewAll: "查看全部行程",
    partnerToursCta: "发布您的行程",
  },
  ko: {
    ...EN,
    toursEyebrow: "투어와 체험",
    toursTitle: "추천 투어와 체험",
    toursSubtitle: "신뢰할 수 있는 현지 운영자의 여행, 당일 투어, 액티비티 — 렌터카와 함께 예약하세요.",
    toursViewAll: "모든 투어 보기",
    partnerToursCta: "투어 등록",
  },
  th: {
    ...EN,
    toursEyebrow: "ทัวร์และประสบการณ์",
    toursTitle: "ทัวร์และประสบการณ์แนะนำ",
    toursSubtitle: "ทริป ทัวร์วันเดียว และกิจกรรมจากผู้จัดท้องถิ่นที่เชื่อถือได้ — จองพร้อมรถเช่าได้",
    toursViewAll: "ดูทัวร์ทั้งหมด",
    partnerToursCta: "ลงทัวร์ของคุณ",
  },
};

export function homeMarketplaceCopy(locale: string | null | undefined): HomeMarketplaceCopy {
  return COPY[locale ?? "en"] ?? EN;
}
