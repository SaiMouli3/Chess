import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "@/components/legal";
export const metadata: Metadata = { title: "Refunds", alternates: { canonical: "/refunds" } };
export default function Page() { return <Legal title="Refunds">
  <h2>Before your story is published</h2><p>You can cancel in your account at any time until your story is first published, and receive a full refund. The second opens again.</p>
  <h2>If we do not approve your story</h2><p>Your second stays reserved and you can send a new version as often as you need. If nothing has been published, you can take the full refund instead.</p>
  <h2>After publication</h2><p>We do not normally refund a reservation once its story has appeared. This does not limit any right the law gives you as a consumer. [The owner must confirm the withdrawal rights that apply in the countries where the site sells.]</p>
  <h2>Payments that arrive late</h2><p>If your payment is confirmed after your hold ended and someone else has the second, or if you were charged twice, we refund you in full without being asked. We never give you a different second instead.</p>
  <h2>How long it takes</h2><p>We ask the payment provider to return the money straight away. How soon it appears depends on your bank. For anything else, <Link href="/contact">write to us</Link>.</p></Legal>; }
