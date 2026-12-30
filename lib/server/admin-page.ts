import "./server-only";
import { notFound } from "next/navigation";
import { pageUser } from "./auth";
/** Every admin page checks for itself. A layout alone is not an authorization boundary. */
export async function adminPage(next: string) { const u = await pageUser(next); if (u.role !== "admin") notFound(); return u; }
