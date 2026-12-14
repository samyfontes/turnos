import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { isDemoSite } from "@/lib/demo";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3100"),
  title: { default: `${BRAND_NAME} — ${BRAND_TAGLINE}`, template: `%s · ${BRAND_NAME}` },
  description: "Tus clientes reservan solos, les llega el recordatorio y vos dejás de contestar WhatsApp.",
  manifest: "/manifest.webmanifest",
  ...(isDemoSite() && { robots: { index: false, follow: false } }),
};

export const viewport: Viewport = { themeColor: "#111111", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {isDemoSite() && (
          <div className="bg-amber-300 px-4 py-1.5 text-center text-xs font-medium text-amber-950">
            Versión de demostración · los pagos son de prueba y los datos se reinician cada noche
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
