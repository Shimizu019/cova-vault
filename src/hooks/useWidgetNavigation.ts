import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { useNavigate } from 'react-router-dom';
import { unlockMethod } from '@lib/crypto/vaultStorage';
import { CovaWidget } from '@lib/export/widgetSnapshot';

const destinations = new Map([
  ['wallet', '/wallet'], ['tracker', '/wallet-tracker'], ['tasks', '/tasks'],
  ['schedule', '/schedule'], ['calendar', '/calendar'], ['overview', '/dashboard'],
  ['settings', '/settings#widget'],
]);

// Only the authenticated shell subscribes. Capacitor holds a cold-start tap until unlock.
export function useWidgetNavigation() {
  const navigate = useNavigate();
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    const subscription = CovaWidget.addListener('widgetOpen', ({ view, walletId }) => {
      const path = destinations.get(view);
      if (!path || !unlockMethod()) return;
      navigate(path, { state: view === 'wallet' && walletId ? { widgetWalletId: walletId } : null });
    });
    return () => { void subscription.then(listener => listener.remove()); };
  }, [navigate]);
}
