import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import type { ReactNode } from "react";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/500.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/montserrat/800.css";
import "@fontsource/montserrat/900.css";

import { ExtensionGuard } from "@/components/privacy/extension-guard";
import { PrivateMetrics } from "@/components/monitoring/private-metrics";
import { PrivacyCleanupProvider } from "@/components/privacy/privacy-cleanup-provider";
import { PwaInstallProvider } from "@/components/pwa/pwa-install-provider";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { env } from "@/config/env";

import "./globals.css";
import { christmasWeekBootstrap } from "@/lib/christmas-week";

export const metadata: Metadata = {
  metadataBase: env.siteUrl,
  verification: {
    google: [
      "LEKtWzQXTVmzO0Hqy49V6oNQ6jPXn0rHPQWAbHXhHPc",
      ...(process.env.GOOGLE_SITE_VERIFICATION?.trim()
        ? [process.env.GOOGLE_SITE_VERIFICATION.trim()]
        : []),
    ],
  },
  title: {
    default: "PDFForge — Private PDF tools that stay on this device",
    template: "%s | PDFForge",
  },
  description:
    "Free, privacy-first PDF tools that process your files locally in the browser. No uploads, accounts, or document logging.",
  openGraph: {
    title: "PDFForge — Private PDF tools that stay on this device",
    description:
      "Free, privacy-first PDF tools that process your files locally in the browser. No uploads, accounts, or document logging.",
    url: "/",
    siteName: "PDFForge",
    type: "website",
  },
  applicationName: "PDFForge",
  referrer: "no-referrer",
  manifest: "/manifest.webmanifest",
  icons: {
    apple: "/icons/apple-touch-icon.png",
    icon: [
      { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PDFForge",
  },
};

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ef2f2f",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      className="h-full font-sans antialiased"
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: christmasWeekBootstrap }}
        />
      </head>
      <body className="min-h-full font-sans" suppressHydrationWarning>
        <Script
          nonce={nonce}
          src="/pwa-install-capture.js"
          strategy="beforeInteractive"
        />
        <PwaInstallProvider>
          {children}
          <ExtensionGuard />
          <PrivacyCleanupProvider />
          <PwaProvider />
          {process.env.VERCEL ? <PrivateMetrics /> : null}
        </PwaInstallProvider>
      </body>
    </html>
  );
}
