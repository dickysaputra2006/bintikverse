import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { LoadingScreen } from "@/components/LoadingScreen";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BintikVerse | Studio Kustomisasi Benang Bintik Motif Batang Garing",
  description:
    "Platform desain 2D interaktif berfokus pada pakem utama motif Batang Garing dan motif pendukung/fleksibel khas Kalimantan Tengah dengan validasi pakem budaya serta Cetak Biru Produksi untuk perajin.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#FAFAFA] text-[#18181B] antialiased selection:bg-[#18181B] selection:text-[#FAFAFA]">
        <LoadingScreen />
        {children}
      </body>
    </html>
  );
}
