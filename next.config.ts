import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf.js reads official bill PDFs on the server. Load it from node_modules as is, rather than bundling it.
  serverExternalPackages: ["pdfjs-dist"],
  // The Android app: download it as a file with a friendly name, and always fetch the newest copy.
  async headers() {
    return [
      {
        source: "/downloads/lifeos.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: 'attachment; filename="LiFE-OS.apk"' },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
    ];
  },
};
export default nextConfig;
