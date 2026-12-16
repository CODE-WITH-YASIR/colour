import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CHROMA INTELLIGENCE — AI Website Color Intelligence & Design Engineering",
  description:
    "Analyze any public website's DOM, visual identity, and brand context to engineer explainable, WCAG 2.2 AA verified OKLCH color systems with live preview transformation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased selection:bg-blue-600/15 selection:text-blue-900">
        {children}
      </body>
    </html>
  );
}
