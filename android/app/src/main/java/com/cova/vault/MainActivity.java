package com.cova.vault;

import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Keep vault screens out of screenshots and task-switcher previews in release builds.
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) == 0) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
        registerPlugin(SensitiveClipboardPlugin.class);
        registerPlugin(BackupPickerPlugin.class);
        registerPlugin(BackupSearchPlugin.class);
        registerPlugin(VaultPinPlugin.class);
        registerPlugin(VaultStoragePlugin.class);
        registerPlugin(CovaWidgetPlugin.class);
        // An older APK's worker can intercept the first navigation and prevent
        // the updated JavaScript from ever running. Retire only our root worker.
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            private boolean checked;

            @Override
            public void onPageLoaded(WebView view) {
                if (checked) return;
                checked = true;
                view.evaluateJavascript(
                    "(async () => {" +
                    "  if (location.origin !== 'https://localhost' || !navigator.serviceWorker?.controller) return;" +
                    "  const worker = await navigator.serviceWorker.getRegistration('/');" +
                    "  if (worker?.scope !== location.origin + '/' || worker.active?.scriptURL !== location.origin + '/sw.js') return;" +
                    "  if (await worker.unregister()) location.replace('/');" +
                    "})().catch(() => console.warn('Could not retire the old offline cache.'));", null);
            }
        });
        super.onCreate(savedInstanceState);
    }
}
