import type { Metadata, Viewport } from "next";

// Makes this page installable as the "Dhyom Manager" app on a phone or laptop.
export const metadata: Metadata = {
  title: "Dhyom Manager",
  robots: { index: false },
  manifest: "/manager.webmanifest",
  appleWebApp: { capable: true, title: "Dhyom", statusBarStyle: "black" },
  icons: { apple: "/app-icons/apple-180.png" },
};

export const viewport: Viewport = {
  themeColor: "#1a0a14",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function ManagerAppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
