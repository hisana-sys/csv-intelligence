import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { DatasetProvider } from "@/context/DatasetContext";
import { AppShell } from "@/components/AppShell";
import { siteConfig } from "@/config";

export const metadata: Metadata = {
  title: `${siteConfig.appName} – ${siteConfig.tagline}`,
  description: "Upload a CSV or Excel file and instantly get data-quality checks, charts, summary statistics and a cleaned download. Runs 100% in your browser.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <DatasetProvider>
          <AppShell>{children}</AppShell>
        </DatasetProvider>
      </body>
    </html>
  );
}
