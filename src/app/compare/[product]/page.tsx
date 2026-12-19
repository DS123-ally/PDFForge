import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { UploadComparisonPage } from "@/components/compare/upload-comparison";
import { comparisons, getComparison } from "@/config/comparisons";
import { noIndex } from "@/config/site";
import { createPageMetadata } from "@/lib/seo/metadata";

type ComparePageProps = {
  params: Promise<{ product: string }>;
};

export function generateStaticParams() {
  return comparisons.map((page) => ({ product: page.slug }));
}

export async function generateMetadata({
  params,
}: ComparePageProps): Promise<Metadata> {
  const { product } = await params;
  const page = getComparison(product);

  if (!page) {
    return { robots: noIndex };
  }

  return createPageMetadata({
    title: page.title,
    description: page.description,
    path: `/compare/${page.slug}`,
  });
}

export default async function ComparePage({ params }: ComparePageProps) {
  const { product } = await params;
  const page = getComparison(product);

  if (!page) {
    notFound();
  }

  return <UploadComparisonPage page={page} />;
}
