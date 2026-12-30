export const dynamic = "force-dynamic";
export const GET = () => new Response(`{"now":${Date.now()}}`, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
