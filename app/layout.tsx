import "@fontsource-variable/inter";
import "./globals.css";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Brillix Leads",
  description:
    "Pull US healthcare providers, score them as medical billing clients, and track warmth to a booked meeting.",
};

/** The document only. The signed-in shell lives in app/(app)/layout.tsx, so
 *  the login screen renders without a sidebar or a database read. */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
