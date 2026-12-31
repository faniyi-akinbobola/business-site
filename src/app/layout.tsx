import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
export const metadata: Metadata = {
  title: "Tiff Beauty Studio — Hair & Makeup",
  description: "Hair styling and makeup by Tiff. Explore services, see prices upfront and book with a secure Paystack deposit.",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
