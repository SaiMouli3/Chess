import { displayHost, site } from "@/config/site";
import { formatSecond, formatDate, toSlug } from "@/lib/time";
import { formatMoney } from "@/lib/pricing";

export interface Mail { subject: string; html: string; text: string }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface Layout { subject: string; stamp?: string; title: string; lines: string[]; action?: { label: string; url: string }; note?: string }
function render(l: Layout): Mail {
  const serif = "'Instrument Serif',Georgia,'Times New Roman',serif", sans = "Helvetica,Arial,sans-serif";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(l.subject)}</title></head>
<body style="margin:0;background:#F4F1E9;color:#1B1A17"><div style="display:none;max-height:0;overflow:hidden">${esc(l.lines[0] ?? l.title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1E9"><tr><td align="center" style="padding:48px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;text-align:left">
<tr><td style="font:13px ${sans};letter-spacing:1px;color:#6B5630;padding-bottom:36px">${esc(site.name)}</td></tr>
${l.stamp ? `<tr><td style="font:300 44px ${sans};letter-spacing:-1px;color:#1B1A17;padding-bottom:20px">${esc(l.stamp)}</td></tr>` : ""}
<tr><td><h1 style="font:400 30px/1.2 ${serif};margin:0 0 16px">${esc(l.title)}</h1></td></tr>
${l.lines.map((p) => `<tr><td style="font:16px/1.6 ${sans};color:#45423A;padding-bottom:14px">${esc(p)}</td></tr>`).join("")}
${l.action ? `<tr><td style="padding:18px 0 28px"><a href="${esc(l.action.url)}" style="display:inline-block;background:#1B1A17;color:#F4F1E9;font:500 15px ${sans};text-decoration:none;padding:14px 24px;border-radius:3px">${esc(l.action.label)}</a></td></tr>` : ""}
${l.note ? `<tr><td style="font:13px/1.6 ${sans};color:#6E6A60;padding-bottom:14px">${esc(l.note)}</td></tr>` : ""}
<tr><td style="border-top:1px solid #DAD4C6;padding-top:20px;font:12px/1.6 ${sans};color:#6E6A60">${esc(site.name)} &middot; ${esc(displayHost)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [site.name, l.stamp, l.title, ...l.lines, l.action && `${l.action.label}: ${l.action.url}`, l.note].filter(Boolean).join("\n\n");
  return { subject: l.subject, html, text };
}
const dash = `${site.url}/dashboard`;

export const magicLink = (p: { url: string; code: string; minutes: number }) => render({
  subject: `${p.code} is your sign-in code`, stamp: p.code, title: "Sign in",
  lines: [`Enter this code where you left off, or use the button below. Both expire in ${p.minutes} minutes and work once.`],
  action: { label: "Sign in", url: p.url }, note: "If you did not ask for this, you can ignore it. Nobody can sign in without this email.",
});

/** Templates for queued jobs. `p` always comes from our own database. */
export interface JobPayload { second: number; headline?: string; amount?: number; currency?: string; orderId?: string; endAt?: string; startAt?: string; reason?: string; days?: number; tax?: number; kind?: string }
export type JobType = "receipt" | "confirmation" | "approved" | "changes_requested" | "rejected" | "gift_redeemed" | "gift_opened" | "renewal_reminder" | "expired" | "refund";
export const jobTemplates: Record<JobType, (p: JobPayload) => Mail> = {
  receipt: (p) => render({
    subject: `Receipt for ${formatSecond(p.second)} UTC`, stamp: formatSecond(p.second), title: "Payment received",
    lines: [`${p.kind === "renewal" ? "Renewal" : "One-year reservation"} of one second on ${site.name}: ${formatMoney(p.amount!, p.currency)}${p.tax ? `, including ${formatMoney(p.tax, p.currency)} tax` : ""}.`, `Order ${p.orderId}`],
    action: { label: "View receipt", url: `${site.url}/dashboard/billing` },
  }),
  confirmation: (p) => render({
    subject: `${formatSecond(p.second)} UTC is reserved for you`, stamp: formatSecond(p.second), title: "This second is yours.",
    lines: ["Your story is waiting for review. We read every one by hand before it appears.", "Your year begins the moment it is approved, so waiting costs you nothing."],
    action: { label: "See your second", url: dash },
  }),
  approved: (p) => render({
    subject: `${formatSecond(p.second)} UTC is live`, stamp: formatSecond(p.second), title: p.headline || "Your story is live.",
    lines: [`It appears every day at ${formatSecond(p.second)} UTC until ${formatDate(p.endAt!)}.`],
    action: { label: "Watch it", url: `${site.url}/second/${toSlug(p.second)}` },
  }),
  changes_requested: (p) => render({
    subject: `A small change is needed for ${formatSecond(p.second)} UTC`, stamp: formatSecond(p.second), title: "Your story needs a small change.",
    lines: [p.reason || "Please review our content guidelines.", "Your second is still reserved for you. Edit the story and we will look again."],
    action: { label: "Edit your story", url: dash },
  }),
  rejected: (p) => render({
    subject: `We could not publish your story for ${formatSecond(p.second)} UTC`, stamp: formatSecond(p.second), title: "We could not publish this story.",
    lines: [p.reason || "It does not meet our content guidelines.", "Your second is still reserved. You can submit a different story, or ask for a refund from your account."],
    action: { label: "Open your account", url: dash },
  }),
  gift_redeemed: (p) => render({
    subject: `${formatSecond(p.second)} UTC now belongs to you`, stamp: formatSecond(p.second), title: "Your gift is in your account.",
    lines: ["You can edit the story, choose who sees it, and watch it return each day."], action: { label: "Open your second", url: dash },
  }),
  gift_opened: (p) => render({
    subject: `Your gift was accepted`, stamp: formatSecond(p.second), title: "They accepted your gift.",
    lines: ["The second you saved is now in their account."], action: { label: "Visit", url: site.url },
  }),
  renewal_reminder: (p) => render({
    subject: p.days === 1 ? `${formatSecond(p.second)} UTC ends tomorrow` : `${formatSecond(p.second)} UTC ends in ${p.days} days`,
    stamp: formatSecond(p.second), title: "Would you like to keep this second?",
    lines: [`Your reservation ends on ${formatDate(p.endAt!)}. It never renews by itself, and nobody else can take it before then.`],
    action: { label: "Renew", url: dash }, note: "You can turn these reminders off in your account settings.",
  }),
  expired: (p) => render({
    subject: `${formatSecond(p.second)} UTC has been released`, stamp: formatSecond(p.second), title: "Your reservation has ended.",
    lines: ["Your story is no longer public and the second is open again. If nobody has claimed it, you can take it back."],
    action: { label: "Reserve it again", url: `${site.url}/claim?t=${toSlug(p.second)}` },
  }),
  refund: (p) => render({
    subject: `Refund for ${formatSecond(p.second)} UTC`, stamp: formatSecond(p.second), title: "Your refund is on its way.",
    lines: [`${formatMoney(p.amount!, p.currency)} is going back to your original payment method. Banks usually take a few working days.`, ...(p.reason ? [p.reason] : [])],
    action: { label: "View payments", url: `${site.url}/dashboard/billing` },
  }),
};
