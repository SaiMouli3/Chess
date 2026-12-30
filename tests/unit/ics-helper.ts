import { buildIcs } from "@/lib/ics";
export const calendar = () => buildIcs({ second: 40271, title: "Für die Person, die mein Leben verändert hat; ein sehr langer Titel, wirklich", url: "https://example.com/second/11-11-11", brand: "86,400", host: "example.com", until: "2027-06-10T00:00:00Z", now: Date.parse("2026-06-10T11:00:00Z"), daily: true });
