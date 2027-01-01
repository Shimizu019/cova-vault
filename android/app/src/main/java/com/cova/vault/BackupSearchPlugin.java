package com.cova.vault;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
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
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "BackupSearch")
public class BackupSearchPlugin extends Plugin {
    private static final String STORAGE_PROVIDER = "com.android.externalstorage.documents";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Set<Uri> picked = new HashSet<>();
    private volatile BackupScan current;
    private volatile boolean paused;
    private volatile int pauseCount;
    private volatile boolean picking;

    private ContentResolver resolver() {
        return getContext().getContentResolver();
    }

    private JSObject location(Uri tree) {
        String id = DocumentsContract.getTreeDocumentId(tree);
        String path = null;
        if (STORAGE_PROVIDER.equals(tree.getAuthority()) && id.contains(":")) {
            String[] parts = id.split(":", 2);
            String volume = "primary".equals(parts[0]) ? "Internal storage" : "SD card " + parts[0];
            path = parts[1].isEmpty() ? volume : volume + " / " + parts[1].replace("/", " / ");
        }
        if (path == null) {
            Uri folder = BackupFolders.directory(tree);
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
            Map<Uri, Integer> grants = BackupFolders.grants(resolver());
            Uri primary = BackupFolders.primary(grants);
            for (Uri tree : grants.keySet()) {
                JSObject item = location(tree);
                if (tree.equals(primary)) item.put("primary", true);
                items.put(item);
            }
            JSObject response = new JSObject();
            response.put("folders", items);
            call.resolve(response);
        } catch (RuntimeException error) {
            call.reject("Could not list search locations.");
        }
    }

    @PluginMethod
    public void pick(PluginCall call) {
        selectFolder(call, false);
    }

    @PluginMethod
    public void chooseLocation(PluginCall call) {
        selectFolder(call, true);
    }

    private void selectFolder(PluginCall call, boolean destination) {
        if (picking) {
            call.reject("A folder picker is already open.");
            return;
        }
        picking = true;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        int access = destination ? BackupFolders.DESTINATION : BackupFolders.READ;
        intent.addFlags(access | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI,
                    DocumentsContract.buildDocumentUri(STORAGE_PROVIDER, "primary:" + Environment.DIRECTORY_DOCUMENTS));
        }
        try {
            startActivityForResult(call, intent, destination ? "pickedLocation" : "pickedFolder");
        } catch (RuntimeException error) {
            picking = false;
            call.reject("The system folder picker is unavailable.");
        }
    }

    @ActivityCallback
    private void pickedLocation(PluginCall call, ActivityResult result) {
        finishSelection(call, result, true);
    }

    @ActivityCallback
    private void pickedFolder(PluginCall call, ActivityResult result) {
        finishSelection(call, result, false);
    }

    private void finishSelection(PluginCall call, ActivityResult result, boolean destination) {
        picking = false;
        if (call == null) return;
        Intent intent = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || intent == null) {
            call.reject("Folder selection cancelled.", "CANCELLED");
            return;
        }
        Uri tree = intent.getData();
        int access = destination ? BackupFolders.DESTINATION : BackupFolders.READ;
        if (!BackupFolders.isFolder(tree) || (intent.getFlags() & access) != access) {
            call.reject(destination ? "Choose a writable folder." : "Choose a readable folder.");
            return;
        }
        // Serialize grant changes with saveLocations and backup exports on Capacitor's handler.
        execute(() -> {
            try {
                JSObject item = location(tree);
                if (destination) {
                    clearScan();
                    BackupFolders.changeDestination(resolver(), tree);
                    item.put("primary", true);
                } else {
                    picked.add(tree);
                }
                call.resolve(item);
            } catch (RuntimeException error) {
                call.reject(destination ? "Choose a folder that allows creating files." : "Could not read that folder.");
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
            Map<Uri, Integer> existing = BackupFolders.grants(resolver());
            Set<Uri> selected = new HashSet<>();
            for (int i = 0; i < ids.length(); i++) {
                Uri uri = Uri.parse(ids.optString(i));
                if (!existing.containsKey(uri) && !picked.contains(uri)) throw new SecurityException();
                selected.add(uri);
            }
            for (Uri uri : selected) {
                if (!existing.containsKey(uri)) {
                    resolver().takePersistableUriPermission(uri, BackupFolders.READ);
                    acquired.add(uri);
                }
            }
            for (Uri uri : existing.keySet()) {
                if (!selected.contains(uri)) resolver().releasePersistableUriPermission(uri, existing.get(uri));
            }
            if (!BackupFolders.grants(resolver()).keySet().equals(selected)) throw new SecurityException();
            picked.clear();
            call.resolve();
        } catch (RuntimeException error) {
            // Undo only new grants. Android may require the picker to restore a
            // revoked grant, so the UI reloads the actual list after any failure.
            boolean rolledBack = true;
            for (Uri uri : acquired) {
                try {
                    resolver().releasePersistableUriPermission(uri, BackupFolders.READ);
                } catch (RuntimeException unavailable) {
                    rolledBack = false;
                }
            }
            call.reject(rolledBack ? "Could not update folder permissions." : "Check remaining folder permissions.");
        }
    }

    private synchronized void clearScan() {
        BackupScan scan = current;
        current = null;
        if (scan != null) scan.cancel();
    }

    @PluginMethod
    public synchronized void search(PluginCall call) {
        String request = call.getString("request");
        JSArray ids = call.getArray("ids");
        if (paused) {
            call.reject("Search stopped.", "CANCELLED");
            return;
        }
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
                if (!BackupFolders.grants(resolver()).keySet().containsAll(trees)) {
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

    private boolean canReview(BackupScan scan, int started) {
        return scan == current && !paused && started == pauseCount;
    }

    @PluginMethod
    public void open(PluginCall call) {
        BackupScan scan = current;
        int started = pauseCount;
        String id = call.getString("id");
        if (paused || scan == null || !scan.isComplete() || id == null || !scan.request.equals(call.getString("request"))) {
            call.reject("Search again to open this backup.");
            return;
        }
        worker.execute(() -> {
            try {
                if (!canReview(scan, started)) {
                    call.reject("Review cancelled.", "CANCELLED");
                    return;
                }
                JSObject response = new JSObject();
                response.put("contents", scan.open(id));
                // A provider read can finish after Back, a permission change or a pause.
                synchronized (this) {
                    if (!canReview(scan, started)) {
                        call.reject("Review cancelled.", "CANCELLED");
                        return;
                    }
                    call.resolve(response);
                }
            } catch (IOException | RuntimeException error) {
                call.reject("This backup is no longer available.");
            }
        });
    }

    @PluginMethod
    public synchronized void stop(PluginCall call) {
        BackupScan scan = current;
        if (scan != null && scan.request.equals(call.getString("request"))) clearScan();
        call.resolve();
    }

    @Override
    protected synchronized void handleOnPause() {
        paused = true;
        pauseCount++;
        if (current != null && !current.isComplete()) clearScan();
        super.handleOnPause();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        paused = false;
    }

    @Override
    protected void handleOnDestroy() {
        clearScan();
        worker.shutdownNow();
        super.handleOnDestroy();
    }
}
