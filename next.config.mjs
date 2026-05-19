/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.fbcdn.net" },
      { protocol: "https", hostname: "tpc.googlesyndication.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "displayads-formats.googleusercontent.com" }
    ]
  }
};

export default nextConfig;
