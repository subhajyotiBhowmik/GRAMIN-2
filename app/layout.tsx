import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";
export const metadata: Metadata = {
  title: "GRAMIN · Health & community assistance",
  description:
    "MICAS • First aid, health information, emergency support and government schemes in English and Hindi.",
};
export const viewport: Viewport = { themeColor: "#087964" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
