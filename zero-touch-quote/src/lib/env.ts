import "server-only";

/** Reads a required env var, failing loudly with a clear message. */
export function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function supabaseAdminEnv() {
  return {
    url: requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

export type TwilioConfig = {
  accountSid: string;
  authToken: string;
  defaultFrom?: string;
  messagingServiceSid?: string;
};

/** Returns null when Twilio isn't configured, which switches sending to mock mode. */
export function twilioConfig(): TwilioConfig | null {
  const accountSid = optionalEnv("TWILIO_ACCOUNT_SID");
  const authToken = optionalEnv("TWILIO_AUTH_TOKEN");
  if (!accountSid || !authToken) return null;
  if (!/^AC[0-9a-f]{32}$/i.test(accountSid)) {
    throw new Error("TWILIO_ACCOUNT_SID is set but does not look like a Twilio Account SID (AC…)");
  }
  return {
    accountSid,
    authToken,
    defaultFrom: optionalEnv("TWILIO_DEFAULT_FROM"),
    messagingServiceSid: optionalEnv("TWILIO_MESSAGING_SERVICE_SID"),
  };
}

export function anthropicConfigured(): boolean {
  return Boolean(optionalEnv("ANTHROPIC_API_KEY"));
}

export function appUrl(): string {
  return (optionalEnv("NEXT_PUBLIC_APP_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function cronSecret(): string | undefined {
  return optionalEnv("CRON_SECRET");
}

export function notifyOwnerBySms(): boolean {
  return (optionalEnv("NOTIFY_OWNER_BY_SMS") ?? "true").toLowerCase() === "true";
}
