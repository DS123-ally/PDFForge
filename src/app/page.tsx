import type { Metadata } from "next";
import { headers } from "next/headers";

import { HomeFeatures } from "@/components/home/home-features";
import { HomeHero } from "@/components/home/home-hero";
import { HomeGuides } from "@/components/home/home-guides";
import { HomePricing } from "@/components/home/home-pricing";
import { HomeRecipes } from "@/components/home/home-recipes";
import { HomeSolutions } from "@/components/home/home-solutions";
import { HomeVideo } from "@/components/home/home-video";
import { PageShell } from "@/components/layout/page-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { buildHomeJsonLd } from "@/lib/seo/json-ld";
import { createPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = createPageMetadata({
  title:
    "Free Private PDF Tools: Merge, Split, Compress (No Upload) | PDFForge",
  description:
    "Free PDF tools to merge, split, organize, compress, and protect PDFs in your browser. No upload, no account—your files stay private on your device.",
  path: "/",
  absoluteTitle: true,
});

export default async function Home() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <PageShell footer="home">
      <JsonLd data={buildHomeJsonLd()} nonce={nonce} />
      <main className="bg-background" id="main-content">
        <HomeHero />
        <HomeFeatures />
        <HomeSolutions />
        <HomeRecipes />
        <HomeVideo />
        <HomeGuides />
        <HomePricing />
      </main>
    </PageShell>
  );
}
