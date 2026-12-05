import type { Metadata, Viewport } from "next";
import { Anton, Geist_Mono, M_PLUS_1p } from "next/font/google";
import "./globals.css";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-anton",
  display: "swap",
});

const mplus = M_PLUS_1p({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-mplus",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SensoAR — Anotá tus imágenes",
  description:
    "Subí una imagen, marcá puntos de interés y sumá notas de texto o audio. Todo queda en tu dispositivo.",
  applicationName: "SensoAR",
};

export const viewport: Viewport = {
  themeColor: "#f4f3ee",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body
        className={`${mplus.variable} ${anton.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
