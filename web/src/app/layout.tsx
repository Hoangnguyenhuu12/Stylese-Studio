import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "./globals.css";
import "./aurora.css";
import { PreferencesProvider } from "./components/preferences";
import SiteHeader from "./components/site-header";
import PageTransition from "./components/page-transition";
import DotSpotlight from "./components/dot-spotlight";

const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Stylese Studio — Personal AI Stylist",
  description:
    "Personal AI stylist for outfit matching, wardrobe curation, and size guidance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${beVietnam.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><PreferencesProvider><DotSpotlight /><SiteHeader /><PageTransition>{children}</PageTransition></PreferencesProvider></body>
    </html>
  );
}
