import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="es">
      <body className="min-h-screen bg-gray-50 antialiased dark:bg-gray-950">
        {children}
      </body>
    </html>
  );
}
