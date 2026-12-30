import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "@/components/legal";
export const metadata: Metadata = { title: "Guidelines", description: "What belongs on the clock, and what does not.", alternates: { canonical: "/guidelines" } };
export default function Page() { return <Legal title="What belongs here">
  <p>Love letters, births, first days, last days, jokes between friends, books finished, companies opened. If it matters to you and is fair to others, it belongs here. A person reads every story before it appears.</p>
  <h2>We do not publish</h2><ul><li>Anything illegal, or that encourages violence or self-harm.</li><li>Hatred or harassment aimed at a person or a group.</li><li>Sexually explicit words or images, and any sexual content involving minors.</li><li>Someone pretending to be another person or business.</li><li>Phone numbers, home addresses, identity numbers or other private details.</li><li>Photographs of people who have not agreed to be shown.</li><li>Scams, false claims and promises of money.</li><li>Links to harmful or misleading pages.</li><li>Pictures, words or logos you do not have the right to use.</li><li>Repeated or meaningless filler.</li></ul>
  <h2>Businesses</h2><p>Launches and anniversaries are welcome. Say what is true, and link to your own site.</p>
  <h2>If we say no</h2><p>We tell you the reason. Your second stays yours, and you can change the story or, if nothing has been published, <Link href="/refunds">take a refund</Link>.</p>
  <h2>If you see something wrong</h2><p>Every public story has a way to report it. You do not need an account, and we do not tell the author who reported it.</p></Legal>; }
