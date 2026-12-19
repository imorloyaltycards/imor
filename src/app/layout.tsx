import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["500", "600", "800"] });

export const metadata: Metadata = {
  title: { default: "iMor: digital loyalty cards for small businesses", template: "%s · iMor" },
  description: "No more paper loyalty cards. Your loyalty card lives in your customers' Apple Wallet or Google Wallet, so it's never lost or forgotten. Turn Customers into Regulars.",
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${inter.variable} ${montserrat.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {process.env.PREVIEW_DEMO === "1" && (
          <div className="bg-amber-300 px-4 py-1.5 text-center text-sm font-semibold text-black">
            Design preview · test data only, resets itself · not the live site
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
