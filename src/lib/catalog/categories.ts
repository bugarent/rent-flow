import type { MappedCarModel } from "@/lib/catalog/car-models";
import { carMatchesMappedModels } from "@/lib/cars/category-mapping";

/** Standard rental class slugs used on the partner form and search filters. */
export type VehicleCategoryId =
  | "mini"
  | "economy"
  | "compact"
  | "standard"
  | "compact-suv"
  | "suv"
  | "minivan"
  | "camper"
  | "luxury";

export const VEHICLE_CATEGORIES: {
  id: VehicleCategoryId;
  name: string;
  /** Legacy single example label */
  model: string;
  image: string;
  mappedModels: MappedCarModel[];
}[] = [
  {
    id: "mini",
    name: "Mini",
    model: "Fiat 500",
    image: "https://images.unsplash.com/photo-1541899481282-d53bff3f048b?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Fiat", model: "500" },
      { make: "Smart", model: "Fortwo" },
      { make: "Toyota", model: "Aygo" },
      { make: "Hyundai", model: "i10" },
      { make: "Kia", model: "Picanto" },
    ],
  },
  {
    id: "economy",
    name: "Economy",
    model: "Toyota Yaris",
    image: "https://images.unsplash.com/photo-1623869675781-80aa31012a5a?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Toyota", model: "Yaris" },
      { make: "Toyota", model: "Corolla" },
      { make: "Renault", model: "Clio" },
      { make: "Skoda", model: "Fabia" },
      { make: "Volkswagen", model: "Polo" },
      { make: "VW", model: "Polo" },
      { make: "Ford", model: "Fiesta" },
      { make: "Hyundai", model: "i20" },
    ],
  },
  {
    id: "compact",
    name: "Compact",
    model: "VW Golf",
    image: "https://images.unsplash.com/photo-1541899481282-d53bff3f048b?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Volkswagen", model: "Golf" },
      { make: "VW", model: "Golf" },
      { make: "Toyota", model: "Corolla" },
      { make: "Honda", model: "Civic" },
      { make: "Hyundai", model: "Elantra" },
      { make: "Kia", model: "Ceed" },
      { make: "Skoda", model: "Octavia" },
    ],
  },
  {
    id: "standard",
    name: "Standard / Intermediate",
    model: "Toyota Camry",
    image: "https://images.unsplash.com/photo-1541899481282-d53bff3f048b?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Toyota", model: "Camry" },
      { make: "Mazda", model: "6" },
      { make: "Hyundai", model: "Sonata" },
      { make: "Skoda", model: "Superb" },
      { make: "Volkswagen", model: "Passat" },
      { make: "VW", model: "Passat" },
    ],
  },
  {
    id: "compact-suv",
    name: "Compact SUV / Crossover",
    model: "Toyota C-HR",
    image: "https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Toyota", model: "C-HR" },
      { make: "Toyota", model: "Corolla Cross" },
      { make: "Nissan", model: "Juke" },
      { make: "Hyundai", model: "Kona" },
      { make: "Kia", model: "Stonic" },
      { make: "Volkswagen", model: "T-Roc" },
      { make: "VW", model: "T-Roc" },
    ],
  },
  {
    id: "suv",
    name: "SUV / Crossover",
    model: "Toyota RAV4",
    image: "https://images.unsplash.com/photo-1621007947382-bb3c3994e3fb?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Toyota", model: "RAV4" },
      { make: "Nissan", model: "Qashqai" },
      { make: "Hyundai", model: "Tucson" },
      { make: "Kia", model: "Sportage" },
      { make: "Jeep", model: "Compass" },
      { make: "Volkswagen", model: "Tiguan" },
      { make: "VW", model: "Tiguan" },
    ],
  },
  {
    id: "minivan",
    name: "Minivan",
    model: "Mercedes-Benz V-Class",
    image: "https://images.unsplash.com/photo-1544620341-11cb2cd96b6d?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Mercedes-Benz", model: "V-Class" },
      { make: "Volkswagen", model: "Multivan" },
      { make: "VW", model: "Multivan" },
      { make: "Ford", model: "Tourneo" },
      { make: "Peugeot", model: "Traveller" },
      { make: "Kia", model: "Carens" },
      { make: "Kia", model: "Rondo" },
      { make: "Kia", model: "Carnival" },
      { make: "Kia", model: "Sedona" },
    ],
  },
  {
    id: "camper",
    name: "Camper",
    model: "VW California",
    image: "https://images.unsplash.com/photo-1527786356903-4b35b0c48fff?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Volkswagen", model: "California" },
      { make: "VW", model: "California" },
    ],
  },
  {
    id: "luxury",
    name: "Luxury / Premium",
    model: "Mercedes-Benz S-Class",
    image: "https://images.unsplash.com/photo-1563720223185-11003d516935?auto=format&fit=crop&w=900&q=80",
    mappedModels: [
      { make: "Mercedes-Benz", model: "S-Class" },
      { make: "Mercedes-Benz", model: "E-Class" },
      { make: "BMW", model: "5 Series" },
      { make: "BMW", model: "7 Series" },
      { make: "Audi", model: "A6" },
      { make: "Audi", model: "A8" },
    ],
  },
];

/** Prefer this order in partner/admin category dropdowns. */
export const VEHICLE_CATEGORY_ORDER: VehicleCategoryId[] = VEHICLE_CATEGORIES.map((c) => c.id);

export function suggestCategorySlugForMakeModel(make: string, model: string): string | null {
  for (const category of VEHICLE_CATEGORIES) {
    if (carMatchesMappedModels(make, model, category.mappedModels)) return category.id;
  }
  return null;
}
