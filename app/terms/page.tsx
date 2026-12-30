import type { Metadata } from "next";
import Link from "next/link";
import { commerce, site } from "@/config/site";
import { Legal, Operator } from "@/components/legal";
export const metadata: Metadata = { title: "Terms", alternates: { canonical: "/terms" } };
export default function Page() { return <Legal title="Terms">
  <h2>Who we are</h2><p>{site.name} is operated by <Operator />.</p>
  <h2>What a reservation is</h2><p>A reservation is permission to have one story displayed on this website, attached to one second of the UTC day, for {commerce.termYears} year from the first approval of that story. It is not ownership of time, not a financial product, and cannot be resold through us. No one can take over or outbid an active reservation.</p>
  <h2>How it is displayed</h2><p>The clock moves in real time. Your second lasts one second, and we then show your story for about seven more, unless other reserved seconds follow. We keep a list of recent moments and a page for each public story. We do not promise a number of views, visitors, leads or sales.</p>
  <h2>Payment and renewal</h2><p>You pay once for the year. Payment is handled by our payment provider and we never receive your card details. A reservation does not renew by itself. Renewal opens {commerce.renewalWindowDays} days before it ends, at the price shown then.</p>
  <h2>Your story</h2><p>You keep every right in your words and photographs. You give us permission to store, resize and display them, and to make share images and films from them, for as long as the reservation is active and the story is public. You confirm that you have the right to use them and the consent of identifiable people, or of their parents or guardians.</p><p>Every story and every edit is reviewed under the <Link href="/guidelines">guidelines</Link>. We may decline or remove a story and will tell you why.</p>
  <h2>When it ends</h2><p>When a reservation ends, the story is no longer public and the second opens for anyone. The <Link href="/refunds">refund policy</Link> explains cancellation.</p>
  <h2>If something goes wrong</h2><p>If the site is unavailable for a long time, or closes, before your year ends, contact us about the unused part. [The owner and their lawyer must define remedies, liability limits, governing law and consumer rights here.]</p></Legal>; }
