import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "PRAJA — Asisten Cerdas ASN & Pelayanan Publik",
  description:
    "Sistem asisten cerdas berbasis pengetahuan resmi untuk mendukung administrasi ASN dan informasi pelayanan publik.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-praja-50 font-sans text-praja-900 antialiased">
        {children}
      </body>
    </html>
  );
}
