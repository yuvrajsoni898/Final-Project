import React, { createContext, useContext, useEffect, useState } from 'react';

export type SuperheroTheme = 'default' | 'doom' | 'spiderman' | 'ironman' | 'hulk' | 'thor';
export type ThemeMode = 'light' | 'dark';

export interface SuperheroThemeMeta {
  id: SuperheroTheme;
  name: string;
  hero: string;
  alias: string;
  description: string;
  tagline: string;
  badge: string;
  primaryColor: string;
  secondaryColor: string;
  gradient: string;
  previewClass: string;
}

export const SUPERHERO_THEMES: Record<SuperheroTheme, SuperheroThemeMeta> = {
  default: {
    id: 'default',
    name: 'PocketPilot Navy',
    hero: 'Fintech SaaS Pro',
    alias: 'Dark Navy & Subtle Purple',
    description: 'Clean dark navy financial command center with subtle violet accents.',
    tagline: 'Precision cashflow, savings, and budget intelligence in dark navy.',
    badge: 'FINTECH PRO',
    primaryColor: '#7c3aed',
    secondaryColor: '#6366f1',
    gradient: 'from-violet-600 to-indigo-500',
    previewClass: 'from-violet-600 to-indigo-500',
  },
  doom: {
    id: 'doom',
    name: 'Doctor Doom',
    hero: 'Victor von Doom',
    alias: 'Monarch of Latveria',
    description: 'Imperial Latverian Emerald & Titanium Armor Gold with ominous stone accents.',
    tagline: 'Doom bows to no deficit! Absolute command over your monthly treasury.',
    badge: 'LATVERIA',
    primaryColor: '#15803d',
    secondaryColor: '#ca8a04',
    gradient: 'from-emerald-700 via-green-600 to-yellow-600',
    previewClass: 'from-emerald-700 via-green-600 to-yellow-600',
  },
  spiderman: {
    id: 'spiderman',
    name: 'Spider-Man',
    hero: 'Peter Parker',
    alias: 'Your Friendly Neighborhood',
    description: 'Marvel Queens Crimson Red & Web-Slinger Blue with streetwise agility.',
    tagline: 'With great allowance comes great financial responsibility!',
    badge: 'QUEENS',
    primaryColor: '#dc2626',
    secondaryColor: '#2563eb',
    gradient: 'from-red-600 via-rose-600 to-blue-600',
    previewClass: 'from-red-600 via-rose-600 to-blue-600',
  },
  ironman: {
    id: 'ironman',
    name: 'Iron Man',
    hero: 'Tony Stark',
    alias: 'Stark Industries Invincible',
    description: 'Stark Hot-Rod Crimson Red & Arc Reactor Gold with high-tech carbon.',
    tagline: 'I am Iron Man — and my college budget is indestructible.',
    badge: 'STARK TECH',
    primaryColor: '#e11d48',
    secondaryColor: '#f59e0b',
    gradient: 'from-rose-600 via-red-600 to-amber-500',
    previewClass: 'from-rose-600 via-red-600 to-amber-500',
  },
  hulk: {
    id: 'hulk',
    name: 'The Incredible Hulk',
    hero: 'Bruce Banner',
    alias: 'Gamma Goliath',
    description: 'Gamma Radiation Neon Green & Bruce Banner Lab Purple.',
    tagline: 'Hulk Smash Canteen Micro-Spends & Out-of-Control Mess Bills!',
    badge: 'GAMMA LAB',
    primaryColor: '#16a34a',
    secondaryColor: '#9333ea',
    gradient: 'from-green-600 via-emerald-600 to-purple-600',
    previewClass: 'from-green-600 via-emerald-600 to-purple-600',
  },
  thor: {
    id: 'thor',
    name: 'Thor God of Thunder',
    hero: 'Thor Odinson',
    alias: 'Prince of Asgard',
    description: 'Asgardian Storm Lightning Cyan & Mjolnir Cosmic Gold with Bifrost nebula.',
    tagline: 'Whosoever holds this allowance, if worthy, shall possess savings!',
    badge: 'ASGARD',
    primaryColor: '#0284c7',
    secondaryColor: '#eab308',
    gradient: 'from-sky-600 via-cyan-600 to-yellow-500',
    previewClass: 'from-sky-600 via-cyan-600 to-yellow-500',
  },
};

interface ThemeContextType {
  theme: ThemeMode;
  heroTheme: SuperheroTheme;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setHeroTheme: (heroTheme: SuperheroTheme) => void;
  currentHeroMeta: SuperheroThemeMeta;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('pocketpilot_theme') as ThemeMode | null;
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  });

  const [heroTheme, setHeroThemeState] = useState<SuperheroTheme>(() => {
    const savedHero = localStorage.getItem('pocketpilot_hero_theme') as SuperheroTheme | null;
    if (savedHero && SUPERHERO_THEMES[savedHero]) return savedHero;
    return 'default';
  });

  useEffect(() => {
    const root = document.documentElement;

    // 1. Light/Dark mode
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('pocketpilot_theme', theme);

    // 2. Superhero Theme class
    // Remove any previous theme classes
    const themeClasses = ['theme-doom', 'theme-spiderman', 'theme-ironman', 'theme-hulk', 'theme-thor'];
    themeClasses.forEach((cls) => root.classList.remove(cls));

    if (heroTheme !== 'default') {
      root.classList.add(`theme-${heroTheme}`);
    }
    localStorage.setItem('pocketpilot_hero_theme', heroTheme);
  }, [theme, heroTheme]);

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
  };

  const setHeroTheme = (newHero: SuperheroTheme) => {
    setHeroThemeState(newHero);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        heroTheme,
        toggleTheme,
        setTheme,
        setHeroTheme,
        currentHeroMeta: SUPERHERO_THEMES[heroTheme],
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
