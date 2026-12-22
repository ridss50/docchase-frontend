import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Providers } from './providers';

export const metadata: Metadata = { title: { default: 'DocChase', template: '%s · DocChase' }, description: 'Collect client documents without endless follow-ups.' };
const theme = `try{var t=(JSON.parse(localStorage.getItem('docchase-ui')||'{}').state||{}).theme||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning style={{ ['--font-inter' as string]: "'Inter Variable'" }}>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body suppressHydrationWarning><Providers>{children}</Providers></body>
    </html>
  );
}
