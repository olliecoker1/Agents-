/*
 * Monetization is configured entirely through env vars, so it can be switched on
 * once payout accounts are verified without touching any component code.
 *
 *   NEXT_PUBLIC_MONETIZATION_MODE = "disabled" | "affiliate" | "stripe"   (default: disabled)
 *   affiliate: NEXT_PUBLIC_AFFILIATE_URL (+ optional NEXT_PUBLIC_AFFILIATE_LABEL)
 *   stripe:    NEXT_PUBLIC_STRIPE_PAYMENT_LINK (+ optional NEXT_PUBLIC_STRIPE_PRODUCT_LABEL)
 *
 * NEXT_PUBLIC_* values are inlined at build time: redeploy after changing them.
 */

export type MonetizationMode = "disabled" | "affiliate" | "stripe";

export type MonetizationConfig =
  | { mode: "disabled" }
  | { mode: "affiliate"; url: string; label: string }
  | { mode: "stripe"; url: string; label: string };

function safeHttpsUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function getMonetizationConfig(): MonetizationConfig {
  const mode = process.env.NEXT_PUBLIC_MONETIZATION_MODE;

  if (mode === "affiliate") {
    const url = safeHttpsUrl(process.env.NEXT_PUBLIC_AFFILIATE_URL);
    if (url) {
      return {
        mode,
        url,
        label: process.env.NEXT_PUBLIC_AFFILIATE_LABEL || "Compare quotes from vetted local tradespeople",
      };
    }
  }

  if (mode === "stripe") {
    const url = safeHttpsUrl(process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK);
    if (url) {
      return {
        mode,
        url,
        label: process.env.NEXT_PUBLIC_STRIPE_PRODUCT_LABEL || "Get a detailed, printable project cost pack",
      };
    }
  }

  // Unknown mode, or a mode without a valid https URL, renders nothing.
  return { mode: "disabled" };
}
