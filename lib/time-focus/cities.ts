import type { WorldCity } from "./types";

/** Curated IANA city list (offline; no network lookup). */
export const CITY_CATALOG: WorldCity[] = [
  { id: "honolulu", name: "Honolulu", country: "United States", tz: "Pacific/Honolulu" },
  { id: "anchorage", name: "Anchorage", country: "United States", tz: "America/Anchorage" },
  { id: "los-angeles", name: "Los Angeles", country: "United States", tz: "America/Los_Angeles" },
  { id: "vancouver", name: "Vancouver", country: "Canada", tz: "America/Vancouver" },
  { id: "denver", name: "Denver", country: "United States", tz: "America/Denver" },
  { id: "mexico-city", name: "Mexico City", country: "Mexico", tz: "America/Mexico_City" },
  { id: "chicago", name: "Chicago", country: "United States", tz: "America/Chicago" },
  { id: "new-york", name: "New York", country: "United States", tz: "America/New_York" },
  { id: "toronto", name: "Toronto", country: "Canada", tz: "America/Toronto" },
  { id: "bogota", name: "Bogotá", country: "Colombia", tz: "America/Bogota" },
  { id: "lima", name: "Lima", country: "Peru", tz: "America/Lima" },
  { id: "santiago", name: "Santiago", country: "Chile", tz: "America/Santiago" },
  { id: "sao-paulo", name: "São Paulo", country: "Brazil", tz: "America/Sao_Paulo" },
  { id: "buenos-aires", name: "Buenos Aires", country: "Argentina", tz: "America/Argentina/Buenos_Aires" },
  { id: "reykjavik", name: "Reykjavík", country: "Iceland", tz: "Atlantic/Reykjavik" },
  { id: "london", name: "London", country: "United Kingdom", tz: "Europe/London" },
  { id: "dublin", name: "Dublin", country: "Ireland", tz: "Europe/Dublin" },
  { id: "lisbon", name: "Lisbon", country: "Portugal", tz: "Europe/Lisbon" },
  { id: "madrid", name: "Madrid", country: "Spain", tz: "Europe/Madrid" },
  { id: "paris", name: "Paris", country: "France", tz: "Europe/Paris" },
  { id: "berlin", name: "Berlin", country: "Germany", tz: "Europe/Berlin" },
  { id: "rome", name: "Rome", country: "Italy", tz: "Europe/Rome" },
  { id: "amsterdam", name: "Amsterdam", country: "Netherlands", tz: "Europe/Amsterdam" },
  { id: "stockholm", name: "Stockholm", country: "Sweden", tz: "Europe/Stockholm" },
  { id: "athens", name: "Athens", country: "Greece", tz: "Europe/Athens" },
  { id: "istanbul", name: "Istanbul", country: "Türkiye", tz: "Europe/Istanbul" },
  { id: "cairo", name: "Cairo", country: "Egypt", tz: "Africa/Cairo" },
  { id: "lagos", name: "Lagos", country: "Nigeria", tz: "Africa/Lagos" },
  { id: "nairobi", name: "Nairobi", country: "Kenya", tz: "Africa/Nairobi" },
  { id: "johannesburg", name: "Johannesburg", country: "South Africa", tz: "Africa/Johannesburg" },
  { id: "moscow", name: "Moscow", country: "Russia", tz: "Europe/Moscow" },
  { id: "riyadh", name: "Riyadh", country: "Saudi Arabia", tz: "Asia/Riyadh" },
  { id: "dubai", name: "Dubai", country: "United Arab Emirates", tz: "Asia/Dubai" },
  { id: "tehran", name: "Tehran", country: "Iran", tz: "Asia/Tehran" },
  { id: "karachi", name: "Karachi", country: "Pakistan", tz: "Asia/Karachi" },
  { id: "mumbai", name: "Mumbai", country: "India", tz: "Asia/Kolkata" },
  { id: "kathmandu", name: "Kathmandu", country: "Nepal", tz: "Asia/Kathmandu" },
  { id: "dhaka", name: "Dhaka", country: "Bangladesh", tz: "Asia/Dhaka" },
  { id: "bangkok", name: "Bangkok", country: "Thailand", tz: "Asia/Bangkok" },
  { id: "jakarta", name: "Jakarta", country: "Indonesia", tz: "Asia/Jakarta" },
  { id: "singapore", name: "Singapore", country: "Singapore", tz: "Asia/Singapore" },
  { id: "kuala-lumpur", name: "Kuala Lumpur", country: "Malaysia", tz: "Asia/Kuala_Lumpur" },
  { id: "hong-kong", name: "Hong Kong", country: "China", tz: "Asia/Hong_Kong" },
  { id: "manila", name: "Manila", country: "Philippines", tz: "Asia/Manila" },
  { id: "shanghai", name: "Shanghai", country: "China", tz: "Asia/Shanghai" },
  { id: "taipei", name: "Taipei", country: "Taiwan", tz: "Asia/Taipei" },
  { id: "seoul", name: "Seoul", country: "South Korea", tz: "Asia/Seoul" },
  { id: "tokyo", name: "Tokyo", country: "Japan", tz: "Asia/Tokyo" },
  { id: "perth", name: "Perth", country: "Australia", tz: "Australia/Perth" },
  { id: "adelaide", name: "Adelaide", country: "Australia", tz: "Australia/Adelaide" },
  { id: "sydney", name: "Sydney", country: "Australia", tz: "Australia/Sydney" },
  { id: "auckland", name: "Auckland", country: "New Zealand", tz: "Pacific/Auckland" },
];

export const DEFAULT_CITY_IDS = ["new-york", "london", "tokyo"];

export function searchCities(query: string, excludeIds: string[] = []): WorldCity[] {
  const q = query.trim().toLowerCase();
  return CITY_CATALOG.filter((c) => !excludeIds.includes(c.id) && (!q || `${c.name} ${c.country} ${c.tz}`.toLowerCase().includes(q))).slice(0, 12);
}
