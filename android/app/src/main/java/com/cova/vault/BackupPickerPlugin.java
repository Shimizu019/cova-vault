package com.cova.vault;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import com.getcapacitor.JSObject;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;

@CapacitorPlugin(name = "BackupPicker")
public class BackupPickerPlugin extends Plugin {
    private PluginCall pendingCall;
    private String pendingContents;

    @PluginMethod
    public void save(PluginCall call) {
        if (pendingCall != null) {
            call.reject("A backup save is already in progress");
            return;
        }
        String filename = call.getString("filename");
        String contents = call.getString("contents");
        if (filename == null || contents == null) {
            call.reject("Backup filename and contents are required");
            return;
        }
        pendingCall = call;
        pendingContents = contents;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "handleSaveResult");
    }

    @com.getcapacitor.annotation.ActivityCallback
    private void handleSaveResult(PluginCall call, androidx.activity.result.ActivityResult result) {
        if (pendingCall == null) return;
        PluginCall activeCall = pendingCall;
        pendingCall = null;
        if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null) {
            pendingContents = null;
            activeCall.reject("Backup save cancelled", "CANCELLED");
            return;
        }
        Uri uri = result.getData().getData();
        try {
            if (uri == null) throw new IllegalStateException("Missing save location");
            try (OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IllegalStateException("Could not open selected destination");
                output.write(pendingContents.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
            JSObject response = new JSObject();
            response.put("uri", uri.toString());
            String savedName = null;
            try (android.database.Cursor cursor = getContext().getContentResolver().query(uri, null, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (nameIndex >= 0) savedName = cursor.getString(nameIndex);
                }
            }
            if (savedName != null) response.put("filename", savedName);
            activeCall.resolve(response);
        } catch (Exception error) {
            activeCall.reject("Could not save backup to the selected location");
        } finally {
            pendingContents = null;
        }
    }
}
