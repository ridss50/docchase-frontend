import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark' | 'system';
interface UiState { collapsed: boolean; mobileNav: boolean; search: boolean; theme: Theme; set: (patch: Partial<Omit<UiState, 'set'>>) => void }
export const useUi = create<UiState>()(persist((set) => ({ collapsed: false, mobileNav: false, search: false, theme: 'system', set: (patch) => set(patch) }), { name: 'docchase-ui', partialize: ({ collapsed, theme }) => ({ collapsed, theme }) }));
export const applyTheme = (theme: Theme): void => { document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)); };
