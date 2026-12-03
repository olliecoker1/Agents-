import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { DeliveryStatus } from "@/lib/database.types";
import { twilioConfig } from "@/lib/env";

/** Twilio error 21610: the recipient replied STOP; never retry. */
export const TWILIO_ERROR_UNSUBSCRIBED = 21610;

export type SendSmsInput = {
  to: string;
  body: string;
  /** The tenant's own number; falls back to TWILIO_DEFAULT_FROM / Messaging Service. */
  from?: string | null;
};

export type SendSmsResult =
  | { ok: true; sid: string; status: DeliveryStatus; mocked: boolean }
  | { ok: false; error: string; errorCode?: number; retryable: boolean };

type TwilioMessageResponse = { sid: string; status: string };
type TwilioErrorResponse = { code?: number; message?: string; status?: number };

function mapStatus(twilioStatus: string): DeliveryStatus {
  switch (twilioStatus) {
    case "delivered":
      return "delivered";
    case "sent":
      return "sent";
    case "failed":
    case "undelivered":
      return "failed";
    default:
      return "queued"; // accepted, queued, scheduled, sending
  }
}

/**
 * Sends an SMS through the Twilio REST API.
 * Without TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN it runs in mock mode: the
 * message is logged and reported as sent with status "mocked", so the rest of
 * the pipeline (logging, follow-ups, dashboard) can be exercised end to end.
 */
export async function sendSms({ to, body, from }: SendSmsInput): Promise<SendSmsResult> {
  const config = twilioConfig();

  if (!config) {
    const sid = `mock_${randomUUID()}`;
    console.info(`[twilio:mock] to=${to} from=${from ?? "default"} sid=${sid}\n${body}`);
    return { ok: true, sid, status: "mocked", mocked: true };
  }

  const params = new URLSearchParams({ To: to, Body: body });
  if (config.messagingServiceSid && !from) {
    params.set("MessagingServiceSid", config.messagingServiceSid);
  } else if (from ?? config.defaultFrom) {
    params.set("From", (from ?? config.defaultFrom) as string);
  } else {
    return {
      ok: false,
      retryable: false,
      error:
        "No sender configured: set businesses.twilio_from_number, TWILIO_DEFAULT_FROM or TWILIO_MESSAGING_SERVICE_SID",
    };
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/Messages.json`;
  const auth = Buffer.from(`${config.accountSid}:${config.authToken}`).toString("base64");

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch (error) {
    return {
      ok: false,
      retryable: true,
      error: `Twilio request failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as TwilioErrorResponse;
    return {
      ok: false,
      errorCode: payload.code,
      retryable: response.status === 429 || response.status >= 500,
      error: `Twilio ${response.status}${payload.code ? ` (${payload.code})` : ""}: ${payload.message ?? response.statusText}`,
    };
  }

  const payload = (await response.json()) as TwilioMessageResponse;
  return { ok: true, sid: payload.sid, status: mapStatus(payload.status), mocked: false };
}

/**
 * Verifies the X-Twilio-Signature header for a form-encoded webhook.
 * https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
export function isValidTwilioSignature(
  url: string,
  params: Record<string, string>,
  signature: string | null,
  authToken: string,
): boolean {
  if (!signature) return false;
  const data =
    url +
    Object.keys(params)
      .sort()
      .map((key) => key + params[key])
      .join("");
  const expected = createHmac("sha1", authToken).update(data, "utf8").digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
