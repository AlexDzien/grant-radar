import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GrantRadar — firmy z grantami na AI i cyfryzację",
  description:
    "Panel do wyszukiwania, wzbogacania i kwalifikacji firm, które otrzymały granty na AI, automatyzację i transformację cyfrową.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
