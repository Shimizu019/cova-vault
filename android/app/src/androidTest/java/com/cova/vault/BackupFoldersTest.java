package com.cova.vault;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.net.Uri;
import android.provider.DocumentsContract;

import androidx.test.ext.junit.runners.AndroidJUnit4;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.LinkedHashMap;
import java.util.Map;

@RunWith(AndroidJUnit4.class)
public class BackupFoldersTest {
    private final Uri folder = DocumentsContract.buildTreeDocumentUri("sample", "primary:Documents/Cova");
    private final Uri other = DocumentsContract.buildTreeDocumentUri("sample", "sdcard:Documents/Cova");

    @Test
    public void singleFilesCannotBecomeBackupLocations() {
        assertTrue(BackupFolders.isFolder(folder));
        assertEquals("primary:Documents/Cova", DocumentsContract.getDocumentId(BackupFolders.directory(folder)));
        assertFalse(BackupFolders.isFolder(DocumentsContract.buildDocumentUriUsingTree(folder, "primary:Documents/Cova/a.json")));
        assertFalse(BackupFolders.isFolder(Uri.parse("file:///tree/Documents")));
    }

    @Test
    public void exportsRequireExactlyOneWritableDestination() {
        Map<Uri, Integer> grants = new LinkedHashMap<>();
        grants.put(folder, BackupFolders.READ);
        grants.put(other, BackupFolders.READ);
        assertNull(BackupFolders.primary(grants));
        grants.put(folder, BackupFolders.DESTINATION);
        assertEquals(folder, BackupFolders.primary(grants));
        grants.put(other, BackupFolders.DESTINATION);
        assertNull(BackupFolders.primary(grants));
        grants.remove(folder);
        assertEquals(other, BackupFolders.primary(grants));
        grants.clear();
        assertNull(BackupFolders.primary(grants));
    }
}
