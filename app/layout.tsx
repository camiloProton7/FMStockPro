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
      <body className="min-h-screen antialiased">
        <header className="border-b border-gray-200 bg-white px-6 py-4 dark:border-gray-800 dark:bg-gray-950">
          <h1 className="text-xl font-bold tracking-tight">📦 StockPro</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Gestión de Inventario
          </p>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
        <footer className="border-t border-gray-200 px-6 py-4 text-center text-sm text-gray-400 dark:border-gray-800 dark:text-gray-500">
          StockPro &copy; {new Date().getFullYear()}
        </footer>
      </body>
    </html>
  );
}
