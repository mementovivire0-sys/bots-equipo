import { Inter } from "next/font/google";
import "./globals.css";
import Marco from "@/components/Marco";
import { SesionProvider } from "@/components/SesionContext";

const inter = Inter({ subsets: ["latin"], variable: "--fuente-inter", display: "swap" });

export const metadata = {
  title: { default: "HeadQuarters (HQ)", template: "%s · HeadQuarters" },
  description: "HeadQuarters (HQ): panel del equipo para ver apuestas, operaciones de trading, bots y fuentes en un solo lugar.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={inter.variable}>
      <body>
        <SesionProvider>
          <Marco>{children}</Marco>
        </SesionProvider>
      </body>
    </html>
  );
}
