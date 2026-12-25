import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/pixelify-sans/700.css";
import "@fontsource-variable/nunito/index.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Horse Legends — Collectionnez les chevaux de légende",
  description: "Invoquez, élevez et faites combattre des chevaux légendaires à travers six royaumes dans ce jeu de collection en pixel art HD.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0f0a22",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="antialiased">{children}</body>
    </html>
  );
}
