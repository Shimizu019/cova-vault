import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Shared sub-page header for the About section (Changelog / Licenses / Privacy). */
export function AboutSubHeader({ icon: Icon, title, subtitle }: { icon: LucideIcon; title: string; subtitle: string }) {
  const navigate = useNavigate();
  return (
    <div className="mb-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm text-cova-textMuted hover:text-cova-text transition-colors mb-4 min-h-[44px] -ml-1 px-1"
        aria-label="Back to About"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back
      </button>
      <h1 className="text-xl font-bold text-cova-text flex items-center gap-2">
        <Icon className="w-5 h-5 text-cova-primary" aria-hidden="true" />
        {title}
      </h1>
      <p className="text-sm text-cova-textMuted mt-1">{subtitle}</p>
    </div>
  );
}

/** Shared layout wrapper for About sub-pages: safe-area aware, scrollable. */
export function AboutSubLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex-1 overflow-auto">
      <div className="p-4 sm:p-6 pb-10 max-w-3xl mx-auto">{children}</div>
    </div>
  );
}
