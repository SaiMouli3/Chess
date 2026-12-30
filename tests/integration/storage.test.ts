import { expect, it } from "vitest";
import { asAnon } from "@/lib/server/db";
import { storage } from "@/lib/server/storage";
import { env } from "@/lib/server/env";
import { useDatabase } from "./kit";
useDatabase();
it("keeps files in the database, out of reach of visitors", async () => { env().STORAGE_DRIVER = "database"; const s = storage(), bytes = new Uint8Array([0, 255, 10, 0, 7]); await s.put("a/b.webp", bytes, "image/webp"); await s.put("a/b.webp", bytes, "image/webp"); expect(await s.get("a/b.webp")).toEqual(bytes); await expect(asAnon((db) => db.query("select 1 from stored_files"))).rejects.toMatchObject({ code: "42501" }); await s.remove("a/b.webp"); expect(await s.get("a/b.webp")).toBeNull(); await expect(s.get("../x")).rejects.toThrow(); });
