import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { IndustryLanding } from "@/components/industry/industry-page";
import { getIndustry, industries } from "@/config/industries";
import { noIndex } from "@/config/site";
import { getRecipePreset } from "@/lib/recipes/recipe";
import { createPageMetadata } from "@/lib/seo/metadata";

type IndustryRouteProps = {
  params: Promise<{ audience: string }>;
};

export function generateStaticParams() {
  return industries.map((page) => ({ audience: page.slug }));
}

export async function generateMetadata({
  params,
}: IndustryRouteProps): Promise<Metadata> {
  const { audience } = await params;
  const page = getIndustry(audience);

  if (!page) {
    return { robots: noIndex };
  }

  return createPageMetadata({
    title: page.title,
    description: page.description,
    path: `/for/${page.slug}`,
  });
}

export default async function IndustryRoute({ params }: IndustryRouteProps) {
  const { audience } = await params;
  const page = getIndustry(audience);

  if (
    !page ||
    !getRecipePreset(page.presetId) ||
    !getRecipePreset(page.matchingPresetId)
  ) {
    notFound();
  }

  return <IndustryLanding page={page} />;
}
