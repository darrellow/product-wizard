import type { NextConfig } from "next";

const { BASE_DOMAIN, DEV_SERVER_IP } = process.env;

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    ...(BASE_DOMAIN ? [BASE_DOMAIN, `*.${BASE_DOMAIN}`] : []),
    ...(DEV_SERVER_IP ? [DEV_SERVER_IP] : []),
  ],
};

export default nextConfig;
