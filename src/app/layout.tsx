import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { appNames } from "@/lib/app-name";
import "./globals.css";

const { name, shortName } = appNames();

// Le manifeste est généré par app/manifest.ts, qui adapte le nom à l'environnement.
export const metadata: Metadata = {
  title: `${name} — suivi de charges`,
  description:
    "Suis tes charges à la salle, compare-les à ta référence et visualise ta progression exercice par exercice.",
  applicationName: name,
  appleWebApp: {
    capable: true,
    title: shortName,
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0d10",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>
        {children}
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
