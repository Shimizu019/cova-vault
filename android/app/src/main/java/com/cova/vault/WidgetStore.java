package com.cova.vault;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Device-local display data only. This key never grants access to the vault. */
final class WidgetStore {
    private static final String ALIAS = "cova.widget.v1";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final String SNAPSHOT = "snapshot";
    private static final String IV = "iv";

    private WidgetStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("cova_widget", Context.MODE_PRIVATE);
    }

    private static SecretKey key() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey key = (SecretKey) store.getKey(ALIAS, null);
        if (key != null) return key;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return generator.generateKey();
    }

    static synchronized void write(Context context, JSONObject data) throws GeneralSecurityException, IOException {
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] encrypted = cipher.doFinal(data.toString().getBytes(StandardCharsets.UTF_8));
        SharedPreferences prefs = prefs(context);
        SharedPreferences.Editor editor = prefs.edit();
        if (!prefs.contains(SNAPSHOT)) editor.clear(); // Drop legacy plaintext on upgrade.
        boolean saved = editor.putString(IV, Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString(SNAPSHOT, Base64.encodeToString(encrypted, Base64.NO_WRAP)).commit();
        if (!saved) throw new IOException("Cannot save widget data");
    }

    static synchronized JSONObject read(Context context) {
        SharedPreferences prefs = prefs(context);
        String encrypted = prefs.getString(SNAPSHOT, null);
        if (encrypted == null) {
            if (prefs.contains("updatedAt")) prefs.edit().clear().apply();
            return null;
        }
        try {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            byte[] iv = Base64.decode(prefs.getString(IV, ""), Base64.NO_WRAP);
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
            byte[] data = cipher.doFinal(Base64.decode(encrypted, Base64.NO_WRAP));
            return new JSONObject(new String(data, StandardCharsets.UTF_8));
        } catch (Exception error) {
            // Never display an unverified or partial snapshot. Unlocking rebuilds it.
            Log.w("CovaWidget", "Widget data unavailable");
            return null;
        }
    }

    static synchronized boolean clear(Context context) {
        return prefs(context).edit().clear().commit();
    }

    static boolean hidden(Context context, int id) {
        return prefs(context).getBoolean("hidden_" + id, false);
    }

    static void toggleHidden(Context context, int id) {
        prefs(context).edit().putBoolean("hidden_" + id, !hidden(context, id)).apply();
    }

    static void remove(Context context, int id) {
        prefs(context).edit().remove("hidden_" + id).apply();
    }
}
