import Link from "next/link";
import { StaticDigits } from "@/components/clock/digits";
export const metadata = { title: "Not found" };
export default function NotFound() { return <div className="page wrap grid gap-5 justify-items-start"><p className="sec-time text-muted" aria-hidden="true"><StaticDigits second={4 * 3600 + 4 * 60 + 4} /></p><h1 className="h1">There is nothing at this address.</h1><p className="lead">The page may have moved, or it was never here.</p><div className="flex flex-wrap items-center gap-7 mt-3"><Link className="btn btn-gold" href="/">Return to the clock</Link><Link className="link" href="/explore">Explore moments</Link></div></div>; }
