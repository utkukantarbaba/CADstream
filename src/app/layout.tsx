import type { Metadata, Viewport } from "next";
import { Exo_2, Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { CookieNotice } from "@/components/CookieNotice";
import { ActiveTime, PageTracker } from "@/components/PageTracker";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Exo_2({ variable: "--font-display", subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"] });

const DESCRIPTION =
  "The live 3D view of your team's Onshape design. Follow the robot as it changes and pin notes, questions and suggestions right on the parts.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Every page points search engines at its getcadon.com address, so the vercel.app copy is not listed twice.
  alternates: { canonical: "./" },
  title: { default: "CadOn · Live 3D view of your team's CAD", template: "%s · CadOn" },
  description: DESCRIPTION,
  applicationName: "CadOn",
  keywords: ["Onshape", "CAD", "3D viewer", "robotics", "FRC", "FTC", "design review", "team collaboration"],
  openGraph: {
    type: "website",
    siteName: "CadOn",
    url: SITE_URL,
    title: "CadOn · Live 3D view of your team's CAD",
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: "CadOn · Live 3D view of your team's CAD", description: DESCRIPTION },
};

export const viewport: Viewport = { themeColor: "#18191b" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} ${display.variable} antialiased`}>
        {children}
        <CookieNotice />
        <Suspense fallback={null}><PageTracker /></Suspense>
        <ActiveTime />
      </body>
    </html>
  );
}
