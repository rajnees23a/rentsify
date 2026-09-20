/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        // Generic marketing/lifestyle placeholder photography for the
        // homepage (hero, renter/owner promo, final CTA) -- not tied to any
        // specific real listing, same as any marketplace's homepage imagery.
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

module.exports = nextConfig;
