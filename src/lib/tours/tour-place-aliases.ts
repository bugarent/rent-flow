/**
 * Edge-safe aliases so `/tours?place=KUT` collapses onto `/tours/place/KUTAISI`
 * without loading the full tours catalog in middleware.
 */
export const TOUR_PLACE_CANONICAL: Record<string, string> = {
  KUTAISI: "KUTAISI",
  KUT: "KUTAISI",
  "CITY-KUTAISI": "KUTAISI",
  TBILISI: "TBILISI",
  TBS: "TBILISI",
  "CITY-TBILISI": "TBILISI",
  BATUMI: "BATUMI",
  BUS: "BATUMI",
  "CITY-BATUMI": "BATUMI",
  YEREVAN: "YEREVAN",
  EVN: "YEREVAN",
  "CITY-YEREVAN": "YEREVAN",
  "KOTOR-BUDVA": "KOTOR-BUDVA",
  KOTOR: "KOTOR-BUDVA",
  TIV: "KOTOR-BUDVA",
  ISTANBUL: "ISTANBUL",
  IST: "ISTANBUL",
  ATHENS: "ATHENS",
  ATH: "ATHENS",
  ROME: "ROME",
  FCO: "ROME",
  CIA: "ROME",
  BARCELONA: "BARCELONA",
  BCN: "BARCELONA",
  "CAIRO-GIZA": "CAIRO-GIZA",
  CAIRO: "CAIRO-GIZA",
  CAI: "CAIRO-GIZA",
  PRAGUE: "PRAGUE",
  PRG: "PRAGUE",
  BUDAPEST: "BUDAPEST",
  BUD: "BUDAPEST",
  "SPLIT-DUBROVNIK": "SPLIT-DUBROVNIK",
  SPLIT: "SPLIT-DUBROVNIK",
  SPU: "SPLIT-DUBROVNIK",
  DUBROVNIK: "SPLIT-DUBROVNIK",
  DBV: "SPLIT-DUBROVNIK",
  VIENNA: "VIENNA",
  VIE: "VIENNA",
};

export function canonicalTourPlaceCode(raw: string): string | null {
  const key = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-");
  if (!key) return null;
  return TOUR_PLACE_CANONICAL[key] || (/^[A-Z0-9-]{2,40}$/.test(key) ? key : null);
}
