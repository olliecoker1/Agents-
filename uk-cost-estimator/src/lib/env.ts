import "server-only";
import { z } from "zod";

const ServerEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
});

const WorkerEnvSchema = ServerEnvSchema.extend({
  ANTHROPIC_API_KEY: z.string().min(20),
  CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters"),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;
export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

function formatIssues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
}

/** Env needed to read published guides (pages, sitemap). Throws with a readable message if missing. */
export function getServerEnv(): ServerEnv {
  const parsed = ServerEnvSchema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Invalid server environment: ${formatIssues(parsed.error)}`);
  return parsed.data;
}

/** Env needed by the cron workers. */
export function getWorkerEnv(): WorkerEnv {
  const parsed = WorkerEnvSchema.safeParse(process.env);
  if (!parsed.success) throw new Error(`Invalid worker environment: ${formatIssues(parsed.error)}`);
  return parsed.data;
}
