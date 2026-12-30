import type { Category } from "@/config/site";
/** The complete public shape of a story. Contains no account, payment or gift information. */
export interface Moment {
  second: number; displayName: string; headline: string; message: string; category: Category;
  image: { id: string; alt: string; width: number; height: number } | null;
  url: string | null; location: string | null; dedication: string | null;
  claimedAt: string; endsAt: string; versionId: string; demo: boolean; views?: number;
}
export const imageUrl = (id: string) => `/api/media/${id}`;
