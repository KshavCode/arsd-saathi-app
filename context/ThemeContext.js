import { Colors } from '@/constants/themeStyle';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';

export const ThemeContext = createContext(null);

const MODES = ['System', 'Light', 'Dark'];

export const ThemeProvider = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [themeName, setThemeState] = useState('Default');
  const [themeMode, setThemeModeState] = useState('System');
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const [savedTheme, savedMode] = await Promise.all([
          AsyncStorage.getItem('THEME'),
          AsyncStorage.getItem('THEME_MODE'),
        ]);
        if (savedTheme) {
          const parsed = JSON.parse(savedTheme);
          if (Colors[parsed]) setThemeState(parsed);
        }
        if (savedMode && MODES.includes(savedMode)) {
          setThemeModeState(savedMode);
        }
      } catch (e) {
        console.log('Failed to load theme:', e);
      } finally {
        setIsLoaded(true);
      }
    };
    loadTheme();
  }, []);

  useEffect(() => {
    if (typeof Appearance?.setColorScheme !== 'function') return;
    if (themeMode === 'Light') Appearance.setColorScheme('light');
    else if (themeMode === 'Dark') Appearance.setColorScheme('dark');
    else Appearance.setColorScheme('unspecified');
  }, [themeMode]);

  const setThemeName = useCallback(async (newTheme) => {
    if (!Colors[newTheme]) return;
    setThemeState(newTheme);
    try {
      await AsyncStorage.setItem('THEME', JSON.stringify(newTheme));
    } catch (e) {
      console.log('Failed to save theme name:', e);
    }
  }, []);

  const setThemeMode = useCallback(async (newMode) => {
    if (!MODES.includes(newMode)) return;
    setThemeModeState(newMode);
    try {
      await AsyncStorage.setItem('THEME_MODE', newMode);
    } catch (e) {
      console.log('Failed to save theme mode:', e);
    }
  }, []);

  const cycleThemeMode = useCallback(async () => {
    const nextIndex = (MODES.indexOf(themeMode) + 1) % MODES.length;
    await setThemeMode(MODES[nextIndex]);
  }, [themeMode, setThemeMode]);

  const isDark =
    themeMode === 'System'
      ? systemColorScheme === 'dark'
      : themeMode === 'Dark';

  const theme = useMemo(() => {
    const pair = Colors[themeName] || Colors.Default;
    const activePalette = isDark ? pair.dark : pair.light;
    return {
      ...activePalette,
      modalOverlay: activePalette.modalOverlay || (isDark ? 'rgba(0, 0, 0, 0.75)' : 'rgba(0, 0, 0, 0.5)'),
    };
  }, [themeName, isDark]);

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

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};
