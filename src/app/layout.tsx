import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocMind AI — Intelligent Document Analysis",
  description:
    "Upload PDF documents and chat with them using AI-powered analysis. Get instant summaries, extract key insights, and ask questions about your documents.",
  keywords: ["document analysis", "AI", "PDF", "RAG", "chat with documents"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-gray-50 text-gray-900">
        {children}
      </body>
    </html>
  );
}
