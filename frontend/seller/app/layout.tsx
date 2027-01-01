import type { Metadata, Viewport } from "next";
import "./seller.css";
import "./redesign.css";
import "./seller-settings.css";
import "./property-toolbar.css";
import "./dark-theme.generated.css";
import "./dark-theme.css";
import "./reference-theme.css";
import "./seller-assistant.css";
import "./editor-modern.css";
import "./calculators.css";
import "./seller-ad.css";
import "./cute-pages.css"; // the soft pastel look of Overview, Documents, Research, Calculator and Reports; last, so it wins
import Appearance from "./appearance";
import BasePath from "./base-path";

// Applies the saved theme and language before the first paint, so a dark-theme seller never sees a white flash
// (see lib/seller-preferences.ts for the stored values).
const themeScript = `try{var v=localStorage.getItem('seller-theme');var d=v==='dark'||(v==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';var l=localStorage.getItem('seller-language');if(l==='te'||l==='hi')document.documentElement.lang=l}catch(e){}`;

export const viewport: Viewport = { width: "device-width", initialScale: 1, minimumScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover", interactiveWidget: "resizes-content", themeColor: "#FDECF3" };

export const metadata: Metadata = {
  title: "iSmart Realty · Seller Studio",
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
      </head>
      <body className="antialiased"><BasePath /><Appearance />{children}</body>
    </html>
  );
}
