import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import splash from "@/lib/splash.json";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "Quelli del Giovedì", template: "%s · Quelli del Giovedì" },
  description: "Partite, statistiche, pagelle e premi del calcetto del giovedì.",
  applicationName: "Quelli del Giovedì",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: "Giovedì",
    statusBarStyle: "black-translucent",
    startupImage: splash,
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0b0d0c",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="it"
      className={`${inter.variable} ${barlow.variable} h-full antialiased`}
      style={{ backgroundColor: "#0b0d0c" }}
    >
      <body className="min-h-full">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
