'use client';

import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import RightOpsSidebar from '@/components/right-ops-sidebar';
import Sidebar from '@/components/sidebar';
import { getUIText } from '@/lib/localization/ui-texts';
import { cn } from '@/lib/utils';
import useAuthSession from '@/hooks/use-auth-session';
import useViewMode from '@/hooks/use-view-mode';
import { Menu } from 'lucide-react';

const STORAGE_KEY = 'easylink_sidebar_collapsed';
const RIGHT_SIDEBAR_STORAGE_KEY = 'easylink_right_sidebar_collapsed';
const THEME_KEY = 'easylink:v2:theme-preference';
const LOCALE_KEY = 'easylink_locale';

const AppLocaleContext = createContext({
  locale: 'en',
  setLocale: () => {},
});
const AppViewModeContext = createContext('auto');
export function useAppViewMode() {
  return useContext(AppViewModeContext);
}

function resolveAppLocale(locale) {
  if (!locale) return 'en';
  const normalized = String(locale).trim().toLowerCase();
  if (!normalized) return 'en';
  if (normalized === 'en' || normalized === 'id') return normalized;
  const [primary] = normalized.split(/[-_]/);
  return primary === 'en' || primary === 'id' ? primary : 'en';
}

const THEME_PREFERENCES = ['system', 'light', 'dark'];
function readThemePreference() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (!saved) {
      const legacy = window.localStorage.getItem('easylink_theme');
      const migrated = legacy === 'light' || legacy === 'dark' ? legacy : 'system';
      window.localStorage.setItem(THEME_KEY, JSON.stringify(migrated));
      return migrated;
    }
    const parsed = JSON.parse(saved);
    if (THEME_PREFERENCES.includes(parsed)) return parsed;
    window.localStorage.setItem(THEME_KEY, JSON.stringify('system'));
    return 'system';
  } catch {
    return 'system';
  }
}
function resolveTheme(preference, systemDark) {
  return preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
}
function getSystemDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function useAppLocale() {
  return useContext(AppLocaleContext);
}

export default function AppShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === '/login';
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileNavTriggerRef = useRef(null);
  const [rightSidebarCollapsed, setRightSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined' || isLoginPage) return true;
    try {
      return window.localStorage.getItem(RIGHT_SIDEBAR_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const {
    user: hookUser,
    loading: hookLoading,
    statusCode: hookStatusCode,
    error: sessionError,
    refresh: retrySession,
  } = useAuthSession();
  const authUser = isLoginPage ? null : hookUser;
  const authLoading = isLoginPage ? false : hookLoading;
  const [themePreference, setThemePreference] = useState(() => {
    if (typeof document !== 'undefined') {
      const bootstrapped = document.documentElement.dataset.themePreference;
      if (THEME_PREFERENCES.includes(bootstrapped)) return bootstrapped;
    }
    return 'system';
  });
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' ? getSystemDark() : false
  );
  const theme = resolveTheme(themePreference, systemDark);
  const [locale, setLocale] = useState('en');
  const { viewMode, cycleViewMode } = useViewMode();
  const showRightSidebar = Boolean(authUser?.is_admin) && !isLoginPage;
  useEffect(() => {
    const preference = readThemePreference();
    setThemePreference(preference);
    setSystemDark(getSystemDark());
    const syncSystem = () => setSystemDark(getSystemDark());
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', syncSystem);
    return () => media.removeEventListener('change', syncSystem);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themePreference = themePreference;
    document.documentElement.style.colorScheme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
  }, [theme, themePreference]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(LOCALE_KEY);
      setLocale(resolveAppLocale(saved));
    } catch {
      setLocale('en');
    }
  }, []);

  const setThemeMode = (nextPreference) => {
    if (!THEME_PREFERENCES.includes(nextPreference)) return;
    setThemePreference(nextPreference);
    try {
      window.localStorage.setItem(THEME_KEY, JSON.stringify(nextPreference));
    } catch {
      /* noop */
    }
  };

  const handleLocaleChange = useCallback((nextLocale) => {
    const resolved = resolveAppLocale(nextLocale);
    setLocale(resolved);
    try {
      window.localStorage.setItem(LOCALE_KEY, resolved);
    } catch {
      // noop
    }
  }, []);

  useEffect(() => {
    if (isLoginPage) return;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === '1') setCollapsed(true);
    } catch {
      // noop
    }
  }, [isLoginPage]);

  useEffect(() => {
    if (isLoginPage) return;
    try {
      const saved = window.localStorage.getItem(RIGHT_SIDEBAR_STORAGE_KEY);
      setRightSidebarCollapsed(saved !== '0');
    } catch {
      // noop
    }
  }, [isLoginPage]);

  const closeMobileNav = useCallback(() => {
    setMobileNavOpen(false);
    mobileNavTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (isLoginPage || authLoading) return;
    // Only redirect on confirmed 401 (not 429 or network errors)
    if (!authUser && hookStatusCode === 401) {
      const nextPath = pathname || '/';
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
    }
  }, [isLoginPage, authLoading, authUser, hookStatusCode, pathname, router]);

  useEffect(() => {
    if (isLoginPage || authLoading || !authUser || authUser.is_admin) {
      return;
    }

    const isMachineRoute = pathname === '/machine' || pathname?.startsWith('/machine/');

    if (isMachineRoute) {
      router.replace('/dashboard');
    }
  }, [authLoading, authUser, isLoginPage, pathname, router]);

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // noop
      }
      return next;
    });
  };

  const toggleRightSidebar = () => {
    setRightSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(RIGHT_SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // noop
      }
      return next;
    });
  };

  const localeContextValue = useMemo(
    () => ({ locale, setLocale: handleLocaleChange }),
    [handleLocaleChange, locale]
  );

  if (isLoginPage) {
    return <main className="min-h-screen">{children}</main>;
  }

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="app-shell-status w-full max-w-sm space-y-4 rounded-2xl border border-slate-200/60 bg-white/80 p-6 shadow-md shadow-slate-900/20 dark:border-slate-800/70 dark:bg-slate-950/60">
          <div className="h-4 w-3/4 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
          <div className="h-4 w-full rounded-full bg-slate-200/80 dark:bg-slate-800/80 animate-pulse" />
          <div className="h-4 w-5/6 rounded-full bg-slate-200/90 dark:bg-slate-800/70 animate-pulse" />
          <div className="flex items-center justify-between pt-2">
            <span className="h-3 w-16 rounded-full bg-slate-200/80 dark:bg-slate-800/60 animate-pulse" />
            <span className="h-3 w-12 rounded-full bg-slate-200/80 dark:bg-slate-800/60 animate-pulse" />
          </div>
        </div>
      </main>
    );
  }

  if (!authUser) {
    if (hookStatusCode !== 401) {
      const id = locale === 'id';
      return (
        <main className="flex min-h-screen items-center justify-center p-6">
          <section
            role="alert"
            className="app-shell-status w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5 text-foreground"
          >
            <h1 className="font-semibold">
              {id ? 'Sesi belum dapat diperiksa' : 'Unable to check your session'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {hookStatusCode === 429
                ? id
                  ? 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.'
                  : 'Too many requests. Wait a moment, then try again.'
                : id
                  ? 'Koneksi bermasalah. Anda tidak dialihkan ke login.'
                  : 'The connection failed. You have not been redirected to login.'}
            </p>
            <p className="break-words text-xs text-muted-foreground">{sessionError}</p>
            <button type="button" onClick={() => void retrySession()} className="btn-outline">
              {id ? 'Coba lagi' : 'Try again'}
            </button>
          </section>
        </main>
      );
    }
    const redirectText = getUIText('appShell.redirecting', locale);
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="app-shell-status rounded-xl border border-slate-800 bg-slate-900 px-5 py-4 text-sm text-slate-300">
          {redirectText}
        </div>
      </main>
    );
  }

  return (
    <AppLocaleContext.Provider value={localeContextValue}>
      <AppViewModeContext.Provider value={viewMode}>
        <Fragment>
          <header className="flex h-14 items-center gap-3 border-b border-border bg-card px-4 md:hidden">
            <button
              ref={mobileNavTriggerRef}
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label={locale === 'id' ? 'Buka navigasi' : 'Open navigation'}
              aria-expanded={mobileNavOpen}
              aria-controls="app-navigation"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-semibold text-foreground">EasyLink</span>
            <span className="ml-auto truncate text-xs text-muted-foreground">{authUser.nama}</span>
          </header>
          {mobileNavOpen && (
            <button
              type="button"
              onClick={closeMobileNav}
              aria-label={locale === 'id' ? 'Tutup navigasi' : 'Close navigation'}
              className="fixed inset-0 z-30 bg-black/40 md:hidden"
              tabIndex={-1}
            />
          )}
          <Sidebar
            mobileOpen={mobileNavOpen}
            onMobileClose={closeMobileNav}
            collapsed={mobileNavOpen ? false : collapsed}
            onToggle={toggleSidebar}
            currentUser={authUser}
            themePreference={themePreference}
            onThemePreferenceChange={setThemeMode}
            locale={locale}
            onLocaleChange={handleLocaleChange}
            viewMode={viewMode}
            onViewModeCycle={cycleViewMode}
          />
          <main
            className={cn(
              'app-shell-main min-w-0 min-h-screen p-4 md:p-6 transition-all duration-200',
              collapsed ? 'md:ml-20' : 'md:ml-60'
            )}
          >
            {children}
          </main>
          {showRightSidebar && (
            <RightOpsSidebar
              currentUser={authUser}
              collapsed={rightSidebarCollapsed}
              onToggle={toggleRightSidebar}
            />
          )}
        </Fragment>
      </AppViewModeContext.Provider>
    </AppLocaleContext.Provider>
  );
}
