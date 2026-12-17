import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { Header } from "@/components/Header";
import { Providers } from "@/components/Providers";
import { APP_NAME } from "@/config";
import "./globals.css";

const text = Hanken_Grotesk({ variable: "--font-text", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Study the way you’ll be tested: flashcards, practice questions and mock exams for university.",
  // Vom iPhone-Homescreen aus ohne Safari-Leisten starten
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  // Bis an den Rand (Notch, Home-Indikator); die Abstände kommen über env(safe-area-inset-*)
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#101418" },
  ],
};

/** Setzt das Theme vor dem ersten Paint, damit nichts aufblitzt. */
const themeScript = `(function(){try{var t=localStorage.getItem("lernwerk-theme");var d=t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${text.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col font-sans">
        <Providers>
          <Header />
          <main className="safe-x mx-auto w-full max-w-6xl flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:pt-12">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
