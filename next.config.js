/** @type {import('next').NextConfig} */

const securityHeaders = [
  // ป้องกัน Clickjacking
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // ป้องกัน MIME sniffing
  { key: "X-Content-Type-Options", value: "nosniff" },
  // ป้องกัน XSS ใน legacy browsers
  { key: "X-XSS-Protection", value: "1; mode=block" },
  // Referrer policy
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // ปิด browser features ที่ไม่ได้ใช้
  {
    key: "Permissions-Policy",
    value: "camera=self, microphone=(), geolocation=(), payment=(), usb=()",
  },
  // HSTS — force HTTPS (เปิดเฉพาะ production)
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
  // Content Security Policy
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // Supabase API + Realtime
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://supatest.sriprasit.org wss://supatest.sriprasit.org",
      // Inline styles สำหรับ Tailwind + Next.js
      "style-src 'self' 'unsafe-inline'",
      // Next.js inline scripts ต้องการ unsafe-inline (หรือใช้ nonce)
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join("; "),
  },
];

module.exports = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};
