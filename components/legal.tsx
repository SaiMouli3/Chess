import { site } from "@/config/site";
/** These texts are drafts. The banner stays until the owner has them reviewed. See docs/LAUNCH.md. */
export function Legal({ title, children }: { title: string; children: React.ReactNode }) { return <article className="page wrap narrow"><h1 className="h1 mb-6">{title}</h1><p className="notice mb-10">Draft, December 2026. This text has not been reviewed by a lawyer and must be approved by the owner of {site.name} before launch.</p><div className="prose">{children}</div></article>; }
export const Operator = () => <>{site.legalEntity || "[the operating business, to be named by the owner before launch]"}</>;
