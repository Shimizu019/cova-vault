import { useState } from 'react';
import { Smartphone, Info } from 'lucide-react';
import { Toggle } from '@components/ui/Toggle';
import { Button } from '@components/ui/Button';
import { useSettingsStore, useUIStore } from '@store';
import { Capacitor } from '@capacitor/core';
import { publishWidgetSnapshot, clearWidgetSnapshot, startWidgetSync } from '@lib/export/widgetSnapshot';

export function WidgetSection() {
  const { settings, updateSettings } = useSettingsStore();
  const { addToast } = useUIStore();
  const [busy, setBusy] = useState(false);
  const isNative = Capacitor.isNativePlatform();

  const handleToggle = async (enabled: boolean) => {
    setBusy(true);
    updateSettings({ widgetEnabled: enabled });
    try {
      if (enabled) {
        startWidgetSync();
        await publishWidgetSnapshot();
        addToast('Widget enabled. Long-press your home screen → Widgets → Cova Vault to place it.', 'success');
      } else {
        await clearWidgetSnapshot();
        addToast('Widget turned off. Your data stays in Cova — nothing was deleted.', 'info');
      }
    } catch {
      updateSettings({ widgetEnabled: settings.widgetEnabled });
      addToast('Could not update the home-screen widget. Try again after unlocking.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="widget" className="card mb-4 overflow-hidden">
      <div className="px-5 py-4 border-b border-cova-border flex items-center gap-2">
        <Smartphone className="w-4 h-4 text-cova-textMuted" />
        <h2 className="text-sm font-semibold text-cova-text">Home Screen Widget</h2>
      </div>
      <div className="p-5 space-y-4">
        <Toggle
          checked={settings.widgetEnabled ?? false}
          onChange={handleToggle}
          label="Show wallet, tasks & savings on home screen"
          description={
            isNative
              ? 'Place the Cova Vault widget after enabling'
              : 'Available on Android after install'
          }
          disabled={busy || !isNative}
        />

        <div className="flex items-start gap-2 text-sm text-cova-textMuted">
          <Info className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <p>
            The widget shows your wallet balance, open tasks (with the next one) and savings
            progress — updated while Cova is unlocked. It never shows passwords or notes.
            To add it: long-press your home screen → Widgets → Cova Vault.
          </p>
        </div>

        {isNative && (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-cova-text">Refresh widget now</p>
              <p className="text-xs text-cova-textMuted mt-0.5">Push the latest totals to the home screen</p>
            </div>
            <Button variant="secondary" onClick={() => void handleToggle(true)} disabled={busy || !settings.widgetEnabled}>
              Refresh
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
