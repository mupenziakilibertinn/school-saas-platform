import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { SchoolProvider } from "@/context/SchoolContext";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "School SaaS Platform Rwanda",
  description: "Multi-tenant Rwandan school management system",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-[#0F172A] text-slate-100`}>
        <SchoolProvider>{children}</SchoolProvider>
      </body>
    </html>
  );
}