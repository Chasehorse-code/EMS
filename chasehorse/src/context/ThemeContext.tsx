import { createContext, useContext, useEffect, type ReactNode } from 'react';

/**
 * The app has no dark mode: every page (website, portals, login) is light,
 * whatever the phone or OS is set to. Kept as a context so existing callers keep working.
 */
export type Theme = 'light';

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: 'light';
}

const VALUE: ThemeContextType = { theme: 'light', resolvedTheme: 'light' };
const ThemeContext = createContext<ThemeContextType>(VALUE);

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    try {
      localStorage.removeItem('chasehorse-theme'); // drop any dark choice saved before
    } catch {
      // ignore
    }
  }, []);

  return <ThemeContext.Provider value={VALUE}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
