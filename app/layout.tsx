import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import Script from "next/script";
import { GoogleAnalytics } from "@next/third-parties/google";
import { MetaPixelPageView } from "@/components/MetaPixel";
import CookieConsent from "@/components/CookieConsent";
import VisitCounter from "@/components/VisitCounter";
import NavProgress from "@/components/NavProgress";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ConditionalShell from "@/components/ConditionalShell";
import Providers from "@/components/Providers";
import WhatsAppButton from "@/components/WhatsAppButton";
import AnnouncementBar from "@/components/AnnouncementBar";
import AmazonBadge from "@/components/AmazonBadge";
import ShoppingAgent from "@/components/ShoppingAgent";
import { fetchSiteAssets, type SiteAssets } from "@/lib/supabase/site-assets";
import { fetchVisibleNavData } from "@/lib/supabase/visibility";
import type { NavCategory } from "@/lib/nav";

export const metadata: Metadata = {
  title: "Dhyom — Sacred Home & Pooja Décor",
  description:
    "Premium eco-conscious Indian home and pooja décor. Curated with reverence for tradition and the earth.",
  verification: {
    google: "90Szan0CE6iqh3pkeU0Q0iEcQga_M7TsBsEzjoHTHKg",
    other: { "p:domain_verify": "5e30a820d15f08a637e43eeba532c7ac" }, // Pinterest
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [assets, shopNav] = await Promise.all([
    fetchSiteAssets().catch((): SiteAssets => ({})),
    fetchVisibleNavData().catch((): NavCategory[] => []),
  ]);
  const logoUrl = assets.logo ?? null;

  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* Cinzel (display) + Cormorant Garamond (body) — no Inter */}
        <link
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&display=swap"
          rel="stylesheet"
        />
        {/* Google Consent Mode v2 — must run before gtag/GA4 loads */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
window.dataLayer=window.dataLayer||[];
function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{
  ad_storage:'denied',
  analytics_storage:'denied',
  ad_user_data:'denied',
  ad_personalization:'denied',
  wait_for_update:500
});
try{
  if(localStorage.getItem('cookie-consent')==='granted'){
    gtag('consent','update',{
      ad_storage:'granted',
      analytics_storage:'granted',
      ad_user_data:'granted',
      ad_personalization:'granted'
    });
  }
}catch(e){}
`,
          }}
        />
      </head>
      <body>
        <Providers>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:bg-brass focus:text-ink focus:font-display focus:text-sm focus:tracking-wide focus:rounded"
          >
            Skip to main content
          </a>
          <Suspense fallback={null}><NavProgress /></Suspense>
          <AnnouncementBar />
          <ConditionalShell><Header logoUrl={logoUrl} shopNav={shopNav} /></ConditionalShell>
          <main id="main-content" style={{ paddingTop: "var(--bar-height, 0px)" }}>{children}</main>
          <ConditionalShell><Footer logoUrl={logoUrl} /></ConditionalShell>
          <ConditionalShell><AmazonBadge /></ConditionalShell>
          {/* The agent has its own WhatsApp link, so the WhatsApp button only stands in when the agent is off. */}
          <ConditionalShell>{process.env.ANTHROPIC_API_KEY ? <ShoppingAgent /> : <WhatsAppButton />}</ConditionalShell>
          <CookieConsent />
          <VisitCounter />
        </Providers>
        {process.env.NEXT_PUBLIC_GA_ID && (
          <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID} />
        )}
        {process.env.NEXT_PUBLIC_META_PIXEL_ID && (
          <>
            <Script
              id="meta-pixel-init"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${process.env.NEXT_PUBLIC_META_PIXEL_ID}');try{if(localStorage.getItem('cookie-consent')==='granted'){fbq('consent','grant');}else{fbq('consent','revoke');}}catch(e){fbq('consent','revoke');}fbq('track','PageView');`,
              }}
            />
            <MetaPixelPageView />
          </>
        )}
      </body>
    </html>
  );
}
