import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/theme";
import portrait from "@/data/portrait.json";
import { site } from "@/data/site";
import { portraitUrl } from "@/lib/portrait";
import "./globals.css";

// One type family for the whole site: Archivo, used narrow for headings and at normal width for text.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

const defaultTitle = `${site.name} · ${site.position}`;
// the picture shown when the site is shared in a chat or on social media
const shareImage = portraitUrl(portrait.id, "og");

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: defaultTitle, template: `%s · ${site.name}` },
  description: site.description,
  authors: [{ name: site.name }],
  openGraph: {
    type: "website",
    siteName: site.name,
    title: defaultTitle,
    description: site.description,
    url: site.url,
    images: [shareImage],
  },
  twitter: { card: "summary", title: defaultTitle, description: site.description, images: [shareImage] },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0c0c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below sets data-theme on <html> before React starts, hence suppressHydrationWarning.
    <html lang="en" className={archivo.variable} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
