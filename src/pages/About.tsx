import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  RefreshCw, Sparkles, Scale, ShieldCheck, ChevronRight,
  CircleCheck, CircleAlert, ExternalLink, Globe,
} from 'lucide-react';
import { useUIStore } from '@store';
import { getBuildInfo } from '@lib/buildInfo';
import { APP_NAME } from '@lib/appName';
import { compareVersions, fetchLatestRelease, isReleaseBuild, type ReleaseInfo } from '@lib/about/releases';
import CovaLogo from '@/assets/image/CovaLogo.png';

type UpdateCheck =
  | { status: 'idle' | 'checking' | 'uptodate' | 'empty' | 'error' }
  | { status: 'available'; release: ReleaseInfo };

const GITHUB_PROFILE = 'https://github.com/Shimizu019';
const DISCORD_URL = 'https://discord.com/channels/@me';
const INSTAGRAM_URL = 'https://www.instagram.com/yusuzukii21';

function formatBuildDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const mo = d.getMonth() + 1;
  const day = d.getDate();
  const yr = String(d.getFullYear()).slice(2);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${mo}/${day}/${yr} ${h}:${m} ${suffix}`;
}

function AboutRow(props: { to: string; icon: typeof Sparkles; title: string; subtitle: string }) {
  const { to, icon: Icon, title, subtitle } = props;
  return (
    <Link
      to={to}
      className="w-full flex items-center gap-3 px-5 py-3 hover:bg-cova-surfaceHover active:bg-cova-surfaceHover transition-colors min-h-[60px] text-left"
    >
      <div className="w-9 h-9 rounded-xl bg-cova-primaryLight border border-cova-primary/30 flex items-center justify-center flex-shrink-0">
        <Icon className="w-4 h-4 text-cova-primary" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-cova-text">{title}</p>
        <p className="text-xs text-cova-textMuted truncate">{subtitle}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-cova-textMuted flex-shrink-0" aria-hidden="true" />
    </Link>
  );
}

function GithubMark(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.72-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.35.77 1.05.77 2.12 0 1.53-.01 2.76-.01 3.14 0 .3.2.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}


function InstaMark(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function DiscordMark(props: { className?: string }) {
  return (
    <svg className={props.className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M19.6 5.09A16.06 16.06 0 0 0 15.65 3.9l-.18.36a11.2 11.2 0 0 1 2.74 1.36 14.7 14.7 0 0 0-12.42 0A11.2 11.2 0 0 1 8.53 4.26L8.35 3.9a16.06 16.06 0 0 0-3.95 1.19C1.6 9.1 1.03 13.01 1.32 16.85A16.1 16.1 0 0 0 6.2 19.7l.39-.63a10.3 10.3 0 0 1-1.74-.83l.41-.3a11.4 11.4 0 0 0 9.48 0l.41.3c-.56.34-1.14.62-1.74.83l.39.63a16.1 16.1 0 0 0 4.88-2.85c.34-4.45-.58-8.31-2.08-11.76ZM8.63 14.5c-1 0-1.82-.9-1.82-2s.8-2 1.82-2 1.84.9 1.82 2c0 1.1-.8 2-1.82 2Zm6.74 0c-1 0-1.82-.9-1.82-2s.8-2 1.82-2 1.84.9 1.82 2c0 1.1-.8 2-1.82 2Z" />
    </svg>
  );
}

function SocialButton(props: { label: string; href?: string; onPress?: () => void; children: ReactNode }) {
  const cls =
    'w-12 h-12 rounded-full bg-cova-surface border border-cova-sidebarBorder flex items-center justify-center ' +
    'text-cova-textSecondary hover:text-cova-text hover:bg-cova-surfaceHover hover:border-cova-borderStrong ' +
    'active:scale-95 transition-all min-w-[48px] min-h-[48px]';
  if (props.href) {
    return (
      <a href={props.href} target="_blank" rel="noopener noreferrer" className={cls} aria-label={props.label} title={props.label}>
        {props.children}
      </a>
    );
  }
  return (
    <button type="button" onClick={props.onPress} className={cls} aria-label={props.label} title={props.label}>
      {props.children}
    </button>
  );
}

export function About() {
  const build = getBuildInfo();
  const { addToast } = useUIStore();
  const [update, setUpdate] = useState<UpdateCheck>({ status: 'idle' });
  const local = !isReleaseBuild(build);
  const checking = update.status === 'checking';

  async function checkForUpdates() {
    if (checking) return;
    setUpdate({ status: 'checking' });
    try {
      const release = await fetchLatestRelease(build.channel);
      if (!release) {
        setUpdate({ status: 'empty' });
      } else if (local || compareVersions(release.tagName, build.version) > 0) {
        setUpdate({ status: 'available', release });
      } else {
        setUpdate({ status: 'uptodate' });
      }
    } catch {
      setUpdate({ status: 'error' });
    }
  }

  function updateMessage(): string {
    if (checking) return 'Checking for updates...';
    if (update.status === 'uptodate') return 'You are up to date';
    if (update.status === 'empty') return `No compatible ${build.channel} releases yet`;
    if (update.status === 'error') return 'Unable to check for updates. Tap to retry.';
    if (update.status === 'available') {
      return `${local ? 'Latest release' : 'Update available'} · ${update.release.tagName}`;
    }
    return `Check GitHub for ${build.channel} releases`;
  }

  function updateIcon() {
    if (update.status === 'uptodate' || update.status === 'available') {
      return <CircleCheck className="w-4 h-4 text-cova-success" aria-hidden="true" />;
    }
    if (update.status === 'error') {
      return <CircleAlert className="w-4 h-4 text-cova-warning" aria-hidden="true" />;
    }
    return (
      <RefreshCw className={checking ? 'w-4 h-4 text-cova-primary animate-spin' : 'w-4 h-4 text-cova-primary'} aria-hidden="true" />
    );
  }

  const channel = build.channel === 'beta' ? 'Beta' : 'Stable';
  const builtAt = build.buildTime && build.buildTime !== 'unknown' ? ` (${formatBuildDate(build.buildTime)})` : '';
  const versionLine = `${local ? 'Local ' : ''}v${build.version}${builtAt}`;
  const versionSubline = `${channel} channel · Build ${build.buildNumber}${local ? ` · ${build.commitShort}` : ''}`;

  function websiteSoon() {
    addToast('Cova Vault website — Coming Soon', 'info');
  }

  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pb-12">
        {/* Hero */}
        <div className="pt-7 pb-5 flex flex-col items-center text-center">
          <img
            src={CovaLogo}
            alt={`${APP_NAME} logo`}
            className="w-28 h-28 rounded-3xl object-contain shadow-lg"
          />
          <h1 className="mt-4 text-xl font-bold text-cova-text flex items-center gap-2">
            About
          </h1>
          <p className="mt-1 text-sm text-cova-textMuted">
            Your secure local vault
          </p>
        </div>

        <div className="border-t border-cova-border" />

        {/* Version block */}
        <div className="px-5 pt-6 pb-1">
          <p className="text-sm font-semibold text-cova-text">Version</p>
          <p className="mt-1 text-md font-semibold text-cova-text">{versionLine}</p>
          <p className="mt-0.5 text-[11px] text-cova-textMuted">
            {versionSubline}
          </p>
        </div>

        {/* Update checker */}
        <div className="card overflow-hidden mt-5">
          <button
            type="button"
            onClick={() => void checkForUpdates()}
            disabled={checking}
            className="w-full flex items-center gap-3 px-5 py-3 hover:bg-cova-surfaceHover active:bg-cova-surfaceHover transition-colors min-h-[60px] text-left disabled:opacity-70"
          >
            <div className="w-9 h-9 rounded-xl bg-cova-primaryLight border border-cova-primary/30 flex items-center justify-center flex-shrink-0">
              {updateIcon()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-cova-text">Check for updates</p>
              <p aria-live="polite" className="text-xs text-cova-textMuted break-words">{updateMessage()}</p>
            </div>
            {checking ? (
              <RefreshCw className="w-4 h-4 text-cova-textMuted animate-spin flex-shrink-0" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4 text-cova-textMuted flex-shrink-0" aria-hidden="true" />
            )}
          </button>
          {update.status === 'available' && (
            <div className="px-5 pb-4">
              <a
                href={update.release.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-cova-primary hover:text-cova-primaryHover transition-colors min-h-[44px]"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                View release on GitHub
              </a>
            </div>
          )}
        </div>

        {/* Info rows */}
        <div className="card overflow-hidden mt-5 divide-y divide-cova-border">
          <AboutRow to="/about/whats-new" icon={Sparkles} title="What's new" subtitle="Release notes and changelog" />
          <AboutRow to="/about/licenses" icon={Scale} title="Open source licenses" subtitle="Third-party software used by Cova Vault" />
          <AboutRow to="/about/privacy" icon={ShieldCheck} title="Privacy policy" subtitle="How your data is stored and protected" />
        </div>

        {/* Social row */}
        <div className="mt-10 flex items-center justify-center gap-4">
          <SocialButton label="Cova Vault website (coming soon)" onPress={websiteSoon}>
            <Globe className="w-5 h-5" aria-hidden="true" />
          </SocialButton>
          <SocialButton label="Cova Vault on Discord" href={DISCORD_URL}>
            <DiscordMark className="w-5 h-5" />
          </SocialButton>
          <SocialButton label="Cova Vault on Instagram" href={INSTAGRAM_URL}>
            <InstaMark className="w-5 h-5" />
          </SocialButton>
          <SocialButton label="Cova Vault on GitHub" href={GITHUB_PROFILE}>
            <GithubMark className="w-5 h-5" />
          </SocialButton>
        </div>
        <p className="mt-5 text-center text-xs text-cova-textMuted">
          {APP_NAME} &middot; v{build.version}
        </p>
      </div>
    </div>
  );
}
