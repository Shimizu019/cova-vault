package com.cova.vault;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Iterator;

/** Write to the same private group read by Capacitor Preferences. */
@CapacitorPlugin(name = "VaultStorage")
public class VaultStoragePlugin extends Plugin {
    private boolean storageUnavailable;

    // Capacitor dispatches plugin calls on its serial handler thread.
    @PluginMethod
    public void commit(PluginCall call) {
        JSObject changes = call.getObject("changes");
        if (storageUnavailable || changes == null || changes.length() == 0) {
            call.reject("Vault storage unavailable.");
            return;
        }
        SharedPreferences prefs = getContext().getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        SharedPreferences.Editor edit = prefs.edit();
        SharedPreferences.Editor rollback = prefs.edit();
        try {
            for (Iterator<String> keys = changes.keys(); keys.hasNext();) {
                String key = keys.next();
                if (!key.startsWith("cova-") && !key.startsWith("cova:")) {
                    call.reject("Invalid vault storage key.");
                    return;
                }
                Object value = changes.opt(key);
                if (changes.isNull(key)) edit.remove(key);
                else if (value instanceof String) edit.putString(key, (String) value);
                else {
                    call.reject("Invalid vault storage value.");
                    return;
                }
                if (prefs.contains(key)) rollback.putString(key, prefs.getString(key, null));
                else rollback.remove(key);
            }
            if (edit.commit()) {
                call.resolve();
                return;
            }
            // Even a failed disk commit can change SharedPreferences in memory.
            // Prevent a later unrelated write from persisting the rejected edit.
            storageUnavailable = !rollback.commit();
        } catch (RuntimeException error) {
            storageUnavailable = true;
        }
        call.reject("Could not save vault data to device storage.");
    }
}
