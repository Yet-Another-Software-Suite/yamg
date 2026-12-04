import type React from "react"
import type { Metadata } from "next"
import { Courier_Prime, Inter, JetBrains_Mono, Press_Start_2P } from "next/font/google"
import "@/app/globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { Footer } from "@/components/footer"

// The YASS website's fonts.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-jetbrains-mono" })
const courierPrime = Courier_Prime({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-courier-prime" })
const pressStart = Press_Start_2P({ subsets: ["latin"], weight: "400", variable: "--font-press-start" })

const title = "Yet Another Mechanisms Generator (YAMG)"
const description = "Generate code for FRC mechanisms, and simulate them in the browser!"

// The social card shown when a link to YAMG is shared comes from app/opengraph-image.png. Next makes its URL
// absolute with metadataBase, which link previews need.
export const metadata: Metadata = {
  metadataBase: new URL("https://yamg.yassrobotics.com"),
  title,
  description,
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Yet Another Software Suite",
    title,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} ${courierPrime.variable} ${pressStart.variable}`} suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} forcedTheme="dark">
          {children}
          <Footer />
        </ThemeProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
          window.addEventListener('error', function(e) {
            if (e.message && e.message.includes('ResizeObserver loop')) {
              e.stopImmediatePropagation();
              e.preventDefault();
              console.warn('ResizeObserver error prevented');
            }
          });
        `,
          }}
        />
      </body>
    </html>
  )
}
