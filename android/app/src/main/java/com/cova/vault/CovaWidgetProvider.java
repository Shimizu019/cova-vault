package com.cova.vault;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

public class CovaWidgetProvider extends AppWidgetProvider {
    static final String OPEN = "com.cova.vault.widget.OPEN";
    private static final String MASK = "com.cova.vault.widget.MASK";

    static int[] widgetIds(Context context) {
        return AppWidgetManager.getInstance(context).getAppWidgetIds(
                new ComponentName(context, CovaWidgetProvider.class));
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        JSONObject data = WidgetStore.read(context);
        for (int id : ids) update(context, manager, id, data);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, manager, id, WidgetStore.read(context));
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        for (int id : ids) WidgetStore.remove(context, id);
    }

    @Override
    public void onDisabled(Context context) {
        if (!WidgetStore.clear(context)) Log.w("CovaWidget", "Could not clear widget storage.");
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!MASK.equals(action)) {
            super.onReceive(context, intent);
            return;
        }
        int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        JSONObject data = WidgetStore.read(context);
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID || !"wallet".equals(viewFor(data, id))) return;
        WidgetStore.toggleHidden(context, id);
        update(context, manager, id, data);
    }

    static void refreshAll(Context context, JSONObject data) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (int id : widgetIds(context)) update(context, manager, id, data);
    }

    static String viewFor(JSONObject data, int id) {
        if (data == null) return "settings";
        JSONObject views = data.optJSONObject("views");
        return views == null ? "settings" : views.optString(String.valueOf(id), "settings");
    }

    private static void update(Context context, AppWidgetManager manager, int id, JSONObject data) {
        String view = viewFor(data, id);
        JSONObject content = data == null ? null : data.optJSONObject(view);
        RemoteViews views;
        boolean service = false;
        JSONArray cards = content == null ? null : content.optJSONArray("cards");
        if ("wallet".equals(view) && cards != null && cards.length() > 0) {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_wallet);
            // Bound the card height when a launcher gives the widget extra rows.
            if (Build.VERSION.SDK_INT >= 31) {
                Bundle options = manager.getAppWidgetOptions(id);
                float width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 320);
                float height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 185);
                if (height > 0 && width > 0) {
                    views.setViewLayoutHeight(R.id.wallet_stack, Math.min(height, Math.max(142, width * .58f)), TypedValue.COMPLEX_UNIT_DIP);
                }
            }
            service = WalletWidgetService.bind(context, id, views, content);
            views.setPendingIntentTemplate(R.id.wallet_stack, open(context, id, view, true));
            boolean hidden = WidgetStore.hidden(context, id);
            views.setImageViewResource(R.id.wallet_hide, hidden ? R.drawable.widget_eye_off : R.drawable.widget_eye);
            views.setContentDescription(R.id.wallet_hide, context.getString(hidden ? R.string.widget_reveal : R.string.widget_hide));
            views.setOnClickPendingIntent(R.id.wallet_hide, maskAction(context, id));
        } else {
            if (content == null || "overview".equals(view) || "wallet".equals(view)) {
                views = overview(context, content, "wallet".equals(view));
            } else {
                views = WidgetDetails.render(context, view, content, data.optString("today"), manager.getAppWidgetOptions(id));
            }
            views.setOnClickPendingIntent(R.id.widget_root, open(context, id, view, false));
        }
        manager.updateAppWidget(id, views);
        if (service) manager.notifyAppWidgetViewDataChanged(id, R.id.wallet_stack);
    }

    private static RemoteViews overview(Context context, JSONObject data, boolean emptyWallet) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_cova);
        boolean show = data != null && !emptyWallet;
        views.setViewVisibility(R.id.widget_lock, show ? View.GONE : View.VISIBLE);
        views.setInt(R.id.widget_brand, "setGravity", show ? Gravity.START : Gravity.CENTER);
        views.setViewVisibility(R.id.widget_data, show ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_empty, show ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_empty, context.getString(emptyWallet ? R.string.widget_empty_wallet : R.string.widget_empty));
        if (show) {
            views.setTextViewText(R.id.widget_balance, data.optString("balanceLabel"));
            int count = data.optInt("openTasks");
            views.setTextViewText(R.id.widget_tasks, context.getResources().getQuantityString(R.plurals.widget_open_tasks, count, count));
            views.setTextViewText(R.id.widget_next_task, data.optString("nextTaskTitle"));
            views.setTextViewText(R.id.widget_savings, data.optString("savingsLabel"));
            views.setProgressBar(R.id.widget_savings_bar, 100, data.optInt("savingsPercent"), false);
        }
        return views;
    }

    private static PendingIntent maskAction(Context context, int id) {
        Intent intent = new Intent(context, CovaWidgetProvider.class).setAction(MASK)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent open(Context context, int id, String view, boolean collection) {
        Intent intent = new Intent(context, MainActivity.class).setAction(OPEN).putExtra("view", view);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        // Only the collection template needs the clicked card's fill-in wallet ID.
        int flags = collection ? (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0) : PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | flags);
    }
}
