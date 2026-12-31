package com.cova.vault;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.os.OperationCanceledException;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "BackupSearch")
public class BackupSearchPlugin extends Plugin {
    private static final int READ = Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Set<Uri> picked = new HashSet<>();
    private volatile BackupScan current;

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    // The system holds the grants. Paths and scan results stay out of vault backups.
    private Set<Uri> folders() {
        Set<Uri> result = new LinkedHashSet<>();
        for (UriPermission grant : resolver().getPersistedUriPermissions()) {
            if (grant.isReadPermission() && DocumentsContract.isTreeUri(grant.getUri())) {
                result.add(grant.getUri());
            }
        }
        return result;
    }

    private JSObject location(Uri tree) {
        String id = DocumentsContract.getTreeDocumentId(tree);
        String path = null;
        if ("com.android.externalstorage.documents".equals(tree.getAuthority()) && id.contains(":")) {
            String[] parts = id.split(":", 2);
            String volume = "primary".equals(parts[0]) ? "Internal storage" : "SD card " + parts[0];
            path = parts[1].isEmpty() ? volume : volume + " / " + parts[1].replace("/", " / ");
        }
        if (path == null) {
            Uri folder = DocumentsContract.buildDocumentUriUsingTree(tree, id);
            try (Cursor cursor = resolver().query(folder, new String[]{Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) path = cursor.getString(0);
            } catch (RuntimeException unavailable) {
                // Keep disconnected providers removable from the location list.
                path = null;
            }
        }
        JSObject item = new JSObject();
        item.put("id", tree.toString());
        item.put("path", path == null ? "Unavailable folder" : path);
        return item;
    }

    @PluginMethod
    public void locations(PluginCall call) {
        try {
            JSArray items = new JSArray();
            for (Uri tree : folders()) items.put(location(tree));
            JSObject response = new JSObject();
            response.put("folders", items);
            call.resolve(response);
        } catch (RuntimeException error) {
            call.reject("Could not list search locations.");
        }
    }

    @PluginMethod
    public void pick(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        intent.addFlags(READ | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        try {
            startActivityForResult(call, intent, "pickedFolder");
        } catch (RuntimeException error) {
            call.reject("The system folder picker is unavailable.");
        }
    }

    @ActivityCallback
    private void pickedFolder(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent intent = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || intent == null) {
            call.reject("Folder selection cancelled.", "CANCELLED");
            return;
        }
        Uri tree = intent.getData();
        if (tree == null || !"content".equals(tree.getScheme()) || !DocumentsContract.isTreeUri(tree)
                || (intent.getFlags() & READ) == 0) {
            call.reject("Choose a readable folder.");
            return;
        }
        synchronized (picked) { picked.add(tree); }
        worker.execute(() -> {
            try {
                call.resolve(location(tree));
            } catch (RuntimeException error) {
                call.reject("Could not read that folder.");
            }
        });
    }

    @PluginMethod
    public void saveLocations(PluginCall call) {
        JSArray ids = call.getArray("ids");
        if (ids == null) {
            call.reject("Missing search locations.");
            return;
        }
        clearScan();
        Set<Uri> acquired = new HashSet<>();
        try {
            Set<Uri> existing = folders();
            Set<Uri> selected = new HashSet<>();
            synchronized (picked) {
                for (int i = 0; i < ids.length(); i++) {
                    Uri uri = Uri.parse(ids.optString(i));
                    if (!existing.contains(uri) && !picked.contains(uri)) throw new SecurityException();
                    selected.add(uri);
                }
                for (Uri uri : selected) {
                    if (!existing.contains(uri)) {
                        resolver().takePersistableUriPermission(uri, READ);
                        acquired.add(uri);
                    }
                }
                for (Uri uri : existing) {
                    if (!selected.contains(uri)) resolver().releasePersistableUriPermission(uri, READ);
                }
                if (!folders().equals(selected)) throw new SecurityException();
                picked.clear();
            }
            call.resolve();
        } catch (RuntimeException error) {
            // Undo only new grants. Android may require the picker to restore a
            // revoked grant, so the UI reloads the actual list after any failure.
            boolean rolledBack = true;
            for (Uri uri : acquired) {
                try {
                    resolver().releasePersistableUriPermission(uri, READ);
                } catch (RuntimeException unavailable) {
                    rolledBack = false;
                }
            }
            call.reject(rolledBack ? "Could not update folder permissions." : "Check remaining folder permissions.");
        }
    }

    private void clearScan() {
        BackupScan scan = current;
        current = null;
        if (scan != null) scan.cancel();
    }

    @PluginMethod
    public void search(PluginCall call) {
        String request = call.getString("request");
        JSArray ids = call.getArray("ids");
        if (request == null || ids == null || ids.length() == 0) {
            call.reject("Choose folders to search.");
            return;
        }
        clearScan();
        BackupScan scan = new BackupScan(resolver(), request);
        current = scan;
        worker.execute(() -> {
            try {
                Set<Uri> trees = new LinkedHashSet<>();
                for (int i = 0; i < ids.length(); i++) trees.add(Uri.parse(ids.optString(i)));
                if (!folders().containsAll(trees)) {
                    call.reject("Folder access changed. Select the folders again.");
                    return;
                }
                for (Uri tree : trees) {
                    scan.search(tree, location(tree).getString("path"), progress -> notifyListeners("progress", progress));
                }
                call.resolve(scan.results());
            } catch (OperationCanceledException cancelled) {
                call.reject("Search stopped.", "CANCELLED");
            } catch (RuntimeException error) {
                call.reject("Could not search these folders.");
            }
        });
    }

    @PluginMethod
    public void open(PluginCall call) {
        BackupScan scan = current;
        String id = call.getString("id");
        if (scan == null || id == null || !scan.request.equals(call.getString("request"))) {
            call.reject("Search again to open this backup.");
            return;
        }
        worker.execute(() -> {
            try {
                JSObject response = new JSObject();
                response.put("contents", scan.open(id));
                call.resolve(response);
            } catch (IOException | RuntimeException error) {
                call.reject("This backup is no longer available.");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        BackupScan scan = current;
        if (scan != null && scan.request.equals(call.getString("request"))) clearScan();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        clearScan();
        worker.shutdownNow();
        super.handleOnDestroy();
    }
}
