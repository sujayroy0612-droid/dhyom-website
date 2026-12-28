import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Exo_2 } from "next/font/google";
import "./manager.css";

const heading = Chakra_Petch({ subsets: ["latin"], weight: ["500", "600"], variable: "--manager-heading" });
const text = Exo_2({ subsets: ["latin"], variable: "--manager-text" });

// Makes this page installable as the "Dhyom Manager" app on a phone or laptop.
export const metadata: Metadata = {
  title: "Dhyom Manager",
  robots: { index: false },
  manifest: "/manager.webmanifest",
  appleWebApp: { capable: true, title: "Dhyom", statusBarStyle: "black" },
  icons: { apple: "/app-icons/apple-180.png?v=2" },
};

export const viewport: Viewport = {
  themeColor: "#07070d",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function ManagerAppLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${heading.variable} ${text.variable}`}>{children}</div>;
}
