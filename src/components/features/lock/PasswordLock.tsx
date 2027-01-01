import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, FolderSearch, LayoutGrid, Loader2 } from 'lucide-react';
import { canRestoreFresh } from '@lib/crypto/restoreBackup';
import { getBuildInfo } from '@lib/buildInfo';
import CovaLogo from '@/assets/image/CovaLogo.png';

const BUILD = getBuildInfo();
const PASSWORD_INPUT_ID = 'unlock-entry';
const PASSWORD_ERROR_ID = 'cova-lock-password-error';

interface PasswordLockProps {
  password: string;
  firstTime: boolean;
  restored: boolean;
  isSubmitting: boolean;
  visibleError: string;
  handlePasswordChange: (value: string) => void;
  handleSubmit: (event: React.FormEvent) => void;
  handleForgotPassword: () => void;
  onUsePin?: () => void;
}

export function PasswordLock({
  password, firstTime, restored, isSubmitting, visibleError,
  handlePasswordChange, handleSubmit, handleForgotPassword, onUsePin,
}: PasswordLockProps) {
  const [showPassword, setShowPassword] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const hasError = Boolean(visibleError);

  useEffect(() => {
    if (visibleError && !isSubmitting) inputRef.current?.focus();
  }, [visibleError, isSubmitting]);

  return (
    <div className="min-h-screen flex flex-col cova-vault-bg text-cova-text">
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md">
          <div className="text-center mb-6">
            <img
              src={CovaLogo}
              alt="Cova"
              className="inline-block h-12 sm:h-14 w-auto mb-5 select-none"
              draggable={false}
            />
            <p className="mt-2 text-[13px] sm:text-sm text-cova-textMuted max-w-sm mx-auto leading-relaxed">
              Coded for privacy. Your credentials remain encrypted, local, and fully under your control.
            </p>
            {restored && <p role="status" className="mt-3 text-sm text-cova-success">Backup restored. Unlock to continue.</p>}
          </div>

          <div className="relative cova-vault-frame cova-corner-brackets rounded-lg p-6 sm:p-7">
            <span className="cova-cb-bl" aria-hidden="true" />
            <span className="cova-cb-br" aria-hidden="true" />

            <form
              noValidate
              onSubmit={handleSubmit}
              aria-label="Unlock vault"
            >
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor={PASSWORD_INPUT_ID}
                  className="block text-[11px] cova-mono uppercase tracking-[0.2em] text-cova-textMuted"
                >
                  Master Password
                </label>
                <span className="text-[10px] cova-mono uppercase tracking-[0.15em] text-cova-textMuted/70">
                  required
                </span>
              </div>

              <div className="relative">
                <input
                  ref={inputRef}
                  id={PASSWORD_INPUT_ID}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={password}
                  onChange={(e) => handlePasswordChange(e.target.value)}
                  placeholder={firstTime ? 'CHANGEME' : 'Enter master password'}
                  disabled={isSubmitting}
                  aria-invalid={hasError || undefined}
                  aria-describedby={hasError ? PASSWORD_ERROR_ID : undefined}
                  aria-label="Master password"
                  className={
                    'w-full pl-3 pr-10 py-2.5 text-sm bg-transparent border rounded-md text-cova-text placeholder-cova-textMuted/60 focus:outline-none focus:ring-1 transition-colors ' +
                    (hasError
                      ? 'border-cova-danger focus:border-cova-danger focus:ring-cova-danger '
                      : 'border-white/15 hover:border-white/25 focus:border-white/50 focus:ring-white/30 ') +
                    (isSubmitting ? 'opacity-60 cursor-not-allowed ' : '')
                  }
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isSubmitting}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-cova-textMuted hover:text-cova-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div
                id={PASSWORD_ERROR_ID}
                role={hasError ? 'alert' : undefined}
                aria-live="polite"
                className={
                  'flex items-center gap-1.5 mt-2 text-[11px] cova-mono uppercase tracking-[0.08em] text-cova-danger transition-opacity ' +
                  (hasError ? 'opacity-100' : 'opacity-0 pointer-events-none h-0 mt-0')
                }
              >
                {hasError && (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                    <span>! {visibleError}</span>
                  </>
                )}
              </div>

              {firstTime && (
                <div className="mt-5 flex items-start gap-3 p-3 border border-white/10 bg-white/[0.02] rounded-md">
                  <div className="w-5 h-5 flex-shrink-0 mt-0.5 border border-white/30 rounded-sm flex items-center justify-center">
                    <span className="text-[10px] cova-mono text-cova-textMuted">i</span>
                  </div>
                  <div>
                    <p className="text-[12px] cova-mono uppercase tracking-[0.08em] text-cova-text">
                      First-time access password <span className="text-cova-text font-semibold">&ldquo;CHANGEME&rdquo;</span>
                    </p>
                    <p className="text-[11px] text-cova-textMuted mt-1 leading-relaxed">
                      Choose your own master password on the next screen.
                    </p>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting || undefined}
                className={
                  'mt-6 w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-md text-white cova-gradient-bg ' +
                  'shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_8px_24px_-8px_rgba(139,92,246,0.5)] ' +
                  'hover:brightness-110 active:brightness-95 transition ' +
                  'disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:brightness-100'
                }
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span className="cova-mono uppercase tracking-[0.15em] text-[12px]">
                      Unlocking…
                    </span>
                  </>
                ) : (
                  <span className="cova-mono uppercase tracking-[0.15em] text-[12px]">
                    Unlock Vault
                  </span>
                )}
              </button>

              {firstTime && canRestoreFresh() && (
                <button type="button" disabled={isSubmitting} onClick={() => navigate('/restore')}
                  className="btn mt-3 min-h-12 w-full gap-2 rounded-md border border-cova-border bg-cova-surface text-sm font-medium text-cova-text hover:bg-cova-surfaceHover">
                  <FolderSearch size={18} aria-hidden="true" /> Find existing backup
                </button>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 min-[360px]:gap-x-5">
                {onUsePin && (
                  <button
                    type="button"
                    className={
                      'btn cova-mono min-h-12 rounded-md border border-cova-primaryHover bg-cova-primaryLight px-2 min-[360px]:px-3 ' +
                      'text-xs font-semibold uppercase tracking-[0.08em] text-cova-text ' +
                      'enabled:hover:brightness-125 enabled:active:brightness-90 motion-reduce:transition-none'
                    }
                    onClick={onUsePin}
                    disabled={isSubmitting}
                  >
                    <LayoutGrid size={16} aria-hidden="true" />
                    Use PIN
                  </button>
                )}
                <button
                  type="button"
                  className="text-[11px] cova-mono uppercase tracking-[0.1em] text-cova-textMuted hover:text-cova-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={handleForgotPassword}
                  disabled={isSubmitting}
                >
                  Forgot password?
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      <footer
        role="contentinfo"
        className="border-t border-white/5 bg-black/40 backdrop-blur-sm"
      >
        <div className="px-4 sm:px-8 py-3.5 text-center select-none">
          <p className="text-[11px] sm:text-[12px] cova-mono text-cova-textMuted">
            <span className="text-cova-text font-semibold">[ SYSTEM_STATUS: LOCKED ]</span>
            <span className="mx-2 text-white/20">│</span>
            <span className="tracking-[0.05em]">AES-256 · Local-only · No cloud sync</span>
            <span aria-hidden="true" className="cova-cursor text-cova-text" />
          </p>
          <p className="mt-1.5 text-[10px] sm:text-[11px] cova-mono uppercase tracking-[0.18em] text-cova-textMuted/70">
            Hand-coded for privacy
          </p>
          <p className="mt-1 text-[9px] sm:text-[10px] cova-mono text-cova-textMuted/50">
            v{BUILD.version} · build {BUILD.buildNumber} · {BUILD.commitShort} · {BUILD.buildTime}
          </p>
          {import.meta.env.DEV && <div className="mt-2">
            <button
              type="button"
              className="text-[10px] cova-mono uppercase tracking-[0.1em] text-cova-textMuted/70 hover:text-cova-text transition-colors"
              disabled={isSubmitting}
              onClick={() => navigate('/diagnostics')}
            >
              Diagnostics
            </button>
          </div>}
        </div>
      </footer>
    </div>
  );
}
