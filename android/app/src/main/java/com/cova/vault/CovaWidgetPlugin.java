package com.cova.vault;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Arrays;

@CapacitorPlugin(name = "CovaWidget")
public class CovaWidgetPlugin extends Plugin {
    @PluginMethod
    public void getWidgets(PluginCall call) {
        Context context = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = CovaWidgetProvider.widgetIds(context);
        Arrays.sort(ids);
        JSArray array = new JSArray();
        for (int id : ids) array.put(id);
        JSObject result = new JSObject();
        result.put("ids", array);
        result.put("canPin", Build.VERSION.SDK_INT >= 26 && manager.isRequestPinAppWidgetSupported());
        call.resolve(result);
    }

    @PluginMethod
    public void pinWidget(PluginCall call) {
        Context context = getContext();
        try {
            if (Build.VERSION.SDK_INT >= 26 && AppWidgetManager.getInstance(context).requestPinAppWidget(
                    new ComponentName(context, CovaWidgetProvider.class), null, null)) {
                // The launcher still needs the user's confirmation.
                call.resolve();
                return;
            }
        } catch (IllegalStateException | SecurityException error) {
            call.reject("The launcher did not accept the pin request.");
            return;
        }
        call.reject("Use the Android widget picker.");
    }

    @Override
    protected void handleOnResume() {
        // The launcher's pin confirmation may pause the activity without hiding the WebView.
        notifyListeners("widgetsResumed", new JSObject());
    }

    @PluginMethod
    public void updateSnapshot(PluginCall call) {
        try {
            // The launcher may have removed the final widget while the app was
            // collecting data. Serialize this check with onDisabled's clear.
            synchronized (WidgetStore.class) {
                if (CovaWidgetProvider.widgetIds(getContext()).length == 0) {
                    if (WidgetStore.clear(getContext())) call.resolve();
                    else call.reject("Could not clear widget data.");
                    return;
                }
                WidgetStore.write(getContext(), call.getData());
            }
            CovaWidgetProvider.refreshAll(getContext(), call.getData());
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not update widgets.");
        }
    }

    @PluginMethod
    public void clearSnapshot(PluginCall call) {
        try {
            boolean cleared = WidgetStore.clear(getContext());
            CovaWidgetProvider.refreshAll(getContext(), null);
            if (cleared) call.resolve();
            else call.reject("Could not clear widget data.");
        } catch (RuntimeException error) {
            call.reject("Could not clear widgets.");
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (!CovaWidgetProvider.OPEN.equals(intent.getAction())) return;
        JSObject target = new JSObject();
        target.put("view", intent.getStringExtra("view"));
        target.put("walletId", intent.getStringExtra("walletId"));
        notifyListeners("widgetOpen", target, true);
    }
}
