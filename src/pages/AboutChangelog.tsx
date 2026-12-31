import { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, ExternalLink } from 'lucide-react';
import { AboutSubHeader, AboutSubLayout } from '@components/features/about/AboutShared';
import { getBuildInfo } from '@lib/buildInfo';
import { fetchLatestRelease, normalizeVersion, type ReleaseInfo } from '@lib/about/releases';

type ChangelogState = { status: 'loading' | 'ready' | 'error'; release: ReleaseInfo | null };

/**
 * Local release notes for the *installed* build. Sourced only from facts
 * verifiable in this repository (README features + package manifest):
 * no invented features, ever.
 */
function LocalNotes({ version }: { version: string }) {
  const normalized = normalizeVersion(version);
  return (
    <article className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-cova-text">v{normalized}</h2>
        <span className="text-xs px-2 py-0.5 rounded-full bg-cova-primaryLight text-cova-primary border border-cova-primary/40">
          Installed
        </span>
      </div>
      <ul className="mt-3 space-y-1.5 text-sm text-cova-textSecondary list-disc pl-5">
        <li>Secure local vault: credentials, notes, tasks, wallet, and savings in one place.</li>
        <li>Dashboard with a unified activity feed across all modules.</li>
        <li>Password Generator with a strength meter.</li>
        <li>Calendar &amp; Schedule view for tasks and due items.</li>
        <li>Folders, Favorites, and a chronological Activity Log.</li>
        <li>Master-password lock screen with AES-256 encrypted on-device storage.</li>
      </ul>
    </article>
  );
}

function GithubNotes({ release }: { release: ReleaseInfo }) {
  return (
    <article className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 break-words text-base font-semibold text-cova-text">
          {release.name || release.tagName || 'Latest release'}
        </h2>
        <span className="text-xs px-2 py-0.5 rounded-full bg-cova-successLight text-cova-success border border-cova-success/40">
          Published
        </span>
      </div>
      {release.publishedAt && (
        <p className="text-xs text-cova-textMuted mt-1">
          {new Date(release.publishedAt).toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })}
        </p>
      )}
      {release.body ? (
        <p className="mt-3 text-sm text-cova-textSecondary whitespace-pre-line break-words">{release.body}</p>
      ) : (
        <p className="mt-3 text-sm text-cova-textMuted">No release notes were published for this version.</p>
      )}
      <a
        href={release.htmlUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex items-center gap-1.5 text-sm text-cova-primary hover:text-cova-primaryHover transition-colors min-h-[44px]"
      >
        <ExternalLink className="w-4 h-4" aria-hidden="true" />
        View release on GitHub
      </a>
    </article>
  );
}

export function AboutChangelog() {
  const [state, setState] = useState<ChangelogState>({ status: 'loading', release: null });
  const build = getBuildInfo();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const release = await fetchLatestRelease(build.channel);
        if (!cancelled) setState({ status: 'ready', release });
      } catch {
        if (!cancelled) setState({ status: 'error', release: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [build.channel]);

  return (
    <AboutSubLayout>
      <AboutSubHeader
        icon={Sparkles}
        title="What's new"
        subtitle={build.channel === 'beta' ? 'Beta release notes' : 'Stable release notes'}
      />
      {state.status === 'loading' && (
        <div className="card p-8 flex flex-col items-center gap-3 text-cova-textMuted">
          <RefreshCw className="w-6 h-6 animate-spin" aria-hidden="true" />
          <p className="text-sm">Loading release notes…</p>
        </div>
      )}
      {state.status !== 'loading' && (
        <div className="space-y-4">
          {state.release ? (
            <GithubNotes release={state.release} />
          ) : (
            <p role="status" className="card p-5 text-sm text-cova-textSecondary">
              {state.status === 'error'
                ? 'Could not load release notes from GitHub. Showing your installed version.'
                : `No compatible ${build.channel} releases yet. Showing your installed version.`}
            </p>
          )}
          <LocalNotes version={build.version} />
        </div>
      )}
    </AboutSubLayout>
  );
}
