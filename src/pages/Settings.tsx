import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { AppearanceSection } from '@features/settings/AppearanceSection';
import { LanguageSection } from '@features/settings/LanguageSection';
import { SecuritySection } from '@features/settings/SecuritySection';
import { DataSection } from '@features/settings/DataSection';
import { DiagnosticsSection } from '@features/settings/DiagnosticsSection';
import { NotificationsSection } from '@features/settings/NotificationsSection';
import { WidgetSection } from '@features/settings/WidgetSection';

const SECTION_TITLES: Record<string, { title: string; subtitle: string }> = {
  appearance: {
    title: 'Appearance',
    subtitle: 'Customize the look and feel of Cova.',
  },
  language: {
    title: 'Language',
    subtitle: 'Set your preferred language and region.',
  },
  security: {
    title: 'Security',
    subtitle: 'Manage vault access, auto-lock and clipboard settings.',
  },
  data: {
    title: 'Backup & Export',
    subtitle: 'Manage your encrypted backups and exports.',
  },
  notifications: {
    title: 'Notifications',
    subtitle: 'Allow Cova to send notifications on this device.',
  },
  widget: {
    title: 'Home Screen Widget',
    subtitle: 'Choose what to show on your Android home screen.',
  },
};

if (import.meta.env.DEV) {
  SECTION_TITLES.diagnostics = {
    title: 'Diagnostics',
    subtitle: 'Persistence probe, build identity, and native storage inspection.',
  };
}

export function Settings() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeSection = useMemo(() => {
    const hash = location.hash.replace('#', '');
    return Object.prototype.hasOwnProperty.call(SECTION_TITLES, hash) ? hash : 'appearance';
  }, [location.hash]);

  // Scroll the active section into view when the hash changes
  useEffect(() => {
    const el = document.getElementById(activeSection);
    if (el && window.matchMedia('(min-width: 768px)').matches) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeSection]);

  const meta = SECTION_TITLES[activeSection];

  const header = (
    <>
      <div className="relative mb-4 md:hidden">
        <select
          aria-label="Settings section"
          className="input block appearance-none pl-4 pr-10"
          value={activeSection}
          onChange={(event) => navigate('/settings#' + event.target.value)}
        >
          {Object.entries(SECTION_TITLES).map(([id, section]) => (
            <option key={id} value={id}>{section.title}</option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          size={18}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-cova-text"
        />
      </div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-cova-text">{meta.title}</h1>
        <p className="text-sm text-cova-textMuted mt-1">{meta.subtitle}</p>
      </div>
    </>
  );

  return (
    <div className="flex-1 overflow-auto">
      <div className="p-4 sm:p-6 max-w-3xl mx-auto">
        {activeSection === 'data' ? <DataSection header={header} /> : header}
        {activeSection === 'appearance' && <AppearanceSection />}
        {activeSection === 'language' && <LanguageSection />}
        {activeSection === 'security' && <SecuritySection />}
        {import.meta.env.DEV && activeSection === 'diagnostics' && <DiagnosticsSection />}
        {activeSection === 'notifications' && <NotificationsSection />}
        {activeSection === 'widget' && <WidgetSection />}
      </div>
    </div>
  );
}
