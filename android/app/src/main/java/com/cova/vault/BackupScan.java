package com.cova.vault;

import android.content.ContentResolver;
import android.database.Cursor;
import android.net.Uri;
import android.os.CancellationSignal;
import android.os.OperationCanceledException;
import android.os.SystemClock;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.util.JsonReader;
import android.util.JsonToken;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;

/** One read-only search, confined to the system picker grants. Runs on the plugin worker. */
final class BackupScan {
    private static final String[] COLUMNS = {
        Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE,
        Document.COLUMN_LAST_MODIFIED, Document.COLUMN_SIZE,
    };
    // Bound both provider traversal and the size of a single Capacitor message.
    private static final int MAX_ENTRIES = 50000;
    private static final int MAX_RESULTS = 500;
    private static final int MAX_BYTES = 16 * 1024 * 1024;

    private static final class Folder {
        final String document;
        final String path;
        Folder(String document, String path) {
            this.document = document;
            this.path = path;
        }
    }

    final String request;
    private final ContentResolver resolver;
    private final CancellationSignal cancellation = new CancellationSignal();
    private final Set<Uri> visited = new HashSet<>();
    private final Map<String, Uri> matches = new HashMap<>();
    private final JSArray files = new JSArray();
    private int scanned, unavailable, skipped, checked;
    private boolean limited;
    private long lastUpdate;

    BackupScan(ContentResolver resolver, String request) {
        this.resolver = resolver;
        this.request = request;
    }

    void cancel() {
        cancellation.cancel();
    }

    private void report(String path, Consumer<JSObject> progress) {
        long now = SystemClock.elapsedRealtime();
        if (now - lastUpdate < 100) return;
        JSObject status = new JSObject();
        status.put("request", request);
        status.put("path", path);
        status.put("checked", checked);
        progress.accept(status);
        lastUpdate = now;
    }

    void search(Uri tree, String path, Consumer<JSObject> progress) {
        ArrayDeque<Folder> pending = new ArrayDeque<>();
        pending.add(new Folder(DocumentsContract.getTreeDocumentId(tree), path));
        while (!pending.isEmpty() && !limited) {
            cancellation.throwIfCanceled();
            Folder folder = pending.remove();
            report(folder.path, progress);
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, folder.document);
            try (Cursor cursor = resolver.query(children, COLUMNS, null, null, null, cancellation)) {
                if (cursor == null || cursor.getExtras().getBoolean(DocumentsContract.EXTRA_LOADING)
                        || cursor.getExtras().containsKey(DocumentsContract.EXTRA_ERROR)) {
                    unavailable++;
                    continue;
                }
                scanned++;
                while (cursor.moveToNext()) {
                    cancellation.throwIfCanceled();
                    report(folder.path, progress);
                    if (++checked > MAX_ENTRIES || matches.size() >= MAX_RESULTS) {
                        limited = true;
                        break;
                    }
                    String doc = cursor.getString(0);
                    String name = cursor.getString(1);
                    if (doc == null || name == null) continue;
                    // Different selected roots can include the same subfolder.
                    if (!visited.add(DocumentsContract.buildDocumentUri(tree.getAuthority(), doc))) continue;
                    if (Document.MIME_TYPE_DIR.equals(cursor.getString(2))) {
                        pending.add(new Folder(doc, folder.path + " / " + name));
                    } else if (name.toLowerCase(Locale.ROOT).endsWith(".json")) {
                        Uri file = DocumentsContract.buildDocumentUriUsingTree(tree, doc);
                        inspect(file, name, folder.path, cursor.getLong(3), cursor.isNull(4) ? -1 : cursor.getLong(4));
                    }
                }
            } catch (OperationCanceledException stopped) {
                throw stopped;
            } catch (RuntimeException error) {
                unavailable++;
            }
        }
    }

    private void inspect(Uri file, String name, String folder, long modified, long size) {
        if (size > MAX_BYTES) {
            skipped++;
            return;
        }
        String contents;
        try {
            contents = read(file);
        } catch (IOException | SecurityException error) {
            skipped++;
            return;
        }
        int version = versionOf(contents);
        if (version == 0) return;
        String id = String.valueOf(matches.size());
        matches.put(id, file);
        JSObject item = new JSObject();
        item.put("id", id);
        item.put("name", name);
        item.put("folder", folder);
        item.put("modified", modified);
        item.put("size", size);
        item.put("version", version);
        files.put(item);
    }

    // Check the envelope without decrypting vault data or sending unrelated files to the WebView.
    private static int versionOf(String contents) {
        try (JsonReader reader = new JsonReader(new StringReader(contents))) {
            int version = 0;
            boolean encrypted = false, payload = false, salt = false;
            reader.beginObject();
            while (reader.hasNext()) {
                String key = reader.nextName();
                switch (key) {
                    case "version":
                        if (reader.peek() != JsonToken.NUMBER) return 0;
                        version = reader.nextInt();
                        break;
                    case "encrypted": encrypted = reader.nextBoolean(); break;
                    case "salt": salt = reader.nextString().matches("[A-Za-z0-9+/]{22}=="); break;
                    case "data":
                        if (reader.peek() != JsonToken.STRING) return 0;
                        payload = isSealed(reader.nextString());
                        break;
                    default: reader.skipValue();
                }
            }
            reader.endObject();
            if (reader.peek() == JsonToken.END_DOCUMENT && encrypted && payload
                    && (version == 1 || version == 2 && salt)) return version;
        } catch (IOException | IllegalStateException | NumberFormatException ignored) {
            // Unrelated JSON is not a backup.
        }
        return 0;
    }

    private static boolean isSealed(String data) throws IOException {
        try (JsonReader reader = new JsonReader(new StringReader(data))) {
            boolean iv = false, ciphertext = false;
            reader.beginObject();
            while (reader.hasNext()) {
                String key = reader.nextName();
                if ("iv".equals(key)) {
                    iv = reader.peek() == JsonToken.STRING && !reader.nextString().isEmpty();
                    if (!iv) return false;
                } else if ("data".equals(key)) {
                    ciphertext = reader.peek() == JsonToken.STRING && !reader.nextString().isEmpty();
                    if (!ciphertext) return false;
                } else {
                    reader.skipValue();
                }
            }
            reader.endObject();
            return iv && ciphertext && reader.peek() == JsonToken.END_DOCUMENT;
        }
    }

    private String read(Uri file) throws IOException {
        cancellation.throwIfCanceled();
        InputStream stream = resolver.openInputStream(file);
        if (stream == null) throw new IOException("File unavailable");
        try (InputStreamReader reader = new InputStreamReader(stream, StandardCharsets.UTF_8)) {
            StringBuilder contents = new StringBuilder();
            char[] buffer = new char[8192];
            int count;
            while ((count = reader.read(buffer)) != -1) {
                cancellation.throwIfCanceled();
                if (contents.length() + count > MAX_BYTES) throw new IOException("File too large");
                contents.append(buffer, 0, count);
            }
            return contents.toString();
        }
    }

    JSObject results() {
        cancellation.throwIfCanceled();
        JSObject result = new JSObject();
        result.put("files", files);
        result.put("scanned", scanned);
        result.put("unavailable", unavailable);
        result.put("skipped", skipped);
        result.put("limited", limited);
        return result;
    }

    String open(String id) throws IOException {
        Uri match = matches.get(id);
        if (match == null) throw new IOException("Search again");
        return read(match);
    }
}
