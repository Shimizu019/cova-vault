package com.cova.vault;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertThrows;

import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.os.OperationCanceledException;

import androidx.core.content.FileProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class BackupScanTest {
    private static final String BACKUP = "{\"version\":2,\"encrypted\":true,\"salt\":\"AAAAAAAAAAAAAAAAAAAAAA==\","
            + "\"data\":\"{\\\"iv\\\":\\\"sample\\\",\\\"data\\\":\\\"first\\\"}\"}";

    private void write(File file, String contents) throws IOException {
        try (FileOutputStream stream = new FileOutputStream(file)) {
            stream.write(contents.getBytes(StandardCharsets.UTF_8));
        }
    }

    @Test
    public void reviewRequiresTheSameContentsAndAnActiveSearch() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        File directory = app.getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        assertNotNull(directory);
        File file = File.createTempFile("scan-", ".json", directory);
        try {
            write(file, BACKUP);
            Uri document = FileProvider.getUriForFile(app, app.getPackageName() + ".fileprovider", file);
            BackupScan scan = new BackupScan(app.getContentResolver(), "test");
            scan.inspect(document, file.getName(), "Pictures", file.lastModified(), -1);
            assertThrows(IOException.class, () -> scan.open("0"));
            var results = scan.results();
            assertEquals(0, results.getInt("skipped"));
            var files = results.getJSONArray("files");
            assertEquals(1, files.length());
            assertEquals(file.length(), files.getJSONObject(0).getLong("size"));
            assertEquals(BACKUP, scan.open("0"));
            write(file, BACKUP.replace("first", "other"));
            assertEquals(BACKUP.length(), file.length());
            assertThrows(IOException.class, () -> scan.open("0"));
            write(file, BACKUP);
            scan.cancel();
            assertThrows(OperationCanceledException.class, () -> scan.open("0"));
        } finally {
            file.delete();
        }
    }

    @Test
    public void scanRejectsDirectFilePaths() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        File file = File.createTempFile("scan-", ".json", app.getCacheDir());
        try {
            write(file, BACKUP);
            BackupScan scan = new BackupScan(app.getContentResolver(), "test");
            scan.inspect(Uri.fromFile(file), file.getName(), "Cache", file.lastModified(), -1);
            var results = scan.results();
            assertEquals(1, results.getInt("skipped"));
            assertEquals(0, results.getJSONArray("files").length());
        } finally {
            file.delete();
        }
    }
}
