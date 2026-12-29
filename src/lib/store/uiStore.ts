import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { ToastMessage } from '../types';
import { generateId } from '../utils';
import { getStorage } from '../storage/storage';

interface UIState {
  sidebarCollapsed: boolean;
  searchQuery: string;
  toasts: ToastMessage[];
  passwordVisibility: Record<string, boolean>;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setSearchQuery: (query: string) => void;
  addToast: (message: string, type?: ToastMessage['type'], duration?: number) => void;
  removeToast: (id: string) => void;
  togglePasswordVisibility: (id: string) => void;
}

// The UI store is plain JSON. Only this layout preference belongs on disk.
function sidebarPreference(value: unknown) {
  return { sidebarCollapsed: !!value && typeof value === 'object' &&
    'sidebarCollapsed' in value && value.sidebarCollapsed === true };
}

export const useUIStore = create<UIState>()(
  persist<UIState, [], [], Pick<UIState, 'sidebarCollapsed'>>(
    (set) => ({
      sidebarCollapsed: false,
      searchQuery: '',
      toasts: [],
      passwordVisibility: {},

      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setSearchQuery: (query) => set({ searchQuery: query }),

      addToast: (message, type = 'info', duration) => {
        const id = generateId();
        const toastDuration = duration ?? 3500;
        const toast: ToastMessage = { id, message, type, duration: toastDuration };
        set((s) => ({ toasts: [...s.toasts, toast] }));
        setTimeout(() => {
          set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
        }, toastDuration);
      },

      removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      togglePasswordVisibility: (id) =>
        set((s) => ({
          passwordVisibility: { ...s.passwordVisibility, [id]: !s.passwordVisibility[id] },
        })),
    }),
    {
      name: 'cova-ui-store',
      skipHydration: true,
      version: 1,
      partialize: sidebarPreference,
      migrate: sidebarPreference,
      merge: (saved, current) => ({ ...current, ...sidebarPreference(saved) }),
      storage: createJSONStorage(() => getStorage()),
    }
  )
);