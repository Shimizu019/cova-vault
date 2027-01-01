package com.cova.vault;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BackupPicker")
public class BackupPickerPlugin extends Plugin {
    private static final String JSON = "application/json";
    private boolean saving;

    @PluginMethod
    public void save(PluginCall call) {
        if (saving) {
            call.reject("A backup save is already in progress");
            return;
        }
        String filename = call.getString("filename");
        if (filename == null || !filename.endsWith(".json") || filename.contains("/") || filename.contains("\\")
                || call.getString("contents") == null) {
            call.reject("Backup filename and contents are required");
            return;
        }
        saving = true;
        try {
            ContentResolver resolver = getContext().getContentResolver();
            Uri primary = BackupFolders.primary(BackupFolders.grants(resolver));
            if (primary != null) {
                // Always create a new document. The provider resolves duplicate names.
                Uri file = DocumentsContract.createDocument(resolver, BackupFolders.directory(primary), JSON, filename);
                if (file == null) throw new IOException("Could not create backup.");
                try {
                    writeBackup(resolver, file, call.getString("contents"));
                } catch (IOException | RuntimeException failure) {
                    // Only clean up a document created here, never a user-selected file.
                    DocumentsContract.deleteDocument(resolver, file);
                    throw failure;
                }
                saving = false;
                call.resolve(savedFile(resolver, file, filename));
                return;
            }
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(JSON);
            intent.putExtra(Intent.EXTRA_TITLE, filename);
            startActivityForResult(call, intent, "handleSaveResult");
        } catch (IOException | RuntimeException error) {
            saving = false;
            call.reject("Could not save backup. Check your backup location.", "LOCATION_UNAVAILABLE");
        }
    }

    @ActivityCallback
    private void handleSaveResult(PluginCall call, ActivityResult result) {
        execute(() -> {
            if (!saving) return;
            saving = false;
            if (call == null) return;
            Intent data = result.getData();
            if (result.getResultCode() != Activity.RESULT_OK || data == null) {
                call.reject("Backup save cancelled", "CANCELLED");
                return;
            }
            Uri file = data.getData();
            try {
                if (file == null || !"content".equals(file.getScheme())) throw new IOException("Invalid destination.");
                ContentResolver resolver = getContext().getContentResolver();
                writeBackup(resolver, file, call.getString("contents"));
                call.resolve(savedFile(resolver, file, call.getString("filename")));
            } catch (IOException | RuntimeException error) {
                call.reject("Could not save backup to the selected location.");
            }
        });
    }

    private static void writeBackup(ContentResolver resolver, Uri file, String contents) throws IOException {
        try (OutputStream output = resolver.openOutputStream(file, "wt")) {
            if (output == null) throw new IOException("Could not open selected destination.");
            output.write(contents.getBytes(StandardCharsets.UTF_8));
        }
    }

    private static JSObject savedFile(ContentResolver resolver, Uri file, String suggestedName) {
        String name = suggestedName;
        try (Cursor cursor = resolver.query(file, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0);
        } catch (RuntimeException missingMetadata) {
            // The write already succeeded. Some providers restrict access to metadata.
            name = suggestedName;
        }
        JSObject response = new JSObject();
        response.put("uri", file.toString());
        response.put("filename", name);
        return response;
    }
}
