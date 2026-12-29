import { Capacitor, registerPlugin } from '@capacitor/core';
import { useSettingsStore } from '@store';

const DEFAULT_CLEAR_DELAY = 30000;
const clipboard = registerPlugin<{
  copy(options: { text: string; delay: number }): Promise<void>;
}>('SensitiveClipboard');

let timer: ReturnType<typeof setTimeout> | undefined;

export async function secureCopy(text: string, clearAfterMs?: number) {
  const delay = clearAfterMs ?? useSettingsStore.getState().settings.clipboardClearDelay ?? DEFAULT_CLEAR_DELAY;
  if (Capacitor.getPlatform() === 'android') {
    return clipboard.copy({ text, delay });
  }
  await navigator.clipboard.writeText(text);
  clearTimeout(timer);
  if (delay <= 0) return;
  timer = setTimeout(async () => {
    try {
      await navigator.clipboard.writeText('');
    } catch {
      // Browsers may block writes if the tab is inactive.
    }
  }, delay);
}
