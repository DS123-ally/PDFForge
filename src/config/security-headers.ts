export type SecurityHeader = {
  key: string;
  value: string;
};

export type CspOptions = {
  isDevelopment?: boolean;
  nonce: string;
};

export function buildContentSecurityPolicy({
  isDevelopment = process.env.NODE_ENV !== "production",
  nonce,
}: CspOptions) {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    "'wasm-unsafe-eval'",
    isDevelopment ? "'unsafe-eval'" : null,
  ].filter(Boolean);

  const connectSrc = [
    "'self'",
    isDevelopment ? "ws:" : null,
    isDevelopment ? "wss:" : null,
  ].filter(Boolean);

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "media-src 'self' blob:",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data: blob:",
    `connect-src ${connectSrc.join(" ")}`,
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "manifest-src 'self'",
  ].join("; ");
}

export function getSecurityHeaders(): SecurityHeader[] {
  return [
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
    {
      key: "Referrer-Policy",
      value: "no-referrer",
    },
    {
      key: "X-Content-Type-Options",
      value: "nosniff",
    },
    {
      key: "X-Frame-Options",
      value: "DENY",
    },
    {
      key: "X-DNS-Prefetch-Control",
      value: "off",
    },
    {
      key: "Permissions-Policy",
      value:
        "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    {
      key: "Cross-Origin-Resource-Policy",
      value: "same-origin",
    },
    {
      key: "X-Permitted-Cross-Domain-Policies",
      value: "none",
    },
  ];
}

export function getScriptSrcDirective(csp: string) {
  const match = csp.match(/script-src ([^;]+)/i);
  return match?.[1] ?? "";
}
