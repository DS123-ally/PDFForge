import { ImageResponse } from "next/og";

import { getTool } from "@/config/tools";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default async function ToolOpenGraphImage({
  params,
}: {
  params: Promise<{ tool: string }>;
}) {
  const { tool: slug } = await params;
  const tool = getTool(slug);
  const title = tool ? tool.title : "PDFForge Tool";
  const subtitle = tool
    ? tool.shortDescription
    : "Private browser-based PDF processing with zero file uploads.";
  const category = tool ? `${tool.category} Tool` : "PDFForge";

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
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              fontSize: 28,
              fontWeight: 700,
              color: "#09090b",
            }}
          >
            <span>PDFForge</span>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              backgroundColor: "#f4f4f5",
              color: "#3f3f46",
              padding: "10px 20px",
              borderRadius: "9999px",
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            {category}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: 64,
              fontWeight: 800,
              color: "#09090b",
              lineHeight: 1.1,
              letterSpacing: "-0.02em",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: 30,
              color: "#52525b",
              lineHeight: 1.4,
              maxWidth: "960px",
            }}
          >
            {subtitle}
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
          <span>No Account</span>
          <span>•</span>
          <span>Runs Locally in Your Browser</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
