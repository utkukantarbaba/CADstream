import type { Metadata, Viewport } from "next";
import { Exo_2, Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { CookieNotice } from "@/components/CookieNotice";
import { ActiveTime, PageTracker } from "@/components/PageTracker";
import { SITE_URL, TEAM_NAME, TEAM_NUMBER } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Exo_2({ variable: "--font-display", subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"] });

const TITLE = `CadOn · ${TEAM_NAME}`;
const DESCRIPTION = `Private workspace of FRC team ${TEAM_NUMBER} ${TEAM_NAME}. Members only.`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · CadOn" },
  description: DESCRIPTION,
  applicationName: "CadOn",
  robots: { index: false, follow: false },
  openGraph: {
    type: "website",
    siteName: "CadOn",
    url: SITE_URL,
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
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
