import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  CalendarDays, ChartNoAxesCombined, Check, CircleCheck, Clock, LayoutGrid,
  Plus, RefreshCw, Smartphone, Wallet, type LucideIcon,
} from 'lucide-react';
import { APP_NAME } from '@lib/appName';
import { Toggle } from '@components/ui/Toggle';
import { Button } from '@components/ui/Button';
import { useSettingsStore, useUIStore } from '@store';
import { pendingStoreWrite } from '@lib/crypto/encryptedStorage';
import { CovaWidget, clearWidgetSnapshot, defaultWidgetView, publishWidgetSnapshot, type WidgetOptions } from '@lib/export/widgetSnapshot';
import type { AppSettings, WidgetView } from '@lib/types';

const choices: Record<WidgetView, { label: string; detail: string; icon: LucideIcon }> = {
  wallet: { label: 'Wallet', detail: 'Your name, wallet cards and balances', icon: Wallet },
  tracker: { label: 'Wallet Tracker', detail: 'Daily and monthly spending', icon: ChartNoAxesCombined },
  tasks: { label: 'Tasks', detail: 'Open tasks and due dates', icon: CircleCheck },
  schedule: { label: 'Schedule', detail: 'Upcoming tasks and reminders', icon: Clock },
  calendar: { label: 'Calendar', detail: 'Month with marked dates', icon: CalendarDays },
  overview: { label: 'Overview', detail: 'Balance, next task and savings', icon: LayoutGrid },
};

const android = Capacitor.getPlatform() === 'android';

export function WidgetSection() {
  const { settings, updateSettings } = useSettingsStore();
  const addToast = useUIStore(s => s.addToast);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState<WidgetOptions>({ ids: [], canPin: false });
  const [target, setTarget] = useState<number>();
  const { ids, canPin } = options;
  const activeId = target && ids.includes(target) ? target : ids[0];
  const enabled = !!settings.widgetEnabled;
  const view = defaultWidgetView(settings);
  const selected = settings.widgetViews?.[activeId] ?? view;

  useEffect(() => {
    if (!android) return;
    let mounted = true;
    let request = 0;
    let previous: number[] | undefined;
    async function load() {
      const current = ++request;
      try {
        const result = await CovaWidget.getWidgets();
        if (!mounted || current !== request) return;
        const known = previous;
        const added = known && result.ids.find(id => !known.includes(id));
        previous = result.ids;
        setOptions(result);
        if (added === undefined) return;
        setTarget(added);
        // The launcher can confirm a pin without hiding the WebView. Publish
        // only after the new ID exists, using the current lock and opt-in state.
        await publishWidgetSnapshot();
      } catch {
        if (!mounted || current !== request) return;
        addToast('Could not load your widgets. Refresh widgets or reopen Settings to retry.', 'error');
      }
    }
    void load();
    const subscription = CovaWidget.addListener('widgetsResumed', load);
    return () => {
      mounted = false;
      void subscription.then(listener => listener.remove());
    };
  }, [addToast]);

  async function apply(turnOn: boolean, next: WidgetView) {
    if (busy) return;
    setBusy(true);
    const previous = {
      widgetEnabled: enabled, widgetView: settings.widgetView, widgetViews: settings.widgetViews,
    };
    // The first instance also sets the default for any newly placed widgets.
    const changes: Partial<AppSettings> = {
      widgetEnabled: turnOn,
      widgetView: activeId === ids[0] ? next : view,
      widgetViews: Object.fromEntries(ids.map(id => [id, id === activeId ? next : settings.widgetViews?.[id] ?? view])),
    };
    try {
      updateSettings(changes);
      await pendingStoreWrite('cova-settings-store');
      if (turnOn) await publishWidgetSnapshot();
      else if (enabled) await clearWidgetSnapshot();
      if (turnOn !== enabled) addToast(turnOn ? 'Widgets enabled.' : 'Widget data cleared.', 'success');
    } catch {
      updateSettings(previous);
      addToast('Could not save widget changes. Unlock Cova and try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function action(pin: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      if (pin) await CovaWidget.pinWidget();
      else {
        await publishWidgetSnapshot();
        addToast('Widgets refreshed.', 'success');
      }
    } catch {
      addToast(pin ? `Long-press your home screen and choose Widgets → ${APP_NAME}.` : 'Could not refresh widgets. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="widget" className="space-y-4">
      <div className="card p-4 space-y-2">
        <Toggle checked={enabled} onChange={on => void apply(on, selected)}
          label="Show on home screen" disabled={busy || !android} />
        <p className="text-xs text-cova-textSecondary leading-relaxed">
          {android ? 'Selected details stay visible when Cova locks. Unlock to update them. Turning this off clears all widgets.'
            : `Install ${APP_NAME} on Android to use widgets.`}
        </p>
      </div>

      <fieldset className="card overflow-hidden min-w-0" disabled={!android || busy}>
        <legend className="sr-only">Widget view</legend>
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <span className="flex items-center gap-2 font-semibold text-sm text-cova-text shrink-0">
            <Smartphone size={16} aria-hidden="true" />Widget view
          </span>
          {ids.length > 1 && (
            <select aria-label="Choose a widget" className="input w-auto min-w-0 max-w-[60%] text-sm" value={activeId}
              onChange={event => setTarget(Number(event.target.value))}>
              {ids.map((id, index) => (
                <option key={id} value={id}>{index + 1} · {choices[settings.widgetViews?.[id] ?? view].label}</option>
              ))}
            </select>
          )}
        </div>
        {(Object.keys(choices) as WidgetView[]).map(key => {
          const { label, detail, icon: Icon } = choices[key];
          const active = key === selected;
          return (
            <label key={key} className={`flex items-center gap-3 px-4 py-3 border-t border-cova-border
              focus-within:ring-inset focus-within:ring-2 focus-within:ring-cova-primary
              ${android ? 'cursor-pointer' : ''} ${active ? 'bg-cova-primary/10' : ''}`}>
              <input type="radio" className="sr-only" name="widget-view" checked={active}
                onChange={() => void apply(enabled, key)} />
              <Icon size={19} aria-hidden="true" className={`shrink-0 ${active ? 'text-cova-primary' : 'text-cova-textSecondary'}`} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-cova-text">{label}</span>
                <span className="block text-xs text-cova-textSecondary mt-0.5">{detail}</span>
              </span>
              {active && <Check size={18} className="text-cova-primary shrink-0" aria-hidden="true" />}
            </label>
          );
        })}
      </fieldset>

      {android && enabled && (
        <div className="space-y-3">
          {selected === 'wallet' && (
            <p className="text-xs text-cova-textSecondary">Swipe down for the next wallet and up to go back. Anyone on the home screen can reveal hidden balances.</p>
          )}
          {canPin ? (
            <Button className="w-full min-h-12" disabled={busy} onClick={() => void action(true)}>
              <Plus size={17} />Add to home screen
            </Button>
          ) : (
            <p className="text-sm text-cova-textSecondary">Long-press your home screen and choose Widgets → {APP_NAME}.</p>
          )}
          {ids.length > 0 && (
            <Button variant="secondary" className="w-full min-h-12" disabled={busy} onClick={() => void action(false)}>
              <RefreshCw size={16} />Refresh widgets
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
