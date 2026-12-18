import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "Valora · Valoración inmobiliaria por comparables",
    template: "%s · Valora",
  },
  description:
    "Calcula el precio de compra y venta de apartamentos, casas y lotes con comparables cercanos, capas de riesgo geológico y seguridad, y un veredicto de negocio para Bogotá, Cali, Funza e Indianápolis.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body className={`${inter.variable} ${manrope.variable} font-sans antialiased`}>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
