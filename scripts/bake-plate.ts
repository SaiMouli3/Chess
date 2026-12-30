/**
 * Bakes the original case and dial (no data) from the WebGL clock into public/art.
 * The 2D fallback, share cards and videos draw live data over this plate, so every surface shows the same object.
 * Usage: npx tsx scripts/bake-plate.ts        (needs a Chromium for Playwright)
 */
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";

const test = process.argv[2]; // optional: write a full lit test frame to this path instead
const size = test ? 1100 : 2200;
const js = await build({ stdin: { contents: `
  import { ClockEngine } from "./lib/clock/engine"; import { Bitset } from "./lib/bitset";
  const c = document.querySelector("canvas"); const e = new ClockEngine(c, { now: () => 40271.4, force: true, plate: ${!test} });
  const b = new Bitset(), p = new Bitset(); for (let i=0;i<60;i++) b.set((i*7919*13)%86400); b.set(40271);
  e.setData(b,p); ${process.argv[3] ?? ""}
  e.setLayout({ width:${size}, height:${size}, cx:${size / 2}, cy:${size / 2}, diameter:${size}*0.96 });
  window.shot = (t) => { if (t===undefined) e.still(); else { e.intro={kind:"full",at:0}; e.draw(t); } return c.toDataURL("image/png"); };`,
  resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "iife", alias: { "@": process.cwd() } });
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const p = await b.newPage(); p.on("console", (m) => m.type() !== "warning" && console.log(m.text())); p.on("pageerror", (e) => console.log("ERR", e.message));
await p.setContent(`<canvas style="width:${size}px;height:${size}px"></canvas>`); await p.addScriptTag({ content: js.outputFiles[0].text });
const grab = async (t?: number) => Buffer.from((await p.evaluate((t) => (window as any).shot(t), t) as string).split(",")[1], "base64");
if (test) {
  await sharp(await grab()).flatten({ background: "#080909" }).toFile(`${test}-final.png`);
  for (const t of (process.argv[4] ?? "").split(",").filter(Boolean)) await sharp(await grab(+t)).flatten({ background: "#080909" }).toFile(`${test}-${t}.png`);
} else {
  mkdirSync("public/art", { recursive: true }); mkdirSync("assets/art", { recursive: true });
  const png = await grab();
  await sharp(png).resize(1200).webp({ quality: 88 }).toFile("public/art/clock-plate.webp");
  await sharp(png).resize(640).webp({ quality: 86 }).toFile("public/art/clock-plate-640.webp");
  writeFileSync("assets/art/clock-plate.png", await sharp(png).resize(1600).png({ compressionLevel: 9 }).toBuffer());
}
await b.close();
