import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sourced — answers from your documents',
  description: 'Upload your documents and ask questions. Every answer shows exactly where it came from.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
