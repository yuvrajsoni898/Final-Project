import React from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Shield } from 'lucide-react';
import { useTheme, SUPERHERO_THEMES, SuperheroTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

interface ThemeSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ThemeSelectorModal: React.FC<ThemeSelectorModalProps> = ({ isOpen, onClose }) => {
  const { heroTheme, setHeroTheme } = useTheme();
  const { showToast } = useToast();

  if (!isOpen) return null;

  const handleSelectTheme = (themeId: SuperheroTheme) => {
    setHeroTheme(themeId);
    const meta = SUPERHERO_THEMES[themeId];
    showToast(`Activated ${meta.name} Theme! ⚡`, 'success');
  };

  const themeList = Object.values(SUPERHERO_THEMES);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 my-8 relative">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-brand-600 via-accent-500 to-indigo-600 text-white flex items-center justify-center shadow-md">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  Superhero Themes
                </h2>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border border-brand-300 dark:border-brand-800">
                  Marvel Edition
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose your avatar and suit up PocketPilot with custom superhero palettes
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Theme Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-5 max-h-[60vh] overflow-y-auto pr-1">
          {themeList.map((t) => {
            const isSelected = heroTheme === t.id;

            return (
              <button
                type="button"
                key={t.id}
                onClick={() => handleSelectTheme(t.id)}
                className={`text-left p-4 rounded-2xl border-2 transition-all relative overflow-hidden group ${
                  isSelected
                    ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/30 shadow-md ring-2 ring-brand-500/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/60'
                }`}
              >
                {/* Header & Badges */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {/* Swatch Pill */}
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs">
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: t.primaryColor }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{ backgroundColor: t.secondaryColor }}
                      />
                    </div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-700/80 text-slate-700 dark:text-slate-300">
                      {t.badge}
                    </span>
                  </div>

                  {isSelected && (
                    <span className="w-6 h-6 rounded-full bg-brand-600 text-white flex items-center justify-center shadow-xs">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                {/* Theme Name & Hero */}
                <h4 className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>{t.name}</span>
                </h4>
                <p className="text-[11px] font-semibold text-brand-600 dark:text-brand-400">
                  {t.alias}
                </p>

                {/* Description & Tagline */}
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-snug line-clamp-2">
                  {t.tagline}
                </p>

                {/* Color preview bar */}
                <div
                  className="mt-3 w-full h-1.5 rounded-full"
                  style={{
                    backgroundImage: `linear-gradient(to right, ${t.primaryColor}, ${t.secondaryColor})`,
                  }}
                />
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <p className="text-xs text-slate-400">
            Selected: <strong className="text-brand-600 dark:text-brand-400">{SUPERHERO_THEMES[heroTheme].name}</strong>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md shadow-brand-500/25 active:scale-95 transition-all"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
