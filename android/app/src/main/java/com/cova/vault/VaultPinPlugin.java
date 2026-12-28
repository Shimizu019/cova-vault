package com.cova.vault;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.BadPaddingException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * The device key protects the PIN-wrapped key at rest. The inner ciphertext
 * stays native during unlock so the attempt limit applies before PIN checking.
 */
@CapacitorPlugin(name = "VaultPin")
public class VaultPinPlugin extends Plugin {
    private static final String ALIAS = "cova.vault.pin.v1";
    private static final String STORE = "AndroidKeyStore";
    private static final String AES_GCM = "AES/GCM/NoPadding";
    private static final int MAX_ATTEMPTS = 5;

    private AtomicFile file() {
        return new AtomicFile(new File(getContext().getNoBackupFilesDir(), "vault-pin-v1"));
    }

    private JSONObject read() throws Exception {
        AtomicFile file = file();
        if (!file.getBaseFile().exists() && !new File(file.getBaseFile() + ".bak").exists()) return null;
        return new JSONObject(new String(file.readFully(), StandardCharsets.UTF_8));
    }

    private void save(JSONObject record) throws IOException {
        AtomicFile file = file();
        FileOutputStream out = file.startWrite();
        try {
            out.write(record.toString().getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
        } catch (IOException e) {
            file.failWrite(out);
            throw e;
        }
    }

    private KeyStore store() throws Exception {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        return store;
    }

    private SecretKey deviceKey(boolean create) throws Exception {
        SecretKey key = (SecretKey) store().getKey(ALIAS, null);
        if (key != null) return key;
        if (!create) throw new GeneralSecurityException();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return generator.generateKey();
    }

    private static byte[] bytes(String value, int length) throws GeneralSecurityException {
        byte[] data = Base64.decode(value, Base64.NO_WRAP);
        if (data.length != length) throw new GeneralSecurityException();
        return data;
    }

    private static String encode(byte[] data) {
        return Base64.encodeToString(data, Base64.NO_WRAP);
    }

    @PluginMethod
    public synchronized void status(PluginCall call) {
        try {
            JSONObject record = read();
            JSObject result = new JSObject();
            if (record != null && record.getString("vault").equals(call.getString("vault"))
                    && store().containsAlias(ALIAS)) {
                result.put("length", record.getInt("length"));
                result.put("salt", record.getString("salt"));
                result.put("remaining", record.getInt("remaining"));
                result.put("preferPin", record.getBoolean("preferPin"));
            }
            call.resolve(result);
        } catch (Exception e) {
            call.reject("PIN unavailable");
        }
    }

    @PluginMethod
    public synchronized void enroll(PluginCall call) {
        try {
            byte[] vault = bytes(call.getString("vault"), 16);
            byte[] salt = bytes(call.getString("salt"), 16);
            byte[] wrapped = bytes(call.getString("wrapped"), 60); // IV + AES-256 key + GCM tag
            int length = call.getInt("length", 0);
            if (length < 4) throw new GeneralSecurityException();

            Cipher device = Cipher.getInstance(AES_GCM);
            device.init(Cipher.ENCRYPT_MODE, deviceKey(true));
            device.updateAAD(vault);
            byte[] sealed = device.doFinal(wrapped);
            save(new JSONObject()
                .put("vault", encode(vault))
                .put("salt", encode(salt))
                .put("length", length)
                .put("preferPin", call.getBoolean("preferPin", true))
                .put("remaining", MAX_ATTEMPTS)
                .put("iv", encode(device.getIV()))
                .put("sealed", encode(sealed)));
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not save PIN");
        }
    }

    @PluginMethod
    public synchronized void unlock(PluginCall call) {
        byte[] pinKey = null;
        byte[] vaultKey = null;
        try {
            JSONObject record = read();
            if (record == null || !record.getString("vault").equals(call.getString("vault"))
                    || !record.getString("salt").equals(call.getString("salt"))) {
                throw new GeneralSecurityException();
            }
            int remaining = record.getInt("remaining");
            if (remaining <= 0) {
                call.reject("PIN locked", "LOCKED");
                return;
            }
            pinKey = bytes(call.getString("pinKey"), 32);
            Cipher device = Cipher.getInstance(AES_GCM);
            device.init(Cipher.DECRYPT_MODE, deviceKey(false),
                new GCMParameterSpec(128, bytes(record.getString("iv"), 12)));
            device.updateAAD(bytes(record.getString("vault"), 16));
            byte[] wrapped = device.doFinal(bytes(record.getString("sealed"), 76));

            // Reserve the attempt before checking it, including across force-close.
            save(record.put("remaining", remaining - 1));
            Cipher inner = Cipher.getInstance(AES_GCM);
            inner.init(Cipher.DECRYPT_MODE, new SecretKeySpec(pinKey, "AES"),
                new GCMParameterSpec(128, wrapped, 0, 12));
            try {
                vaultKey = inner.doFinal(wrapped, 12, wrapped.length - 12);
            } catch (BadPaddingException e) {
                call.reject("PIN rejected", remaining == 1 ? "LOCKED" : "INCORRECT");
                return;
            }
            save(record.put("remaining", MAX_ATTEMPTS));
            JSObject result = new JSObject();
            result.put("key", encode(vaultKey));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("PIN unavailable");
        } finally {
            if (pinKey != null) Arrays.fill(pinKey, (byte) 0);
            if (vaultKey != null) Arrays.fill(vaultKey, (byte) 0);
        }
    }

    @PluginMethod
    public synchronized void clear(PluginCall call) {
        try {
            KeyStore store = store();
            if (store.containsAlias(ALIAS)) store.deleteEntry(ALIAS);
            file().delete();
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not remove PIN");
        }
    }
}
