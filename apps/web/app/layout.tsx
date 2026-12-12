import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Providers } from "@/components/providers/providers";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
});

const description =
  "Upload a PDF, ask a question, and read the answer with the passage it came from.";

export const metadata: Metadata = {
  // Read directly rather than through the zod env module, which throws at
  // module scope during SSR when the variable is absent.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_FRONTEND_URL ?? "http://localhost:3000",
  ),
  title: {
    default: "Verba — Ask the PDF. Get the page.",
    template: "%s · Verba",
  },
  description,
  applicationName: "Verba",
  openGraph: {
    type: "website",
    siteName: "Verba",
    title: "Verba — Ask the PDF. Get the page.",
    description,
  },
  twitter: {
    card: "summary_large_image",
    title: "Verba — Ask the PDF. Get the page.",
    description,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* Scroll reveals render at their hidden state on the server, so
            without JS nothing below the fold would ever become visible. This
            forces them visible instead, and only applies when JS is off. */}
        <noscript>
          <style>{`[data-reveal]{opacity:1!important;transform:none!important}`}</style>
        </noscript>
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} bg-background text-foreground antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
