/** Developer diagnostics for seeding test data and verifying it at rest after restart. */
import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Lock } from 'lucide-react';
import { Button } from '@components/ui/Button';
import { useUIStore } from '@store';
import { isVaultUnlocked } from '@lib/crypto/vaultStorage';
import {
  MODULE_LABELS,
  MODULE_ORDER,
  runPhaseA,
  runPhaseB,
  readModuleSnapshot,
  type ModuleSnapshot,
  type PhaseAResult,
  type PhaseBResult,
} from '@lib/diagnostics/modulePersistenceReport';

export function ModulePersistenceSection() {
  const { addToast } = useUIStore();
  const unlocked = isVaultUnlocked();

  const [running, setRunning] = useState<'A' | 'B' | null>(null);
  const [phaseA, setPhaseA] = useState<PhaseAResult | null>(null);
  const [phaseB, setPhaseB] = useState<PhaseBResult | null>(null);
  const [snapshot, setSnapshot] = useState<ModuleSnapshot | null>(null);

  useEffect(() => {
    if (running !== null) return;
    let active = true;
    void readModuleSnapshot().then((next) => {
      if (active) setSnapshot(next);
    });
    return () => {
      active = false;
    };
  }, [running]);

  const runA = async () => {
    setRunning('A');
    try {
      const result = await runPhaseA();
      setPhaseA(result);
      addToast(
        result.errors.length === 0
          ? `Phase A: seeded ${result.created.length} test items and logged out`
          : `Phase A: ${result.errors.length} module(s) failed to seed — see details`,
        result.errors.length === 0 ? 'success' : 'error',
      );
    } catch (err) {
      addToast(`Phase A error: ${String(err)}`, 'error');
    } finally {
      setRunning(null);
    }
  };

  const runB = async () => {
    setRunning('B');
    try {
      const result = await runPhaseB();
      setPhaseB(result);
      addToast(
        result.allIntact
          ? 'Phase B: every store blob survived the restart intact'
          : 'Phase B: native storage CHANGED after the restart — see rows',
        result.allIntact ? 'success' : 'error',
      );
    } catch (err) {
      addToast(`Phase B error: ${String(err)}`, 'error');
    } finally {
      setRunning(null);
    }
  };

  return (
    <>
      {/* Phase A — seed one item per module, then logout */}
      <div className="card mb-4 overflow-hidden">
        <div className="px-5 py-4 border-b border-cova-border flex items-center gap-2">
          <Activity className="w-4 h-4 text-cova-textMuted" />
          <h2 className="text-sm font-semibold text-cova-text">
            Phase A — Create 1 test item per module + Logout
          </h2>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-xs text-cova-textMuted leading-relaxed">
            Creates exactly one tagged test item in every module through the real store actions —
            Credentials, Notes, Tasks (+scheduled task for Calendar), PeraLog starting balance +
            record, Savings goal, Folders, Favorites — then flushes every write to native storage,
            records present/size/hash for each store key, and performs the real logout (flush →
            clear in-memory key → re-arm persistence gates). Nothing is purged.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void runA()} disabled={running !== null || !unlocked}>
              {running === 'A' ? 'Running…' : 'Run Phase A — Seed + Logout'}
            </Button>
            {!unlocked && (
              <span className="text-xs text-amber-400 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Vault is locked — unlock first.
              </span>
            )}
          </div>

          {phaseA && (
            <div className="mt-2 space-y-2">
              <p className="text-xs cova-mono text-cova-text">
                marker token: {phaseA.token} · items created: {phaseA.created.length}
              </p>
              {phaseA.errors.length > 0 && (
                <ul className="text-[11px] text-red-400 space-y-0.5">
                  {phaseA.errors.map((e, i) => (
                    <li key={i}> {e}</li>
                  ))}
                </ul>
              )}
              {phaseA.missingKeys.length > 0 ? (
                <p className="text-[11px] text-red-400">
                   store keys NOT written to native storage: {phaseA.missingKeys.join(', ')}
                </p>
              ) : (
                <p className="text-[11px] text-emerald-400">✓ all five main store keys present in native storage</p>
              )}
              {phaseA.zeroCountModules.length > 0 && (
                <p className="text-[11px] text-amber-400">
                  ⚠ modules with zero live items after seeding: {phaseA.zeroCountModules.join(', ')}
                </p>
              )}
              <div className="text-[11px] text-cova-textMuted space-y-0.5">
                {MODULE_ORDER.map((m) => (
                  <p key={m} className="cova-mono">
                    {MODULE_LABELS[m]}: live {phaseA.liveCounts[m] ?? 0} · tagged{' '}
                    {phaseA.tokenHits[m] ?? 0}
                  </p>
                ))}
              </div>
            </div>
          )}

          {unlocked && phaseA && (
            <p className="text-[11px] text-amber-400">
              Phase A ends logged-out (this mirrors the real logout). Now COMPLETELY close the app
              (swipe it away from Recents), reopen it, and run Phase B BEFORE unlocking.
            </p>
          )}
        </div>
      </div>

      {/* Phase B — after restart, raw native metadata only, still locked */}
      <div className="card mb-4 overflow-hidden">
        <div className="px-5 py-4 border-b border-cova-border flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-cova-textMuted" />
          <h2 className="text-sm font-semibold text-cova-text">
            Phase B — After restart, BEFORE unlock (raw native metadata only)
          </h2>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-xs text-cova-textMuted leading-relaxed">
            Reads <span className="cova-mono text-cova-text">Capacitor Preferences</span> only — no
            decryption and no store access — so a locked-vault rehydration problem cannot hide
            whether the bytes survived. Compares present / size / hash against the Phase A snapshot.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void runB()} disabled={running !== null}>
              {running === 'B' ? 'Running…' : 'Run Phase B — Verify at rest'}
            </Button>
            {!snapshot && (
              <span className="text-xs text-amber-400">
                No Phase A snapshot found — run Phase A first.
              </span>
            )}
            {unlocked && snapshot && (
              <span className="text-xs text-cova-textMuted">
                (Vault is unlocked — for a true at-rest check, run this right after reopening.)
              </span>
            )}
          </div>

          {snapshot && !phaseB && (
            <p className="text-[11px] cova-textMuted text-cova-textMuted cova-mono">
              snapshot from {snapshot.ts} · build {snapshot.build} · platform{' '}
              {snapshot.native ? 'native' : 'web'} · token {snapshot.token}
            </p>
          )}

          {phaseB && (
            <div className="space-y-2">
              <p className={`text-xs font-semibold ${phaseB.allIntact ? 'text-emerald-400' : 'text-red-400'}`}>
                {phaseB.allIntact
                  ? 'ALL STORE BLOBS INTACT — every byte that Phase A wrote is still on disk.'
                  : `${phaseB.missing.length} missing · ${phaseB.changed.length} changed after restart`}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-cova-textMuted text-left">
                      <th className="py-1.5 pr-3 font-medium">Key</th>
                      <th className="py-1.5 pr-3 font-medium">Change</th>
                      <th className="py-1.5 pr-3 font-medium">Size</th>
                      <th className="py-1.5 font-medium">Hash</th>
                    </tr>
                  </thead>
                  <tbody>
                    {phaseB.rows.map((row) => (
                      <tr key={row.key} className="border-t border-cova-border/50">
                        <td className="py-1.5 pr-3 cova-mono text-cova-text break-all">{row.key}</td>
                        <td
                          className={`py-1.5 pr-3 ${
                            row.change === 'intact' ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {row.change}
                        </td>
                        <td className="py-1.5 pr-3 cova-textMuted text-cova-textMuted">
                          {row.sizeBefore} → {row.sizeAfter}
                        </td>
                        <td className="py-1.5 cova-mono text-[10px] text-cova-textMuted">
                          {row.hashBefore || '—'} → {row.hashAfter || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={`text-[11px] ${phaseB.authIntact ? 'text-emerald-400' : 'text-red-400'}`}>
                auth hash present while locked: {phaseB.authIntact ? 'yes ✓' : 'no ✗'}
              </p>
              <p className="text-[11px] text-amber-400">
                Unlock the vault and check the test items in each module.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}