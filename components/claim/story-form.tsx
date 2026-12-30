"use client";
import { useRef, type ReactNode } from "react";
import { categories, categoryLabels, limits } from "@/config/site";
import { StaticDigits } from "@/components/clock/digits";
import { MomentBody } from "@/components/story/moment-card";
import { contentSchema, giftSchema, safeUrl } from "@/lib/validation";
import { draftContent, type Draft } from "@/lib/client/draft";
import { imageUrl } from "@/lib/moment";
import { ImageField } from "./image-field";

export type StoryFields = Omit<Draft, "second" | "previewed">;
export function validateStory(d: StoryFields): Record<string, string> {
  const e: Record<string, string> = {}, c = contentSchema.safeParse({ ...draftContent(d as Draft), category: d.category || undefined }); if (!c.success) for (const i of c.error.issues) e[String(i.path[0])] ??= i.message;
  if (d.gift) { const g = giftSchema.safeParse(d.gift); if (!g.success) for (const i of g.error.issues) e[`gift.${String(i.path[0])}`] ??= i.message; } return e;
}
export function StoryForm({ value: d, onChange, errors, children }: { value: StoryFields; onChange: (p: Partial<StoryFields>) => void; errors: Record<string, string>; children?: ReactNode }) {
  const F = (k: "displayName" | "headline" | "message" | "externalUrl" | "location" | "dedication", label: string, max: number, opt: { optional?: boolean; area?: boolean; placeholder?: string; type?: string; auto?: string } = {}) => {
    const p = { id: k, name: k, className: "input", value: d[k], placeholder: opt.placeholder, maxLength: max, "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `${k}-e` : undefined, onChange: (e: any) => onChange({ [k]: e.target.value }) };
    return <div className="field"><label htmlFor={k}>{label}<span className="count">{k === "externalUrl" ? "Optional" : `${opt.optional ? "Optional, " : ""}${d[k].length} / ${max}`}</span></label>{opt.area ? <textarea rows={4} {...p} /> : <input type={opt.type ?? "text"} inputMode={opt.type === "url" ? "url" : undefined} autoComplete={opt.auto ?? "off"} {...p} />}{errors[k] && <p className="err" id={`${k}-e`} role="alert">{errors[k]}</p>}</div>;
  };
  const G = (k: "senderName" | "recipientName" | "privateMessage", label: string, max: number, optional: boolean, area = false) => { const id = `gift.${k}`, p = { id, className: "input", maxLength: max, value: d.gift![k], "aria-invalid": !!errors[id], onChange: (e: any) => onChange({ gift: { ...d.gift!, [k]: e.target.value } }) }; return <div className="field"><label htmlFor={id}>{label}<span className="count">{optional ? "Optional, " : ""}{d.gift![k].length} / {max}</span></label>{area ? <textarea rows={5} {...p} /> : <input {...p} />}{errors[id] && <p className="err" role="alert">{errors[id]}</p>}</div>; };
  return (
    <div className="grid gap-7">
      {d.gift && <fieldset className="grid gap-6 border-0 border-l border-gold-dark pl-5 m-0"><legend className="sr">Private gift note</legend><p className="text-ink2 text-[15px]">These words are only for the person who opens your gift. They are never published.</p>{G("senderName", "Your name", limits.giftName, false)}{G("recipientName", "Their name", limits.giftName, true)}{G("privateMessage", "Private message", limits.giftMessage, true, true)}</fieldset>}
      <fieldset className="border-0 p-0 m-0" id="category" tabIndex={-1}><legend className="text-sm mb-2">What kind of moment is it?</legend><div className="flex flex-wrap gap-2">{categories.map((c) => <button key={c} type="button" className="chip" aria-pressed={d.category === c} onClick={() => onChange({ category: c })}>{{ ...categoryLabels, memory: "Memory", birthday: "Birthday", achievement: "Achievement", creator: "Creator", business: "Business" }[c]}</button>)}</div>{errors.category && <p className="err mt-2" role="alert">Choose a category.</p>}</fieldset>
      {F("displayName", "Display name", limits.displayName, { placeholder: "As it should appear", auto: "nickname" })}{F("headline", "Headline", limits.headline, { placeholder: "To the person who changed my life." })}{F("message", "Message", limits.message, { area: true, optional: true })}
      <ImageField value={d.image} onChange={(image) => onChange({ image })} error={errors.imageAssetId} />{F("dedication", "Dedicated to", limits.dedication, { optional: true, placeholder: "Mum" })}{F("location", "City and country", limits.location, { optional: true, placeholder: "Bengaluru, India" })}{F("externalUrl", "Website", 300, { type: "url", optional: true, placeholder: "https://example.com" })}{children}
    </div>
  );
}
export function StoryPreview({ d, second }: { d: StoryFields; second: number }) { return <div className="pv">{d.image && <img className="pv-img" src={imageUrl(d.image.id)} alt={d.image.alt} />}<div className="pv-in"><p className="pv-t"><StaticDigits second={second} /></p><MomentBody preview m={{ headline: d.headline, message: d.message, displayName: d.displayName, dedication: d.dedication || null, location: d.location || null, url: safeUrl(d.externalUrl) }} /></div></div>; }
export function useFocusError() { const t = useRef<ReturnType<typeof setTimeout>>(undefined); return (e: Record<string, string>) => { clearTimeout(t.current); t.current = setTimeout(() => { const order = ["gift.senderName", "gift.recipientName", "gift.privateMessage", "category", "displayName", "headline", "message", "dedication", "location", "externalUrl"], k = order.find((x) => e[x]); if (k) document.getElementById(k)?.focus(); }, 30); }; }
