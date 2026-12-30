import { limits } from "@/config/site";
import { anonOwner, getUser } from "@/lib/server/auth";
import { AppError } from "@/lib/server/errors";
import { clientIp, json, rateLimit, route } from "@/lib/server/http";
import { saveUpload } from "@/lib/server/images";
export const maxDuration = 60;
export const POST = route(async (req) => {
  await rateLimit("upload", clientIp(req), 30, 3600);
  const tooBig = () => new AppError(413, "too_large", "That photograph is larger than 8 MB.");
  if (Number(req.headers.get("content-length") ?? 0) > limits.uploadBytes) throw tooBig();
  // Read with a hard stop: the declared length is only a claim.
  const chunks: Uint8Array[] = []; let n = 0;
  if (!req.body) throw new AppError(400, "empty", "No photograph arrived. Please try again.");
  for await (const c of req.body as unknown as AsyncIterable<Uint8Array>) { n += c.length; if (n > limits.uploadBytes) throw tooBig(); chunks.push(c); }
  const user = await getUser(), anon = user ? null : await anonOwner(true);
  return json(await saveUpload(new Uint8Array(Buffer.concat(chunks)), { userId: user?.id ?? null, anon }), { status: 201 });
});
