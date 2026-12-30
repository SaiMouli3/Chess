import nextEnv from "@next/env";
// Scripts read the same .env files as the app. Unset NODE_ENV means a developer machine.
nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
