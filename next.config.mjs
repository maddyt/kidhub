/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];
// Every page refuses to be framed except the public admissions form (/apply/<school>), which schools embed in
// their own website. The CSP in middleware.ts says the same with frame-ancestors.
const noFraming = [{ key: 'X-Frame-Options', value: 'DENY' }];

const nextConfig = {
  poweredByHeader: false,
  // /product renders docs/*.md at request time; make sure the files ship with that function.
  outputFileTracingIncludes: { '/product/[doc]': ['./docs/*.md'] },
  experimental: { serverActions: { bodySizeLimit: '8mb' } },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/((?!apply/).*)', headers: noFraming },
    ];
  },
};
export default nextConfig;
