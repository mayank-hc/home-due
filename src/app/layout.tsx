import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "HomeDue · Create account",
  description: "One place for your household due dates.",
  icons: { icon: "/home-192.png", apple: "/home-192.png" },
};
export const viewport: Viewport = { themeColor: "#113e39" };
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
