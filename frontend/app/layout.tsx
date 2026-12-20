import type { Metadata, Viewport } from "next";
import "./globals.css";
import { InstallProvider } from "@/components/InstallApp";
import FloatingNav from "@/components/FloatingNav";
import AuthGate from "@/components/AuthGate";

export const viewport: Viewport = {
  themeColor: "#050b14",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  applicationName: "OmniNexus",
  appleWebApp: { capable: true, title: "OmniNexus", statusBarStyle: "black" },
  icons: {
    apple: [{ url: "/omninexus-180.png", sizes: "180x180", type: "image/png" }],
    icon: [{ url: "/omninexus-48.png", sizes: "48x48", type: "image/png" }],
  },
  title: "OmniNexus OS",
  description: "Workforce Intelligence Operating System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{document.documentElement.dataset.theme=localStorage.getItem("omninexus-theme")==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}`,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <InstallProvider>
          <AuthGate>{children}</AuthGate>
          <FloatingNav />
        </InstallProvider>
      </body>
    </html>
  );
}
