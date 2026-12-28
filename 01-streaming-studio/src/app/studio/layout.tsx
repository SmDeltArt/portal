import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Studio | Streaming Studio',
  description: 'Recording and streaming workspace',
};

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
