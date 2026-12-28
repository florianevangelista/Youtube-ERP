import type { Metadata } from "next";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Studio multi-marques", template: "%s · Studio multi-marques" },
  description: "Gestion de contenu multi-marques : YouTube, Instagram, TikTok",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">
        {children}
        <Toaster richColors position="bottom-right" mobileOffset={{ bottom: 88 }} />
      </body>
    </html>
  );
}
