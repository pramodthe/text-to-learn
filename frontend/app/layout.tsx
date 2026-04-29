import "./globals.css";
import type { Metadata, Viewport } from "next";
import { DM_Sans, Literata } from "next/font/google";

const fontUi = DM_Sans({
  subsets: ["latin"],
  variable: "--font-ui",
  display: "swap",
});

const fontBrand = Literata({
  subsets: ["latin"],
  variable: "--font-brand",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Text-to-Learn",
  description:
    "Turn questions into understanding. Chat with an AI learning assistant and get explanations, quizzes, charts, and interactive tools in one place.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${fontUi.variable} ${fontBrand.variable}`}>{children}</body>
    </html>
  );
}
