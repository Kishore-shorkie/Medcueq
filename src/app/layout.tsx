import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Medcueq — Hospital Token & Live Queue",
  description:
    "Check live OPD wait times, choose your doctor, generate your hospital token, and track your turn in real time.",
  openGraph: {
    title: "Medcueq — Hospital Token & Live Queue",
    description:
      "Skip waiting-room guesswork. Book your OPD token and track live queue status from your phone.",
    type: "website",
    siteName: "Medcueq",
  },
  twitter: {
    card: "summary_large_image",
    title: "Medcueq — Hospital Token & Live Queue",
    description:
      "Check live OPD wait times, pick your doctor, and track your token turn in real time.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3478c8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh antialiased overflow-x-hidden selection:bg-[#eaf4f8] selection:text-[#17365d]">
        {children}
      </body>
    </html>
  );
}
