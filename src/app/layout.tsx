import type { Metadata } from "next";
import localFont from "next/font/local";
import { AppProviders } from "@/components/providers/app-providers";
import "./globals.css";

const inter = localFont({
  src: "./fonts/Inter.ttf",
  variable: "--font-inter",
  display: "swap",
});

const playfair = localFont({
  src: "./fonts/PlayfairDisplay.ttf",
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Coach Dr. Venktesh — Super Admin Portal",
    template: "%s | Coach Dr. Venktesh Admin",
  },
  description:
    "Official Super Admin command center for Coach Dr. Venktesh — Spiritual Angel Healer.",
  icons: {
    icon: {
      url: "/favicon.ico?v=lotus-1",
      type: "image/x-icon",
      sizes: "16x16 32x32 48x48 64x64",
    },
  },
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var saved = localStorage.getItem('cv-admin-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${playfair.variable} h-full`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full celestial-halo antialiased selection:bg-[#f6e7ba] selection:text-[#24182a]">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
