import { headers } from "next/headers";
import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl } from "@/config/site";

export type BreadcrumbPage = {
  name: string;
  path: string;
  parent?: { name: string; path: string };
};

export async function BreadcrumbData({ page }: { page: BreadcrumbPage }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const items = [
    { name: "Home", path: "/" },
    ...(page.parent ? [page.parent] : []),
    page,
  ];
  return (
    <JsonLd
      nonce={nonce}
      data={{
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          item: absoluteUrl(item.path),
        })),
      }}
    />
  );
}
