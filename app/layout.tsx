import type { Metadata } from "next";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MediFlow Control Center — Master Clinic Governance",
    template: "%s | MediFlow Control",
  },
  description:
    "Unified master dashboard controlling patients, vitals, consultations, laboratory operations, pharmacy dispensing, staff accounts, and system policies across MediFlow.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
