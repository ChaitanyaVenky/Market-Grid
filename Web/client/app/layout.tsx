import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";

export const metadata: Metadata = {
  title: "Market Grid — Modern India & Global Market Platform",
  description:
    "India-first financial market terminal & portfolio platform for NSE & BSE equities, Nifty 50, Sensex, F&O, macro, and global markets with Google cloud sync.",
  manifest: "/manifest.json",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('mg-theme')||'obsidian';var all=['dark','obsidian','midnight','nordic','cyber','light'];all.forEach(function(c){document.documentElement.classList.remove(c);});if(t==='dark')t='obsidian';if(all.indexOf(t)===-1)t='obsidian';document.documentElement.classList.add(t);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="antialiased selection:bg-[#3B82F6]/25 selection:text-[var(--text)]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
