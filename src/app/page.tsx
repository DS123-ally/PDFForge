import type { Metadata } from "next";

import { HomeFeatures } from "@/components/home/home-features";
import { HomeHero } from "@/components/home/home-hero";
import { HomePricing } from "@/components/home/home-pricing";
import { HomeRecipes } from "@/components/home/home-recipes";
import { HomeSolutions } from "@/components/home/home-solutions";
import { PageShell } from "@/components/layout/page-shell";

export const metadata: Metadata = {
  title: {
    absolute: "PDFForge — Private In-Browser PDF Studio",
  },
  description:
    "Merge, split, organize, compress, and protect PDFs without uploading. Start with 10 everyday PDF tools and explore more advanced tools in your browser.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <PageShell footer="home">
      <main className="bg-background" id="main-content">
        <HomeHero />
        <HomeFeatures />
        <HomeSolutions />
        <HomeRecipes />
        <HomePricing />
      </main>
    </PageShell>
  );
}
