package com.cova.vault;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.RectF;
import android.graphics.Shader;
import android.os.Build;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

/** A StackView lets the launcher own vertical flicks without intercepting home-page swipes. */
public class WalletWidgetService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        return new Cards(getApplicationContext(), id);
    }

    /** Returns whether the launcher needs a service data-change notification. */
    static boolean bind(Context context, int id, RemoteViews views, JSONObject wallet) {
        // Page larger collections to bound the number of bitmaps per update.
        if (Build.VERSION.SDK_INT >= 31 && wallet.optJSONArray("cards").length() <= 4) {
            Cards cards = new Cards(context, id);
            cards.load(wallet);
            RemoteViews.RemoteCollectionItems.Builder items = new RemoteViews.RemoteCollectionItems.Builder()
                    .setHasStableIds(true).setViewTypeCount(1);
            for (int i = 0; i < cards.getCount(); i++) items.addItem(cards.getItemId(i), cards.getViewAt(i));
            views.setRemoteAdapter(R.id.wallet_stack, items.build());
            return false;
        }
        Intent service = new Intent(context, WalletWidgetService.class);
        service.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        service.setData(android.net.Uri.parse("cova-widget://wallet/" + id));
        views.setRemoteAdapter(R.id.wallet_stack, service);
        return true;
    }

    static final class Cards implements RemoteViewsFactory {
        private final Context context;
        private final int id;
        private final Map<String, Bitmap> artwork = new HashMap<>();
        private JSONArray cards = new JSONArray();
        private String owner = "";
        private boolean hidden;

        Cards(Context context, int id) {
            this.context = context;
            this.id = id;
        }

        @Override public void onCreate() {}

        @Override public void onDataSetChanged() {
            JSONObject snapshot = WidgetStore.read(context);
            load("wallet".equals(CovaWidgetProvider.viewFor(snapshot, id)) ? snapshot.optJSONObject("wallet") : null);
        }

        void load(JSONObject wallet) {
            cards = wallet != null && wallet.optJSONArray("cards") != null ? wallet.optJSONArray("cards") : new JSONArray();
            owner = wallet != null ? wallet.optString("owner") : "";
            hidden = WidgetStore.hidden(context, id);
        }

        @Override public void onDestroy() {
            artwork.clear();
            load(null);
        }

        @Override public int getCount() { return cards.length(); }
        @Override public boolean hasStableIds() { return true; }
        @Override public long getItemId(int position) {
            JSONObject card = cards.optJSONObject(position);
            return card == null ? position : card.optString("id").hashCode();
        }
        @Override public int getViewTypeCount() { return 1; }
        @Override public RemoteViews getLoadingView() { return null; }

        @Override public RemoteViews getViewAt(int position) {
            JSONObject card = cards.optJSONObject(position);
            if (card == null) return null;
            RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_wallet_card);
            String color = card.optString("color");
            Bitmap background = artwork.get(color);
            if (background == null) {
                background = background(context, color);
                artwork.put(color, background);
            }
            row.setImageViewBitmap(R.id.wallet_artwork, background);
            int icon = R.drawable.widget_cash;
            String type;
            switch (card.optString("type")) {
                case "bank": type = "Bank account"; icon = R.drawable.widget_bank; break;
                case "digital": type = "Digital wallet"; icon = R.drawable.widget_digital; break;
                case "cash": type = "Cash wallet"; break;
                default: type = "Other";
            }
            row.setImageViewResource(R.id.wallet_icon, icon);
            row.setTextViewText(R.id.wallet_type, type);
            row.setTextViewText(R.id.wallet_name, card.optString("name"));
            row.setTextViewText(R.id.wallet_owner, owner);
            row.setTextViewText(R.id.wallet_amount, hidden ? "••••••" : card.optString("amount"));
            row.setTextViewText(R.id.wallet_position, getCount() > 1 ? (position + 1) + " / " + getCount() : "");
            row.setOnClickFillInIntent(R.id.wallet_card, new Intent().putExtra("walletId", card.optString("id")));
            return row;
        }
    }

    // The same monochrome disc and finish colors used by walletCards.css.
    private static int tint(String finish) {
        switch (finish) {
            case "slate": return 0xff769bbc;
            case "pine": return 0xff41b59f;
            case "emerald": return 0xff41d495;
            case "teal": return 0xff31d5d7;
            case "ocean": return 0xff359de9;
            case "indigo": return 0xff6172fa;
            case "violet": return 0xff9460fa;
            case "plum": return 0xffbe69dd;
            case "rose": return 0xfffe6c9e;
            case "burgundy": return 0xffe13e5e;
            case "ruby": return 0xfffb3939;
            case "copper": return 0xfff36629;
            case "amber": return 0xffffac2d;
            case "espresso": return 0xffe68341;
            default: return 0xffa3a4b4;
        }
    }

    private static Bitmap background(Context context, String finish) {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = 4;
        Bitmap disk = BitmapFactory.decodeResource(context.getResources(), R.drawable.widget_black_hole, options);
        Bitmap result = Bitmap.createBitmap(360, 190, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(result);
        RectF bounds = new RectF(0.5f, 0.5f, 359.5f, 189.5f);
        Path path = new Path();
        path.addRoundRect(bounds, 20, 20, Path.Direction.CW);
        canvas.clipPath(path);
        Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        int color = tint(finish);
        canvas.drawBitmap(disk, 0, (190 - disk.getHeight()) / 2f, brush);
        canvas.drawColor(color, PorterDuff.Mode.OVERLAY);
        int shade = 0xff070811 + ((color & 0x00f8f8f8) >> 3);
        brush.setShader(new LinearGradient(12, 80, 249, 108,
                new int[] { shade, 0xce060610, 0x00060710 }, new float[] { 0, .8f, 1 }, Shader.TileMode.CLAMP));
        canvas.drawRect(bounds, brush);
        brush.setShader(null);
        brush.setColor(0x44ffffff);
        brush.setStyle(Paint.Style.STROKE);
        canvas.drawPath(path, brush);
        return result;
    }
}
