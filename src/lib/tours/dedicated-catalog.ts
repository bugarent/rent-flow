import type { PublicTourOffer, TourPlaceCard } from "@/lib/tours/tours-catalog";
import { tourListingPhoto } from "@/lib/tours/tour-card-src";

export const TOUR_PARTNER_CODE = "TOUR-1112";
export const TOUR_PARTNER_EMAIL = "bugarent@gmail.com";

const IMG = {
  cave: "/images/tours/tour-cave.avif",
  hike: "/images/tours/tour-hike.avif",
  jeep: "/images/tours/tour-jeep.avif",
  active: "/images/tours/tour-active.avif",
  relax: "/images/tours/tour-relax.avif",
} as const;

export type TourThemeImage = keyof typeof IMG;

export type TourTicketOption = {
  id: string;
  title: string;
  note: string;
  priceEur: number;
  /** People this ticket is for. The first ticket also sets the tour minimum. */
  people?: number;
};

export type DedicatedTour = {
  id: string;
  slug: string;
  locationId: string;
  countryIso2: string;
  countryName: string;
  locationName: string;
  title: string;
  summary: string;
  description: string;
  category: string;
  durationLabel: string;
  durationHours: number;
  priceEur: number;
  languages: string[];
  timeslots: string[];
  /** When true, the guest may book any clock time instead of only the listed slots. */
  guestChoosesTime?: boolean;
  includedItems: string[];
  notIncludedItems: string[];
  itinerary: string[];
  startPoint: string;
  endPoint: string;
  additionalInfo: string;
  tickets: TourTicketOption[];
  imageUrls: string[];
  imageAlt: string;
  groupSize: number;
  minPeople: number;
  partnerCode: string;
};

type Loc = {
  id: string;
  code: string;
  city: string;
  country: string;
  iso: string;
  langs: string[];
};

type Spec = {
  slug: string;
  title: string;
  hours: number;
  duration: string;
  price: number;
  image: string;
  category: string;
  summary: string;
  stops: string[];
};

function tourPhoto(image: string) {
  if (image.startsWith("/")) return tourListingPhoto(image);
  return IMG[image as TourThemeImage] || IMG.hike;
}

const INCLUDED: Record<string, string[]> = {
  culture: ["Hotel pickup and return", "Licensed local guide", "Monument entrance tickets in the program", "Bottled water"],
  nature: ["Hotel pickup and return", "Transport", "Local guide", "Scenic stops on the route"],
  food: ["Hotel pickup and return", "Local guide", "Tastings listed in the program", "Walking route"],
  cruise: ["Hotel pickup where listed", "Boat or ferry ticket", "Host or guide", "Safety briefing"],
  adventure: ["Hotel pickup and return", "Transport", "Guide", "Activity equipment named in the program"],
  city: ["Local guide", "Walking route", "Meeting point in the city center", "Voucher on your phone"],
};

const EXCLUDED = [
  "Personal shopping and souvenirs",
  "Meals and drinks unless they are listed as included",
  "Optional tickets that are not named in the program",
  "Tips for the guide and driver",
];

const LANGS: Record<string, string[]> = {
  GE: ["Georgian", "English"],
  DE: ["German", "English"],
  IT: ["Italian", "English"],
  ES: ["Spanish", "English"],
  GR: ["Greek", "English"],
  AL: ["Albanian", "English"],
  ME: ["Montenegrin", "English"],
  AM: ["Armenian", "English"],
  TR: ["Turkish", "English"],
  AE: ["Arabic", "English"],
  EG: ["Arabic", "English"],
  CY: ["Greek", "English"],
  PT: ["Portuguese", "English"],
  AT: ["German", "English"],
  CZ: ["Czech", "English"],
  HU: ["Hungarian", "English"],
  HR: ["Croatian", "English"],
};

function slots(hours: number, duration: string) {
  if (/pass/i.test(duration)) return ["Any time during the pass"];
  if (hours <= 4) return ["09:00", "14:00"];
  if (hours <= 7) return ["08:30", "13:00"];
  return ["07:30"];
}

function makeTour(loc: Loc, spec: Spec): DedicatedTour {
  const child = Math.max(12, Math.round(spec.price * 0.7));
  const group = Math.round(spec.price * 3.5);
  const included = INCLUDED[spec.category] || INCLUDED.city;
  return {
    id: spec.slug,
    slug: spec.slug,
    locationId: loc.id,
    countryIso2: loc.iso,
    countryName: loc.country,
    locationName: loc.city,
    title: spec.title,
    summary: spec.summary,
    description: `${spec.summary} The visit lasts ${spec.duration} and the price starts at €${spec.price} per person.`,
    category: spec.category,
    durationLabel: spec.duration,
    durationHours: spec.hours,
    priceEur: spec.price,
    languages: [...loc.langs, "Live guide", "Written guide"],
    timeslots: slots(spec.hours, spec.duration),
    includedItems: included,
    notIncludedItems: EXCLUDED,
    itinerary: [...spec.stops, `Return to the meeting point in ${loc.city}`],
    startPoint: `Hotel pickup or the central meeting point in ${loc.city}`,
    endPoint: `Drop-off at the meeting point in ${loc.city}`,
    additionalInfo:
      "Comfortable shoes are needed. The tour is not suited to guests who cannot walk for short stretches. Show the voucher on your phone. Children under 4 join free when they do not need their own seat.",
    tickets: [
      { id: "adult", title: "Adult", note: "Per person, age 12 and over", priceEur: spec.price },
      { id: "child", title: "Child", note: "Ages 4–11, per person", priceEur: child },
      { id: "group", title: "Group of 4", note: "One price for up to 4 adults", priceEur: group },
    ],
    imageUrls: [tourPhoto(spec.image)],
    imageAlt: `${spec.title} — ${loc.city}, ${loc.country}`,
    groupSize: spec.hours >= 8 ? 16 : 12,
    minPeople: 2,
    partnerCode: TOUR_PARTNER_CODE,
  };
}

function place(id: string, code: string, city: string, country: string, iso: string, specs: Spec[]): DedicatedTour[] {
  const loc: Loc = { id, code, city, country, iso, langs: LANGS[iso] || ["English"] };
  return specs.map((spec) => makeTour(loc, spec));
}

const PLACE_COVER: Record<string, string> = {
  kutaisi: "/images/tours/places/kutaisi.webp",
  tbilisi: "/images/tours/places/tbilisi.webp",
  batumi: "/images/tours/places/batumi-garden.webp",
  yerevan: "/images/tours/places/yerevan.webp",
  "kotor-budva": "/images/tours/places/kotor.webp",
  istanbul: "/images/tours/places/hagia.webp",
  athens: "/images/tours/places/acropolis.webp",
  rome: "/images/tours/places/colosseum.webp",
  barcelona: "/images/tours/places/sagrada.webp",
  "cairo-giza": "/images/tours/places/pyramids.webp",
  prague: "/images/tours/places/charles.webp",
  budapest: "/images/tours/places/parliament.webp",
  "split-dubrovnik": "/images/tours/places/dubrovnik.webp",
  vienna: "/images/tours/places/schonbrunn.webp",
};

const LOCATIONS: { id: string; code: string; city: string; country: string; iso: string; tours: DedicatedTour[] }[] = [
  {
    id: "kutaisi",
    code: "KUTAISI",
    city: "Kutaisi",
    country: "Georgia",
    iso: "GE",
    tours: place("kutaisi", "KUTAISI", "Kutaisi", "Georgia", "GE", [
      { slug: "kutaisi-gelati-bagrati-motsameta", title: "Gelati, Bagrati & Motsameta Cultural Half-Day Tour", hours: 4, duration: "4h", price: 32, image: "/images/tours/places/gelati.webp", category: "culture", summary: "A short cultural circuit of Kutaisi’s monasteries and hilltop cathedral.", stops: ["Gelati Monastery", "Bagrati Cathedral", "Motsameta Monastery"] },
      { slug: "kutaisi-sataplia", title: "Sataplia Cave & Nature Reserve", hours: 4, duration: "4h", price: 30, image: "/images/tours/places/sataplia.webp", category: "nature", summary: "The illuminated cave and the dinosaur footprint trail above Kutaisi.", stops: ["Sataplia Cave", "Dinosaur footprint trail", "Forest viewpoint"] },
      { slug: "kutaisi-martvili", title: "Martvili Canyon", hours: 6, duration: "6h", price: 40, image: "/images/tours/places/martvili.webp", category: "nature", summary: "A boat ride between the canyon walls at Martvili.", stops: ["Martvili Canyon walk", "Boat through the canyon"] },
    ]),
  },
  {
    id: "tbilisi",
    code: "TBILISI",
    city: "Tbilisi",
    country: "Georgia",
    iso: "GE",
    tours: place("tbilisi", "TBILISI", "Tbilisi", "Georgia", "GE", [
      { slug: "tbilisi-old-town-narikala", title: "Old Tbilisi, Narikala Fortress & Sulfur Baths Walking Tour", hours: 4, duration: "4h", price: 28, image: "/images/tours/places/narikala.webp", category: "city", summary: "A walk through the old town, the fortress ridge and the bath quarter.", stops: ["Abanotubani sulfur baths", "Narikala Fortress viewpoint", "Old Tbilisi lanes and Leghvtakhevi"] },
      { slug: "tbilisi-kazbegi-gergeti", title: "Kazbegi (Stepantsminda), Gergeti & Aragvi Gorge Day Trip", hours: 11, duration: "11h", price: 55, image: "/images/tours/places/gergeti.webp", category: "nature", summary: "A day over the Georgian Military Highway to Gergeti and the Aragvi gorge.", stops: ["Ananuri fortress stop", "Gudauri viewpoint", "Gergeti Trinity Church"] },
      { slug: "tbilisi-kakheti-wine", title: "Kakheti Wine Region, Sighnaghi & Telavi Tasting Tour", hours: 10, duration: "10h", price: 52, image: "/images/tours/places/sighnaghi.webp", category: "food", summary: "Wine cellars, Sighnaghi’s walls and the Alazani valley in one day.", stops: ["Sighnaghi town walls", "Winery tasting", "Telavi old town"] },
      { slug: "tbilisi-mtskheta-uplistsikhe", title: "Mtskheta, Jvari Monastery & Gori Uplistsikhe Route", hours: 8, duration: "8h", price: 45, image: "/images/tours/places/jvari.webp", category: "culture", summary: "Ancient capitals and a cave city west of Tbilisi.", stops: ["Jvari Monastery", "Svetitskhoveli in Mtskheta", "Uplistsikhe cave town"] },
    ]),
  },
  {
    id: "batumi",
    code: "BATUMI",
    city: "Batumi",
    country: "Georgia",
    iso: "GE",
    tours: place("batumi", "BATUMI", "Batumi", "Georgia", "GE", [
      { slug: "batumi-botanical-gonio", title: "Batumi Botanical Garden, Gonio & Waterfall Day Tour", hours: 6, duration: "6h", price: 38, image: "/images/tours/places/batumi-garden.webp", category: "nature", summary: "Gardens on the coast, the Gonio fort and a waterfall inland.", stops: ["Batumi Botanical Garden", "Gonio fortress", "Waterfall walk"] },
      { slug: "batumi-makhuntseti-wine", title: "Makhuntseti Waterfall, Arch Bridge & Adjara Wine Tour", hours: 7, duration: "7h", price: 42, image: "/images/tours/places/makhuntseti.webp", category: "food", summary: "The Adjara mountains, a stone arch bridge and a local wine stop.", stops: ["Makhuntseti waterfall", "Queen Tamar arch bridge", "Adjarian wine tasting"] },
    ]),
  },
  {
    id: "yerevan",
    code: "YEREVAN",
    city: "Yerevan",
    country: "Armenia",
    iso: "AM",
    tours: place("yerevan", "YEREVAN", "Yerevan", "Armenia", "AM", [
      { slug: "yerevan-garni-geghard", title: "Garni Temple, Geghard Monastery & Symphony of Stones", hours: 6, duration: "6h", price: 39, image: "/images/tours/places/garni.webp", category: "culture", summary: "The temple, the rock monastery and the basalt cliffs.", stops: ["Garni temple", "Symphony of Stones", "Geghard monastery"] },
      { slug: "yerevan-sevan-dilijan", title: "Lake Sevan, Dilijan & Haghartsin Nature Tour", hours: 9, duration: "9h", price: 44, image: "/images/tours/places/sevan.webp", category: "nature", summary: "The lake, the forest town and a mountain monastery.", stops: ["Lake Sevan shore", "Dilijan old streets", "Haghartsin monastery"] },
    ]),
  },
  {
    id: "kotor-budva",
    code: "KOTOR-BUDVA",
    city: "Kotor",
    country: "Montenegro",
    iso: "ME",
    tours: place("kotor-budva", "KOTOR-BUDVA", "Kotor", "Montenegro", "ME", [
      { slug: "kotor-perast-boat", title: "Bay of Kotor, Perast & Our Lady of the Rocks Boat Tour", hours: 6, duration: "6h", price: 47, image: "/images/tours/places/perast.webp", category: "cruise", summary: "A boat day on the bay with a stop in Perast.", stops: ["Kotor bay departure", "Our Lady of the Rocks", "Perast waterfront"] },
      { slug: "kotor-lovcen-cetinje", title: "Lovcen National Park, Njegusi & Cetinje Mountain Tour", hours: 7, duration: "7h", price: 56, image: "/images/tours/places/lovcen.webp", category: "nature", summary: "The mountain park, the village of Njegusi and old Cetinje.", stops: ["Lovcen viewpoint", "Njegusi", "Cetinje old capital"] },
    ]),
  },
  {
    id: "istanbul",
    code: "ISTANBUL",
    city: "Istanbul",
    country: "Turkey",
    iso: "TR",
    tours: place("istanbul", "ISTANBUL", "Istanbul", "Turkey", "TR", [
      { slug: "istanbul-sultanahmet", title: "Sultanahmet, Hagia Sophia & Grand Bazaar Guided Tour", hours: 5, duration: "5h", price: 55, image: "/images/tours/places/hagia.webp", category: "culture", summary: "The historic peninsula with a guide through the main monuments and the bazaar.", stops: ["Hagia Sophia", "Sultanahmet square", "Grand Bazaar"] },
      { slug: "istanbul-bosphorus", title: "Bosphorus Strait Cruise & Two Continents Tour", hours: 4, duration: "4h", price: 38, image: "/images/tours/places/bosphorus.webp", category: "cruise", summary: "A strait cruise with time on both the European and Asian shores.", stops: ["Bosphorus cruise", "Asian-shore landing", "European-shore return"] },
    ]),
  },
  {
    id: "athens",
    code: "ATHENS",
    city: "Athens",
    country: "Greece",
    iso: "GR",
    tours: place("athens", "ATHENS", "Athens", "Greece", "GR", [
      { slug: "athens-acropolis-plaka", title: "Acropolis, Parthenon & Plaka Historic Guided Tour", hours: 4, duration: "4h", price: 58, image: "/images/tours/places/acropolis.webp", category: "culture", summary: "The Acropolis hill and a walk down through Plaka.", stops: ["Acropolis and Parthenon", "Areopagus viewpoint", "Plaka lanes"] },
    ]),
  },
  {
    id: "rome",
    code: "ROME",
    city: "Rome",
    country: "Italy",
    iso: "IT",
    tours: place("rome", "ROME", "Rome", "Italy", "IT", [
      { slug: "rome-colosseum-forum", title: "Colosseum, Roman Forum & Palatine Hill Guided Tour", hours: 3.5, duration: "3.5h", price: 68, image: "/images/tours/places/colosseum.webp", category: "culture", summary: "A guided route through the ancient center with reserved entry.", stops: ["Colosseum", "Roman Forum", "Palatine Hill"] },
    ]),
  },
  {
    id: "barcelona",
    code: "BARCELONA",
    city: "Barcelona",
    country: "Spain",
    iso: "ES",
    tours: place("barcelona", "BARCELONA", "Barcelona", "Spain", "ES", [
      { slug: "barcelona-sagrada-guell", title: "Sagrada Familia & Park Guell Architecture Tour", hours: 4, duration: "4h", price: 69, image: "/images/tours/places/sagrada.webp", category: "culture", summary: "Gaudí’s basilica and the park with timed entry and a guide.", stops: ["Sagrada Familia", "Transfer", "Park Güell"] },
    ]),
  },
  {
    id: "cairo-giza",
    code: "CAIRO-GIZA",
    city: "Cairo & Giza",
    country: "Egypt",
    iso: "EG",
    tours: place("cairo-giza", "CAIRO-GIZA", "Cairo & Giza", "Egypt", "EG", [
      { slug: "cairo-giza-saqqara", title: "Giza Pyramids, Sphinx & Saqqara Step Pyramid Tour", hours: 6, duration: "6h", price: 59, image: "/images/tours/places/pyramids.webp", category: "culture", summary: "The plateau, the Sphinx and the older step pyramid.", stops: ["Giza plateau", "Sphinx", "Saqqara"] },
    ]),
  },
  {
    id: "prague",
    code: "PRAGUE",
    city: "Prague",
    country: "Czechia",
    iso: "CZ",
    tours: place("prague", "PRAGUE", "Prague", "Czechia", "CZ", [
      { slug: "prague-castle-charles", title: "Prague Castle, Charles Bridge & Old Town Square Tour", hours: 4, duration: "4h", price: 44, image: "/images/tours/places/charles.webp", category: "culture", summary: "The castle hill, the bridge and the old square with a guide.", stops: ["Prague Castle", "Charles Bridge", "Old Town Square"] },
    ]),
  },
  {
    id: "budapest",
    code: "BUDAPEST",
    city: "Budapest",
    country: "Hungary",
    iso: "HU",
    tours: place("budapest", "BUDAPEST", "Budapest", "Hungary", "HU", [
      { slug: "budapest-castle-parliament", title: "Buda Castle, Fisherman's Bastion & Parliament Tour", hours: 4, duration: "4h", price: 42, image: "/images/tours/places/parliament.webp", category: "culture", summary: "The castle hill and the parliament from the river side.", stops: ["Buda Castle district", "Fisherman's Bastion", "Parliament viewpoint"] },
    ]),
  },
  {
    id: "split-dubrovnik",
    code: "SPLIT-DUBROVNIK",
    city: "Dubrovnik",
    country: "Croatia",
    iso: "HR",
    tours: place("split-dubrovnik", "SPLIT-DUBROVNIK", "Dubrovnik", "Croatia", "HR", [
      { slug: "dubrovnik-walls-sunset", title: "Dubrovnik Old Town Walls & Cable Car Sunset Tour", hours: 3.5, duration: "3.5h", price: 58, image: "/images/tours/places/dubrovnik.webp", category: "city", summary: "The city walls and the cable car timed for the evening.", stops: ["Old town walls", "Stradun", "Cable car sunset viewpoint"] },
    ]),
  },
  {
    id: "vienna",
    code: "VIENNA",
    city: "Vienna",
    country: "Austria",
    iso: "AT",
    tours: place("vienna", "VIENNA", "Vienna", "Austria", "AT", [
      { slug: "vienna-schonbrunn-ring", title: "Schonbrunn Palace, Hofburg & Imperial Ring Tour", hours: 4, duration: "4h", price: 64, image: "/images/tours/places/schonbrunn.webp", category: "culture", summary: "The palace, the Hofburg quarter and the ring.", stops: ["Schönbrunn", "Hofburg", "Ringstrasse landmarks"] },
    ]),
  },
];

export function allDedicatedTours(): DedicatedTour[] {
  return LOCATIONS.flatMap((loc) => loc.tours);
}

export function dedicatedLocationOptions() {
  return LOCATIONS.map((loc) => ({
    id: loc.id,
    code: loc.code,
    city: loc.city,
    country: loc.country,
    countryIso2: loc.iso,
  }));
}

export function findDedicatedTour(slug: string): DedicatedTour | null {
  const key = slug.trim().toLowerCase();
  return allDedicatedTours().find((tour) => tour.slug === key || tour.id === key) ?? null;
}

export function toursToPublicCatalog(tours: DedicatedTour[]): { places: TourPlaceCard[]; tours: PublicTourOffer[] } {
  const options = dedicatedLocationOptions();
  const order = new Map(options.map((item, index) => [item.id, index]));
  const grouped = new Map<string, DedicatedTour[]>();
  for (const tour of tours) {
    const list = grouped.get(tour.locationId) || [];
    list.push(tour);
    grouped.set(tour.locationId, list);
  }
  const places: TourPlaceCard[] = [...grouped.entries()]
    .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
    .map(([id, list]) => {
      const loc = options.find((item) => item.id === id);
      const code = loc?.code || id.toUpperCase();
      return {
        code,
        label: list[0]?.locationName || loc?.city || id,
        country: list[0]?.countryName || loc?.country || "",
        countryIso2: list[0]?.countryIso2 || loc?.countryIso2 || "",
        kind: "city" as const,
        imageUrl: tourListingPhoto(PLACE_COVER[id] || list[0]?.imageUrls[0] || IMG.hike),
        tourCount: list.length,
        keys: [code, id],
      };
    });
  const offers: PublicTourOffer[] = tours.map((tour) => {
    const loc = options.find((item) => item.id === tour.locationId);
    return {
      id: tour.slug,
      slug: tour.slug,
      title: tour.title,
      summary: tour.summary,
      dayCount: 1,
      durationLabel: tour.durationLabel,
      imageUrl: tour.imageUrls[0] || IMG.hike,
      priceFromEur: tour.priceEur,
      priceEur: tour.priceEur,
      pricePerPerson: true,
      groupSize: tour.groupSize,
      minPeople: tour.minPeople,
      placeCodes: [loc?.code || tour.locationId.toUpperCase(), tour.locationId],
    };
  });
  return { places, tours: offers };
}

export function dedicatedPublicCatalog(): { places: TourPlaceCard[]; tours: PublicTourOffer[] } {
  const places: TourPlaceCard[] = LOCATIONS.map((loc) => ({
    code: loc.code,
    label: loc.city,
    country: loc.country,
    countryIso2: loc.iso,
    kind: "city" as const,
    imageUrl: tourListingPhoto(PLACE_COVER[loc.id] || loc.tours[0]?.imageUrls[0] || IMG.hike),
    tourCount: loc.tours.length,
    keys: [loc.code, loc.id],
  }));
  const tours: PublicTourOffer[] = allDedicatedTours().map((tour) => ({
    id: tour.slug,
    slug: tour.slug,
    title: tour.title,
    summary: tour.summary,
    dayCount: Math.max(1, Math.round(tour.durationHours / 24)),
    durationLabel: tour.durationLabel,
    imageUrl: tour.imageUrls[0] || IMG.hike,
    priceFromEur: tour.priceEur,
    priceEur: tour.priceEur,
    pricePerPerson: true,
    groupSize: tour.groupSize,
    minPeople: tour.minPeople,
    placeCodes: [LOCATIONS.find((loc) => loc.id === tour.locationId)?.code || tour.locationId.toUpperCase()],
  }));
  return { places, tours };
}

export function emptyDedicatedTour(locationId = "tbilisi"): DedicatedTour {
  const loc = LOCATIONS.find((item) => item.id === locationId) || LOCATIONS[1];
  const tour = makeTour(
    { id: loc.id, code: loc.code, city: loc.city, country: loc.country, iso: loc.iso, langs: LANGS[loc.iso] || ["English"] },
    {
      slug: "",
      title: "",
      hours: 4,
      duration: "4h",
      price: 40,
      image: "hike",
      category: "city",
      summary: "",
      stops: ["First stop"],
    },
  );
  return {
    ...tour,
    imageUrls: [],
    description: "",
    additionalInfo: "",
    languages: ["English"],
    includedItems: ["Local guide"],
    notIncludedItems: ["Personal shopping and souvenirs"],
    itinerary: ["Colosseum", "Return to the meeting point in Rome"],
    startPoint: "Hotel pickup or the central meeting point in Rome",
    endPoint: "Drop-off at the meeting point in Rome",
    minPeople: 1,
    tickets: [{ id: "adult", title: "Adult", note: "", priceEur: tour.priceEur, people: 1 }],
  };
}
