import path from "path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@openterminal/shared"],
  serverExternalPackages: ["express", "fast-xml-parser"],
  webpack: (config) => {
    config.resolve.alias["@openterminal/shared"] = path.resolve(__dirname, "../shared/dist/index.js");
    config.resolve.alias["@openterminal/server-serverless"] = path.resolve(__dirname, "../server/dist/serverless.js");
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
