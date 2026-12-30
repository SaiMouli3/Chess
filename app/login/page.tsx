import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/account/login-form";
import { getUser } from "@/lib/server/auth";
import { simulationsAllowed } from "@/lib/server/env";
import { safeNext } from "@/lib/validation";
export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) { const next = safeNext((await searchParams).next); if (await getUser()) redirect(next); return <div className="page wrap"><div className="max-w-md mx-auto"><h1 className="h1 mb-4">Welcome back.</h1><p className="lead mb-9">Enter your email and we will send you a code. If you are new, this creates your account.</p><LoginForm next={next} demo={simulationsAllowed()} /></div></div>; }
