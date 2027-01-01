package com.cova.vault;

import android.content.ContentResolver;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import java.util.LinkedHashMap;
import java.util.Map;

/** Folder grants live in Android, never in exported settings. Only the backup destination gets write access. */
final class BackupFolders {
    static final int READ = Intent.FLAG_GRANT_READ_URI_PERMISSION;
    static final int DESTINATION = READ | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    private BackupFolders() {}

    static boolean isFolder(Uri uri) {
        // A single document underneath a tree also passes isTreeUri.
        return uri != null && ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())
                && DocumentsContract.isTreeUri(uri) && uri.getPathSegments().size() == 2;
    }

    static Map<Uri, Integer> grants(ContentResolver resolver) {
        Map<Uri, Integer> result = new LinkedHashMap<>();
        for (UriPermission grant : resolver.getPersistedUriPermissions()) {
            if (grant.isReadPermission() && isFolder(grant.getUri())) {
                result.put(grant.getUri(), grant.isWritePermission() ? DESTINATION : READ);
            }
        }
        return result;
    }

    static Uri primary(Map<Uri, Integer> grants) {
        Uri selected = null;
        for (Map.Entry<Uri, Integer> grant : grants.entrySet()) {
            if (grant.getValue() != DESTINATION) continue;
            // A process interruption during a change may leave two grants. Never guess where to save.
            if (selected != null) return null;
            selected = grant.getKey();
        }
        return selected;
    }

    static Uri directory(Uri tree) {
        return DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }

    static void changeDestination(ContentResolver resolver, Uri tree) {
        String[] columns = {Document.COLUMN_MIME_TYPE, Document.COLUMN_FLAGS};
        try (Cursor cursor = resolver.query(directory(tree), columns, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst() || !Document.MIME_TYPE_DIR.equals(cursor.getString(0))
                    || (cursor.getInt(1) & Document.FLAG_DIR_SUPPORTS_CREATE) == 0) {
                throw new SecurityException("Choose a writable folder.");
            }
        }

        Map<Uri, Integer> previous = grants(resolver);
        resolver.takePersistableUriPermission(tree, DESTINATION);
        try {
            if (grants(resolver).getOrDefault(tree, 0) != DESTINATION) throw new SecurityException();
            for (Map.Entry<Uri, Integer> grant : previous.entrySet()) {
                if (grant.getValue() == DESTINATION && !tree.equals(grant.getKey())) {
                    resolver.releasePersistableUriPermission(grant.getKey(), DESTINATION);
                }
            }
        } catch (RuntimeException error) {
            // A search-only folder may have been upgraded. Preserve the original read grant on failure.
            int added = DESTINATION & ~previous.getOrDefault(tree, 0);
            if (added != 0) resolver.releasePersistableUriPermission(tree, added);
            throw error;
        }
    }
}
