import type { Metadata } from "next";
import Link from "next/link";
import { Legal, Operator } from "@/components/legal";
export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };
export default function Page() { return <Legal title="Privacy">
  <p>The controller of your data is <Operator />.</p>
  <h2>What we keep</h2><ul><li>Your email address, and the display name, timezone and choices you save.</li><li>Your stories and photographs. We re-encode every photograph, which removes its location and camera data.</li><li>A record of what you paid. Card details go only to the payment provider.</li><li>For gifts, the names and the private note you write. Only the recipient can open them, and our moderators are not shown the note.</li></ul>
  <h2>How we count visits</h2><p>We count page and story views ourselves, with no advertising trackers. The count uses a random number kept in your browser for the length of one visit, plus the site you came from. We do not store your internet address with it.</p>
  <h2>What stays in your browser</h2><p>One cookie keeps you signed in and one lets you upload a photograph before you sign in. We also remember your draft, your sound and time settings, and that you have seen the opening.</p>
  <h2>Who helps us</h2><p>A payment provider, an email delivery service, a database and file storage provider, and a hosting provider process data for us. [The owner must name each one, and the countries involved, before launch.]</p>
  <h2>Making a story public</h2><p>A public story can be seen by anyone and found by search engines. You can make it private, or open only by link, whenever you like. Copies that other people have already saved or shared are out of our reach.</p>
  <h2>Your choices</h2><p>In <Link href="/dashboard/settings">settings</Link> you can download your data and delete your account. Deletion erases your stories and photographs. Payment records are kept without your email address for as long as accounting law requires. [The owner must state the period.]</p>
  <h2>Children</h2><p>The site is meant for adults. If you share a photograph of a child, you must be their parent or guardian, or have permission from one.</p></Legal>; }
