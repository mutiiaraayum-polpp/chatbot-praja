import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pastikan dokumen sumber internal/mentah tidak ikut terbawa ke bundle serverless publik.
  // Runtime hanya memakai index hasil generate di src/generated/kb-index.json (server-only).
  outputFileTracingExcludes: {
    "/*": ["./knowledge-base/**/*", "./scripts/**/*"],
  },
  serverExternalPackages: ["pdf-parse", "mammoth", "exceljs", "tesseract.js"],
};

export default nextConfig;
