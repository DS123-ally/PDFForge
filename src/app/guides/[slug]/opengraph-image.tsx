import { ImageResponse } from "next/og";

import { getGuide } from "@/config/guides";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default async function GuideOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuide(slug);
  const title = guide ? guide.title : "PDFForge Guides";
  const description = guide
    ? guide.metaDescription
    : "Practical guides for private, local browser-based PDF processing.";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#ffffff",
          padding: "64px",
          fontFamily: "sans-serif",
          borderTop: "12px solid #ef2f2f",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ fontSize: 28, fontWeight: 700, color: "#09090b" }}>
            PDFForge
          </span>
          <span
            style={{
              backgroundColor: "#f4f4f5",
              color: "#3f3f46",
              padding: "10px 20px",
              borderRadius: "9999px",
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            PDF Guide
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: 54,
              fontWeight: 800,
              color: "#09090b",
              lineHeight: 1.15,
              letterSpacing: "-0.02em",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: 28,
              color: "#52525b",
              lineHeight: 1.4,
              maxWidth: "980px",
            }}
          >
            {description}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "24px",
            fontSize: 22,
            color: "#166534",
            fontWeight: 600,
          }}
        >
          <span>No Uploads</span>
          <span>•</span>
          <span>Runs Locally in Your Browser</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
