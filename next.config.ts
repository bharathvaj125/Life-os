import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf.js reads official bill PDFs on the server. Load it from node_modules as is, rather than bundling it.
  serverExternalPackages: ["pdfjs-dist"],
};
export default nextConfig;
