import "./server-only";
import path from "node:path";
import { createCanvas, GlobalFonts, loadImage, type Canvas, type Image } from "@napi-rs/canvas";
import sharp from "sharp";
import { displayHost, site } from "@/config/site";
import type { Moment } from "@/lib/moment";
import { drawBrandCard, drawCard, formats, type CardData, type Format } from "@/lib/render/cards";
import { sql } from "./db";
import { storage } from "./storage";

let ready: Promise<Image> | null = null;
/** Fonts and the baked plate are repository assets, so rendering never touches the network. */
export const plate = () => (ready ??= (async () => {
  const dir = path.join(process.cwd(), "assets/fonts");
  const font = (f: string, name: string) => GlobalFonts.registerFromPath(path.join(dir, f), name);
  font("instrument-serif-latin-400-normal.woff2", "InstrumentSerif"); font("Geist-Regular.ttf", "Geist"); font("Geist-Light.ttf", "GeistLight"); font("GeistMono-Regular.ttf", "GeistMono");
  return loadImage(path.join(process.cwd(), "assets/art/clock-plate.png"));
})());
export async function photoFor(assetId: string | null | undefined) {
  if (!assetId) return undefined;
  const [a] = await sql<{ storage_path: string }>(`select storage_path from media_assets where id = $1 and processing_status = 'ready'`, [assetId]);
  const data = a && (await storage().get(a.storage_path));
  return data ? loadImage(await sharp(data).resize(1000, 1000, { fit: "inside" }).png().toBuffer()) : undefined;
}
export async function cardData(m: Pick<Moment, "second" | "headline" | "displayName" | "image">): Promise<CardData> {
  return { second: m.second, headline: m.headline, name: m.displayName, host: displayHost, brand: site.name, plate: await plate(), photo: await photoFor(m.image?.id) };
}
const png = async (c: Canvas) => new Uint8Array(await c.encode("png"));
export async function renderCard(m: Pick<Moment, "second" | "headline" | "displayName" | "image">, format: Format) {
  const [w, h] = formats[format], c = createCanvas(w, h); drawCard(c.getContext("2d"), format, await cardData(m)); return png(c);
}
export async function renderBrandCard(second?: number) {
  const c = createCanvas(...(formats.wide as unknown as [number, number])); drawBrandCard(c.getContext("2d"), { plate: await plate(), brand: site.name, lines: site.headline, second }); return png(c);
}
