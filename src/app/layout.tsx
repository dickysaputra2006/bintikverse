import type { Metadata, Viewport } from "next";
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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
};

// Setelah deploy, HTML lama di cache HP bisa menunjuk berkas JS yang sudah tidak ada dan
// berhenti di layar loading. Muat ulang sekali dengan alamat baru agar cache terlewati.
const STALE_BUILD_GUARD = `addEventListener("error",function(e){var t=e.target;if(!t||t.tagName!=="SCRIPT"||!t.src||!navigator.onLine)return;try{if(sessionStorage.bvReloaded)return;sessionStorage.bvReloaded=1}catch(_){return}var u=new URL(location.href);u.searchParams.set("v",Date.now());location.replace(u)},true)`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#FAFAFA] text-[#18181B] antialiased selection:bg-[#18181B] selection:text-[#FAFAFA]">
        <script dangerouslySetInnerHTML={{ __html: STALE_BUILD_GUARD }} />
        <LoadingScreen />
        {children}
      </body>
    </html>
  );
}
