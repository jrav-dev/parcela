import "@mantine/core/styles.css";
import "@mantine/charts/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/notifications/styles.css";
import "./estilos.css";

import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { tema } from "@/lib/tema";

const fuente = Hanken_Grotesk({ subsets: ["latin"], variable: "--fuente" });

export const metadata: Metadata = {
  title: { default: "Parcela", template: "%s · Parcela" },
  description: "Cada euro en su sitio: tus cuentas, tus gastos y el dinero que apartas para cada cosa.",
  appleWebApp: { title: "Parcela", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f6f6" },
    { media: "(prefers-color-scheme: dark)", color: "#101617" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" {...mantineHtmlProps} className={fuente.variable}>
      <head>
        <ColorSchemeScript defaultColorScheme="auto" />
      </head>
      <body>
        <MantineProvider theme={tema} defaultColorScheme="auto">
          <Notifications position="top-center" />
          {children}
        </MantineProvider>
      </body>
    </html>
  );
}
