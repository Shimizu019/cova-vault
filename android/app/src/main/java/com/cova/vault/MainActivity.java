package com.cova.vault;

import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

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
        super.onCreate(savedInstanceState);
    }
}
