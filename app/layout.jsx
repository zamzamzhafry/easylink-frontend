import './globals.css';
import Script from 'next/script';
import AppShell from '@/components/app-shell';
import { ToastProvider } from '@/components/ui/toast-provider';

export const metadata = {
  title: 'EasyLink HRD',
  description: 'Attendance management for EasyLink biometric devices',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="theme-root bg-background text-foreground font-sans antialiased">
        <Script
          id="easylink-theme-bootstrap"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(()=>{try{const k='easylink:v2:theme-preference';let p=localStorage.getItem(k);if(p){try{p=JSON.parse(p)}catch{p='system'}}else{const old=localStorage.getItem('easylink_theme');p=old==='light'||old==='dark'?old:'system'}if(!['system','light','dark'].includes(p))p='system';const t=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;const r=document.documentElement;r.dataset.theme=t;r.dataset.themePreference=p;r.style.colorScheme=t;r.classList.toggle('dark',t==='dark');r.classList.toggle('light',t==='light')}catch{}})();`,
          }}
        />
        <div className="min-h-screen bg-background text-foreground font-sans antialiased">
          <ToastProvider>
            <AppShell>{children}</AppShell>
          </ToastProvider>
        </div>
      </body>
    </html>
  );
}
