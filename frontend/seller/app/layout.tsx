import type { Metadata, Viewport } from "next";
import "./seller.css";
import "./redesign.css";
import "./seller-settings.css";
import "./dark-theme.generated.css";
import "./dark-theme.css";
import Appearance from "./appearance";

// Applies the saved theme and language before the first paint, so a dark-theme seller never sees a white flash
// (see lib/seller-preferences.ts for the stored values).
const themeScript = `try{var v=localStorage.getItem('seller-theme');var d=v==='dark'||(v==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';var l=localStorage.getItem('seller-language');if(l==='te'||l==='hi')document.documentElement.lang=l}catch(e){}`;

export const viewport: Viewport = { width: "device-width", initialScale: 1, minimumScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover", themeColor: "#292637" };

export const metadata: Metadata = {
  title: "AgentMart · Seller Studio",
  description: "Your properties, people and next opportunities. A dedicated seller workspace.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" />
      </head>
      <body className="antialiased"><Appearance />{children}</body>
    </html>
  );
}
