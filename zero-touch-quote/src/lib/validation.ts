import { z } from "zod";
import { normalizeUkPhone, normalizeUkPostcode } from "@/lib/uk";

const collapseWhitespace = (s: string) => s.replace(/\s+/g, " ").trim();

export const leadIntakeSchema = z.object({
  fullName: z
    .string()
    .transform(collapseWhitespace)
    .pipe(z.string().min(2, "Please enter your name").max(100, "Name is too long")),
  phone: z
    .string()
    .max(32, "Phone number is too long")
    .transform((value, ctx) => {
      const normalised = normalizeUkPhone(value);
      if (!normalised) {
        ctx.addIssue({ code: "custom", message: "Please enter a valid UK phone number" });
        return z.NEVER;
      }
      return normalised;
    }),
  postcode: z
    .string()
    .max(10, "Postcode is too long")
    .transform((value, ctx) => {
      const normalised = normalizeUkPostcode(value);
      if (!normalised) {
        ctx.addIssue({ code: "custom", message: "Please enter a valid UK postcode" });
        return z.NEVER;
      }
      return normalised;
    }),
  jobDescription: z
    .string()
    .transform((s) => s.trim())
    .pipe(
      z
        .string()
        .min(5, "Please tell us a little about the job")
        .max(2000, "Please keep the description under 2000 characters"),
    ),
  // Honeypot: hidden in the widget. Humans leave it empty; bots fill it in.
  website: z.string().max(200).optional(),
});

export type LeadIntake = z.infer<typeof leadIntakeSchema>;

export const uuidSchema = z.uuid();

/** Flattens zod issues into { field: message } for the widget to display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
