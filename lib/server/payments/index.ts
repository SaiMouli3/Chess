import "../server-only";
import { env } from "../env";
import { dodoProvider } from "./dodo";
import { mockProvider } from "./mock";
export const payments = () => (env().PAYMENT_PROVIDER === "dodo" ? dodoProvider : mockProvider);
