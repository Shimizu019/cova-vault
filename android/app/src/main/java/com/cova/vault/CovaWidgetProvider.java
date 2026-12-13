package com.cova.vault;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Home-screen widget: wallet balance, open tasks (next one) and savings
 * progress. Data is pushed from the web layer via {@link CovaWidgetPlugin}
 * while the vault is unlocked and stored in plain SharedPreferences
 * (non-sensitive totals only — never credentials or notes).
 */
public class CovaWidgetProvider extends AppWidgetProvider {

    static final String PREFS_NAME = "cova_widget";
    static final String KEY_BALANCE = "balanceLabel";
    static final String KEY_OPEN_TASKS = "openTasks";
    static final String KEY_NEXT_TASK = "nextTaskTitle";
    static final String KEY_SAVINGS = "savingsLabel";
    static final String KEY_SAVINGS_PERCENT = "savingsPercent";
    static final String KEY_UPDATED_AT = "updatedAt";
    static final String ACTION_REFRESH = "com.cova.vault.WIDGET_UPDATE_SNAPSHOT";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            appWidgetManager.updateAppWidget(appWidgetId, buildViews(context, appWidgetId));
        }
    }

    static RemoteViews buildViews(Context context, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_cova);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long updatedAt = prefs.getLong(KEY_UPDATED_AT, 0L);

        if (updatedAt <= 0L) {
            // Nothing published yet (fresh install, or user turned widget off).
            views.setViewVisibility(R.id.widget_data, View.GONE);
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.widget_data, View.VISIBLE);
            views.setViewVisibility(R.id.widget_empty, View.GONE);
            views.setTextViewText(R.id.widget_balance, prefs.getString(KEY_BALANCE, "₱0.00"));
            views.setTextViewText(R.id.widget_tasks, prefs.getInt(KEY_OPEN_TASKS, 0) + " open tasks");
            views.setTextViewText(R.id.widget_next_task, prefs.getString(KEY_NEXT_TASK, "No upcoming tasks"));
            views.setTextViewText(R.id.widget_savings, prefs.getString(KEY_SAVINGS, "No savings goals yet"));
            int pct = prefs.getInt(KEY_SAVINGS_PERCENT, 0);
            views.setProgressBar(R.id.widget_savings_bar, 100, pct, false);
        }

        // Tapping opens the app (which shows the lock screen unless unlocked).
        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context, appWidgetId, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);
        return views;
    }

    /** Re-render every placed widget instance from the stored snapshot. */
    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CovaWidgetProvider.class));
        for (int id : ids) {
            manager.updateAppWidget(id, buildViews(context, id));
        }
    }
}
