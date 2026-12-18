import type { Metadata, Viewport } from "next";
import { Exo_2, Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { CookieNotice } from "@/components/CookieNotice";
import { ActiveTime, PageTracker } from "@/components/PageTracker";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Exo_2({ variable: "--font-display", subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"] });

const DESCRIPTION =
  "The live 3D view of your team's Onshape design. Follow the robot as it changes and pin notes, questions and suggestions right on the parts.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://cadstream-omega.vercel.app"),
  title: { default: "CADstream · Live 3D view of your team's CAD", template: "%s · CADstream" },
  description: DESCRIPTION,
  applicationName: "CADstream",
  keywords: ["Onshape", "CAD", "3D viewer", "robotics", "FRC", "FTC", "design review", "team collaboration"],
  openGraph: {
    type: "website",
    siteName: "CADstream",
    title: "CADstream · Live 3D view of your team's CAD",
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: "CADstream · Live 3D view of your team's CAD", description: DESCRIPTION },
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
