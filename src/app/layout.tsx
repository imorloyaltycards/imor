import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Montserrat } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["500", "600", "800"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["SOFT", "opsz"] });

export const metadata: Metadata = {
  title: { default: "iMor: loyalty cards in your customers' phone wallet", template: "%s · iMor" },
  description: "Digital stamp cards for cafes, restaurants, barbers, nail bars, salons, massage and dry cleaners. No app needed. Customers scan, tap, done.",
};

export const viewport: Viewport = {
  themeColor: "#fbf7f1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${inter.variable} ${fraunces.variable} ${montserrat.variable} h-full antialiased`}>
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
