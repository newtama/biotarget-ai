import { Geist, Geist_Mono, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import type { Metadata } from "next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "BioTarget AI — evidence-traceable target and docking workbench",
    template: "%s · BioTarget AI",
  },
  description:
    "Turn a disease gene list into an evidence-traceable target shortlist and structure-based docking hypotheses. Every result carries its source, parameters, and version.",
  applicationName: "BioTarget AI",
  authors: [{ name: "BioTarget AI" }],
  keywords: [
    "bioinformatics",
    "target prioritization",
    "molecular docking",
    "AutoDock Vina",
    "STRING",
    "Reactome",
    "RCSB PDB",
    "PubChem",
    "reproducible research",
  ],
  openGraph: {
    type: "website",
    locale: "en_GB",
    siteName: "BioTarget AI",
    title: "BioTarget AI — from disease biology to structure-based hypotheses",
    description:
      "A research workbench that keeps provenance attached to every computation: gene evidence, networks, pathways, structures, compounds, docking, and reports.",
  },
  twitter: {
    card: "summary_large_image",
    title: "BioTarget AI",
    description:
      "Evidence-traceable target prioritization and docking for biomedical research.",
  },
  robots: { index: true, follow: true },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "BioTarget AI",
  applicationCategory: "ScienceApplication",
  operatingSystem: "Web",
  description:
    "Research workbench for evidence-traceable target prioritization and structure-based docking hypotheses.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${sourceSerif.variable} antialiased min-h-screen`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
