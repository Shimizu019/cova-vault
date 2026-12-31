package com.cova.vault;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ProviderInfo;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class AppIdentityTest {
    @Test
    public void installedAppAndComponentsMatchReleaseChannel() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        PackageManager manager = app.getPackageManager();
        String version = manager.getPackageInfo(app.getPackageName(), 0).versionName;
        boolean stable = version.matches("[0-9]+[.][0-9]+[.][0-9]+");
        String id = stable ? "com.cova.vault" : "com.cova.vault.beta";
        String label = stable ? "Cova Vault" : "Cova Beta";

        assertEquals(id, app.getPackageName());
        assertEquals(id, app.getString(R.string.package_name));
        assertEquals(id, app.getString(R.string.custom_url_scheme));
        assertEquals(label, manager.getApplicationLabel(app.getApplicationInfo()).toString());

        Intent launch = manager.getLaunchIntentForPackage(id);
        assertNotNull(launch);
        assertEquals(new ComponentName(app, MainActivity.class), launch.getComponent());
        assertEquals(label, manager.getActivityInfo(launch.getComponent(), 0).loadLabel(manager).toString());
        ComponentName widget = new ComponentName(app, CovaWidgetProvider.class);
        assertEquals(label, manager.getReceiverInfo(widget, 0).loadLabel(manager).toString());

        ProviderInfo files = manager.resolveContentProvider(id + ".fileprovider", 0);
        assertNotNull(files);
        assertEquals(id, files.packageName);
    }
}
