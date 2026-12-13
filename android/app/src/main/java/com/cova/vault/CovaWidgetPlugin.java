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

@CapacitorPlugin(name = "CovaWidget")
public class CovaWidgetPlugin extends Plugin {

    @PluginMethod
    public void updateSnapshot(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(CovaWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putString(CovaWidgetProvider.KEY_BALANCE, call.getString("balanceLabel", "â‚±0.00"))
                .putInt(CovaWidgetProvider.KEY_OPEN_TASKS, call.getInt("openTasks", 0))
                .putString(CovaWidgetProvider.KEY_NEXT_TASK, call.getString("nextTaskTitle", "No upcoming tasks"))
                .putString(CovaWidgetProvider.KEY_SAVINGS, call.getString("savingsLabel", "No savings goals yet"))
                .putInt(CovaWidgetProvider.KEY_SAVINGS_PERCENT, call.getInt("savingsPercent", 0))
                .putLong(CovaWidgetProvider.KEY_UPDATED_AT, System.currentTimeMillis())
                .apply();
        CovaWidgetProvider.refreshAll(context);
        call.resolve();
    }

    @PluginMethod
    public void clearSnapshot(PluginCall call) {
        Context context = getContext();
        context.getSharedPreferences(CovaWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .clear()
                .apply();
        CovaWidgetProvider.refreshAll(context);
        call.resolve();
    }
}
