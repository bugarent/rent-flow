import { tourLocationsForCountries } from "../src/lib/tours/tour-location-options";

const ge = tourLocationsForCountries(["GE"]);
const it = tourLocationsForCountries(["IT"]);
const none = tourLocationsForCountries([]);
console.log("GE", ge.length, ge.map((item) => item.city).join(" | "));
console.log("IT", it.length, it.slice(0, 12).map((item) => `${item.id}:${item.city}`).join(" | "));
console.log("none", none.length);
const kutaisi = ge.find((item) => item.city === "Kutaisi");
const svaneti = ge.find((item) => item.city === "Svaneti");
console.log("kutaisi", kutaisi);
console.log("svaneti", svaneti);
