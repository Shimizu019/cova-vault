import { Scale } from 'lucide-react';
import { AboutSubHeader, AboutSubLayout } from '@components/features/about/AboutShared';
import { APP_LICENSE, RUNTIME_LICENSES, TOOLING_LICENSES, type LicenseEntry } from '@lib/data/licenses';

function LicenseGroup({ title, subtitle, entries }: { title: string; subtitle: string; entries: LicenseEntry[] }) {
  return (
    <section aria-label={title}>
      <h2 className="text-sm font-semibold text-cova-textMuted uppercase tracking-wider mb-3">{title}</h2>
      <p className="text-xs text-cova-textMuted mb-3">{subtitle}</p>
      <div className="card overflow-hidden">
        <ul className="divide-y divide-cova-border">
          {entries.map((entry) => (
            <li key={entry.name} className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-cova-text truncate">{entry.name}</p>
                <p className="text-xs text-cova-textMuted mt-0.5">v{entry.version}</p>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-full bg-cova-surface border border-cova-border text-cova-textSecondary whitespace-nowrap flex-shrink-0">
                {entry.license}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function AboutLicenses() {
  return (
    <AboutSubLayout>
      <AboutSubHeader
        icon={Scale}
        title="Open source licenses"
        subtitle="Third-party software used by Cova Vault"
      />
      <div className="card p-5 mb-6">
        <p className="text-sm text-cova-textSecondary">
          Cova Vault&apos;s own license:{' '}
          <span className="font-semibold text-cova-text">{APP_LICENSE}</span>. The
          libraries below are bundled with the app; each remains under its own license
          (see each package&apos;s files in node_modules for the full text).
        </p>
      </div>
      <div className="space-y-8">
        <LicenseGroup
          title="Runtime"
          subtitle="Libraries shipped inside the app"
          entries={RUNTIME_LICENSES}
        />
        <LicenseGroup
          title="Build & development tooling"
          subtitle="Used to build, test, and lint the app"
          entries={TOOLING_LICENSES}
        />
      </div>
    </AboutSubLayout>
  );
}
