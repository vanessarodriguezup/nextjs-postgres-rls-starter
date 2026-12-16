import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { isClerkEnabled } from '@/lib/auth/config';
import './globals.css';

// Every page depends on the signed-in user and tenant: never prerender.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'RLS Starter',
  description: 'Multi-tenant Next.js starter with PostgreSQL row-level security',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const page = (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <main className="mx-auto max-w-4xl p-6">{children}</main>
      </body>
    </html>
  );
  return isClerkEnabled() ? <ClerkProvider>{page}</ClerkProvider> : page;
}
