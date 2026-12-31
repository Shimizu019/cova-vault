package com.cova.vault;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.ParsePosition;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

final class WidgetDetails {
    private WidgetDetails() {}

    static RemoteViews render(Context context, String view, JSONObject data, String today, Bundle options) {
        RemoteViews root = new RemoteViews(context.getPackageName(), R.layout.widget_details);
        root.removeAllViews(R.id.widget_rows);
        root.setViewVisibility(R.id.widget_month, View.GONE);
        root.setViewVisibility(R.id.widget_rows, View.VISIBLE);
        switch (view) {
            case "tracker":
                String date = data.optString("date");
                header(root, "Wallet Tracker", "Spent");
                row(context, root, format(date, "MMM d"), data.optString("day"), view);
                row(context, root, format(date, "MMMM"), data.optString("month"), view);
                break;
            case "calendar":
                month(root, data.optJSONArray("dates"), today, options);
                break;
            case "tasks":
            case "schedule":
                boolean tasks = "tasks".equals(view);
                header(root, tasks ? "Tasks" : "Schedule", tasks ? data.optInt("count") + " open" : "Upcoming");
                JSONArray rows = data.optJSONArray("rows");
                if (rows == null || rows.length() == 0) {
                    row(context, root, tasks ? "No open tasks" : "No upcoming events", "", view);
                    break;
                }
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject item = rows.optJSONObject(i);
                    if (item == null) continue;
                    String day = format(item.optString("date"), "MMM d");
                    row(context, root, item.optString("title"), tasks ? day : day + "  ·  " + item.optString("time"), view);
                }
                break;
            default:
                header(root, context.getString(R.string.app_name), "");
                row(context, root, context.getString(R.string.widget_empty), "", view);
        }
        return root;
    }

    private static void header(RemoteViews root, String title, String caption) {
        root.setTextViewText(R.id.widget_heading, title);
        root.setTextViewText(R.id.widget_caption, caption);
    }

    private static void row(Context context, RemoteViews root, String title, String detail, String view) {
        RemoteViews row = new RemoteViews(context.getPackageName(),
                "schedule".equals(view) && !detail.isEmpty() ? R.layout.widget_event : R.layout.widget_row);
        row.setTextViewText(R.id.widget_row_title, title);
        row.setTextViewText(R.id.widget_row_detail, detail);
        if ("tracker".equals(view)) {
            row.setTextColor(R.id.widget_row_detail, 0xffff929b);
            row.setTextViewTextSize(R.id.widget_row_detail, TypedValue.COMPLEX_UNIT_SP, detail.length() > 13 ? 14 : 18);
        }
        root.addView(R.id.widget_rows, row);
    }

    private static Date parse(String date) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(date, new ParsePosition(0));
    }

    private static String format(String date, String pattern) {
        Date parsed = parse(date);
        return parsed == null ? "" : new SimpleDateFormat(pattern, Locale.US).format(parsed);
    }

    // A single small bitmap keeps the seven-column grid aligned across launcher sizes.
    private static void month(RemoteViews root, JSONArray dates, String updated, Bundle options) {
        Calendar cal = Calendar.getInstance();
        Date date = cal.getTime();
        int today = cal.get(Calendar.DAY_OF_MONTH);
        int days = cal.getActualMaximum(Calendar.DAY_OF_MONTH);
        cal.set(Calendar.DAY_OF_MONTH, 1);
        int offset = cal.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY;
        String prefix = new SimpleDateFormat("yyyy-MM-", Locale.US).format(date);
        Set<Integer> marked = new HashSet<>();
        if (dates != null) {
            for (int i = 0; i < dates.length(); i++) {
                String value = dates.optString(i);
                if (value.startsWith(prefix) && value.length() == 10 && parse(value) != null) {
                    marked.add(Integer.parseInt(value.substring(8)));
                }
            }
        }
        String month = new SimpleDateFormat("MMMM yyyy", Locale.US).format(date);
        header(root, month, updated.startsWith(prefix) ? "Today · " + today : "Unlock to refresh");
        int width = Math.max(180, Math.min(400, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300) - 32));
        int height = Math.max(78, Math.min(260, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 160) - 48));
        Bitmap bitmap = Bitmap.createBitmap(width * 2, height * 2, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG);
        brush.setTextAlign(Paint.Align.CENTER);
        brush.setTypeface(Typeface.DEFAULT_BOLD);
        float dx = bitmap.getWidth() / 7f;
        float dy = bitmap.getHeight() / (1 + (offset + days + 6) / 7);
        float size = Math.min(28, dy * .72f);
        String[] week = {"S", "M", "T", "W", "T", "F", "S"};
        brush.setTextSize(size * .85f);
        brush.setColor(0xffa6aac1);
        for (int i = 0; i < 7; i++) canvas.drawText(week[i], (i + .5f) * dx, .72f * dy, brush);
        brush.setTextSize(size);
        StringBuilder description = new StringBuilder("Marked dates");
        for (int day = 1; day <= days; day++) {
            int cell = offset + day - 1;
            float x = (cell % 7 + .5f) * dx;
            float y = (cell / 7 + 1.5f) * dy;
            if (day == today) {
                brush.setColor(0xff7c3aed);
                canvas.drawCircle(x, y, Math.min(dx, dy) * .49f, brush);
            }
            brush.setColor(0xfff6f6fc);
            canvas.drawText(String.valueOf(day), x, y + size * .35f, brush);
            if (marked.contains(day)) {
                brush.setColor(0xffbf9bff);
                canvas.drawCircle(x + dx * .32f, y, 3.2f, brush);
                description.append(' ').append(day);
            }
        }
        root.setViewVisibility(R.id.widget_rows, View.GONE);
        root.setViewVisibility(R.id.widget_month, View.VISIBLE);
        root.setContentDescription(R.id.widget_month, marked.isEmpty() ? "No marked dates" : description);
        root.setImageViewBitmap(R.id.widget_month, bitmap);
    }
}
