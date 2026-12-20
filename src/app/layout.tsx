import type { Metadata, Viewport } from "next";
import { Golos_Text } from "next/font/google";
import "./globals.css";

const golos = Golos_Text({
  variable: "--font-golos",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "ShiftSync", template: "%s · ShiftSync" },
  description: "Графік змін для кавʼярні чи магазину: доступність, автоматичний розклад, обміни.",
  applicationName: "ShiftSync",
  appleWebApp: { capable: true, title: "ShiftSync", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0078BF",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uk" className={`${golos.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
