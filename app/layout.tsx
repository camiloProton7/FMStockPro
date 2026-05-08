import type { Metadata } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "StockPro — Gestión de Inventario",
  description:
    "Sistema de gestión de inventario para bodega principal y satélites",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className={cn("font-sans", geist.variable)}>
      <body className="min-h-screen bg-gray-50 antialiased dark:bg-gray-950">
        {children}
      </body>
    </html>
  );
}
