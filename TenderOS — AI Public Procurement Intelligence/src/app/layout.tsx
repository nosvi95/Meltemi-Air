import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TenderOS — Public Procurement Intelligence", template: "%s · TenderOS" },
  description: "Find the right tenders. Understand the requirements. Know whether you qualify. Prepare your bid with confidence.",
  robots: { index: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
