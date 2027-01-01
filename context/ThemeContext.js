import { Colors } from '@/constants/themeStyle';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';

export const ThemeContext = createContext(null);

const MODES = ['System', 'Light', 'Dark'];

const RESOLVED_THEMES = Object.fromEntries(
  Object.entries(Colors).map(([name, pair]) => [
    name,
    {
      light: {
        ...pair?.light,
        modalOverlay: pair?.light?.modalOverlay || 'rgba(0, 0, 0, 0.5)',
      },
      dark: {
        ...pair?.dark,
        modalOverlay: pair?.dark?.modalOverlay || 'rgba(0, 0, 0, 0.75)',
      },
    },
  ])
);

const runAfterPaint = (fn) => {
  let timerId;
  const rafId = requestAnimationFrame(() => {
    timerId = setTimeout(fn, 0);
  });
  return () => {
    cancelAnimationFrame(rafId);
    if (timerId !== undefined) clearTimeout(timerId);
  };
};

export const ThemeProvider = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [themeName, setThemeState] = useState('Default');
  const [themeMode, setThemeModeState] = useState('System');
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet(['THEME', 'THEME_MODE'])
      .then(([[, savedTheme], [, savedMode]]) => {
        if (savedTheme) {
          const parsed = JSON.parse(savedTheme);
          if (RESOLVED_THEMES[parsed]) setThemeState(parsed);
        }
        if (savedMode && MODES.includes(savedMode)) {
          setThemeModeState(savedMode);
        }
      })
      .catch((e) => console.log('Failed to load theme:', e))
      .finally(() => setIsLoaded(true));
  }, []);

  useEffect(() => {
    if (typeof Appearance?.setColorScheme !== 'function') return;
    return runAfterPaint(() => {
      if (themeMode === 'Light') Appearance.setColorScheme('light');
      else if (themeMode === 'Dark') Appearance.setColorScheme('dark');
      else Appearance.setColorScheme('unspecified');
    });
  }, [themeMode]);

  const setThemeName = useCallback((newTheme) => {
    if (!RESOLVED_THEMES[newTheme]) return;
    setThemeState(newTheme);
    runAfterPaint(() => {
      AsyncStorage.setItem('THEME', JSON.stringify(newTheme)).catch(() => {});
    });
  }, []);

  const setThemeMode = useCallback((newMode) => {
    if (!MODES.includes(newMode)) return;
    setThemeModeState(newMode);
    runAfterPaint(() => {
      AsyncStorage.setItem('THEME_MODE', newMode).catch(() => {});
    });
  }, []);

  const cycleThemeMode = useCallback(() => {
    setThemeModeState((prev) => {
      const next = MODES[(MODES.indexOf(prev) + 1) % MODES.length];
      runAfterPaint(() => {
        AsyncStorage.setItem('THEME_MODE', next).catch(() => {});
      });
      return next;
    });
  }, []);

  const isDark =
    themeMode === 'System'
      ? systemColorScheme === 'dark'
      : themeMode === 'Dark';

  const theme = (RESOLVED_THEMES[themeName] || RESOLVED_THEMES.Default)[isDark ? 'dark' : 'light'];

  const value = useMemo(
    () => ({
      theme,
      themeName,
      setThemeName,
      themeMode,
      setThemeMode,
      cycleThemeMode,
      isDark,
      isDarkMode: isDark,
    }),
    [theme, themeName, setThemeName, themeMode, setThemeMode, cycleThemeMode, isDark]
  );

  if (!isLoaded) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
