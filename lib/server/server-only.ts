// Guard: throws if this module graph is ever pulled into a browser bundle.
if (typeof window !== "undefined") throw new Error("Server-only module loaded in the browser");
export {};
