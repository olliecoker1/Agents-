import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { getSiteUrl, SITE_NAME, SITE_TAGLINE } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: `${SITE_NAME}: ${SITE_TAGLINE}`, template: `%s | ${SITE_NAME}` },
  description:
    "Instant, itemised UK cost calculators for home improvement and trade projects. Adjust size, material tier and region to see realistic prices including VAT.",
  openGraph: { siteName: SITE_NAME, locale: "en_GB", type: "website" },
  alternates: { canonical: "/" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const year = new Date().getFullYear();
  return (
    <html lang="en-GB" className={inter.variable}>
      <body className="flex min-h-screen flex-col font-sans">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
              <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600 text-sm text-white">£</span>
              <span>UK Cost Estimator</span>
            </Link>
            <nav aria-label="Main">
              <Link href="/#directory-heading" className="text-sm font-medium text-slate-600 hover:text-emerald-700">
                All calculators
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl space-y-2 px-4 py-6 text-xs leading-relaxed text-slate-500">
            <p>
              Estimates are indicative ranges for typical UK domestic projects and are not quotes. Always get at least
              three written quotes from qualified, insured tradespeople before work starts.
            </p>
            <p>© {year} {SITE_NAME}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
