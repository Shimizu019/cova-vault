package com.cova.vault;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.os.SystemClock;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.UUID;

@CapacitorPlugin(name = "SensitiveClipboard")
public class SensitiveClipboardPlugin extends Plugin {
    private static final String CLIP_ID = "com.cova.vault.clipId";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable clear = this::clearIfExpired;
    private String latestId;
    private long expiresAt;

    @PluginMethod
    public void copy(PluginCall call) {
        String text = call.getString("text");
        Integer delay = call.getInt("delay");
        if (text == null || delay == null || delay < 0) {
            call.reject("Invalid clipboard request.");
            return;
        }
        handler.post(() -> {
            try {
                ClipboardManager clipboard = getContext().getSystemService(ClipboardManager.class);
                String id = UUID.randomUUID().toString();
                ClipData clip = ClipData.newPlainText("Cova", text);
                PersistableBundle extras = new PersistableBundle();
                // Older keyboards understand the same key before API 33 exposed the constant.
                String sensitiveKey = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                        ? ClipDescription.EXTRA_IS_SENSITIVE : "android.content.extra.IS_SENSITIVE";
                extras.putBoolean(sensitiveKey, true);
                extras.putString(CLIP_ID, id);
                clip.getDescription().setExtras(extras);
                clipboard.setPrimaryClip(clip);
                handler.removeCallbacks(clear);
                latestId = delay > 0 ? id : null;
                if (delay > 0) {
                    expiresAt = SystemClock.elapsedRealtime() + delay;
                    handler.postDelayed(clear, delay);
                }
                call.resolve();
            } catch (SecurityException denied) {
                call.reject("Clipboard access denied.");
            }
        });
    }

    // Inspect only the clip metadata. Never retain the password in a timer
    // or clear text that another app has copied since our last write.
    private void clearIfExpired() {
        if (latestId == null || SystemClock.elapsedRealtime() < expiresAt) return;
        try {
            ClipboardManager clipboard = getContext().getSystemService(ClipboardManager.class);
            ClipDescription clip = clipboard.getPrimaryClipDescription();
            if (clip == null) return; // Android may withhold access while backgrounded.
            if (clip.getExtras() != null && latestId.equals(clip.getExtras().getString(CLIP_ID))) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) clipboard.clearPrimaryClip();
                else clipboard.setPrimaryClip(ClipData.newPlainText("", ""));
            }
            latestId = null;
        } catch (SecurityException denied) {
            // Retry when the activity next regains focus.
        }
    }

    @Override
    protected void handleOnResume() {
        getActivity().getWindow().getDecorView().post(clear);
    }

    @Override
    protected void handleOnDestroy() {
        handler.removeCallbacks(clear);
    }
}
