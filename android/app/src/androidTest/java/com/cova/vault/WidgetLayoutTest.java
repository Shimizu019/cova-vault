package com.cova.vault;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.concurrent.FutureTask;

@RunWith(AndroidJUnit4.class)
public class WidgetLayoutTest {
    private final Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();

    private int dp(int value) {
        return Math.round(value * app.getResources().getDisplayMetrics().density);
    }

    private View render(RemoteViews widget, int width, int height) throws Exception {
        FutureTask<View> render = new FutureTask<>(() -> {
            View view = widget.apply(app, new FrameLayout(app));
            view.measure(View.MeasureSpec.makeMeasureSpec(dp(width), View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(dp(height), View.MeasureSpec.EXACTLY));
            view.layout(0, 0, dp(width), dp(height));
            return view;
        });
        InstrumentationRegistry.getInstrumentation().runOnMainSync(render);
        return render.get();
    }

    @Test
    public void balanceFitsBetweenHeaderAndOwner() throws Exception {
        WalletWidgetService.Cards cards = new WalletWidgetService.Cards(app, -1);
        JSONObject bank = new JSONObject().put("name", "Everyday").put("type", "bank")
                .put("amount", "₱15,630.71").put("id", "sample");
        cards.load(new JSONObject().put("owner", "Cova User").put("cards", new JSONArray().put(bank)));
        for (int width : new int[]{240, 360}) {
            View row = render(cards.getViewAt(0), width, width * 19 / 36);
            TextView amount = row.findViewById(R.id.wallet_amount);
            assertEquals("₱15,630.71", amount.getText().toString());
            assertTrue(amount.getHeight() > 0);
            assertTrue(amount.getWidth() > 0 && amount.getWidth() < row.getWidth() * .61f);
            View band = (View) amount.getParent();
            assertTrue(band.getTop() >= row.findViewById(R.id.wallet_header).getBottom());
            assertTrue(band.getBottom() <= row.findViewById(R.id.wallet_footer).getTop());
            if (Build.VERSION.SDK_INT >= 26) {
                assertEquals(TextView.AUTO_SIZE_TEXT_TYPE_UNIFORM, amount.getAutoSizeTextType());
                assertEquals(0, amount.getLayout().getEllipsisCount(0));
            }
        }
    }

    @Test
    public void privacyButtonFollowsTheCenteredStack() throws Exception {
        RemoteViews wallet = new RemoteViews(app.getPackageName(), R.layout.widget_wallet);
        boolean sized = Build.VERSION.SDK_INT >= 31;
        if (Build.VERSION.SDK_INT >= 31) {
            wallet.setViewLayoutHeight(R.id.wallet_stack, 180, TypedValue.COMPLEX_UNIT_DIP);
        }
        View root = render(wallet, 320, 260);
        View stack = root.findViewById(R.id.wallet_stack);
        View hide = root.findViewById(R.id.wallet_hide);
        assertEquals(dp(sized ? 180 : 260), stack.getHeight());
        assertEquals((root.getHeight() - stack.getHeight()) / 2, stack.getTop());
        assertEquals(stack.getTop() + dp(20), hide.getTop());
        assertEquals(dp(48), hide.getWidth());
        assertTrue(hide.getBottom() <= stack.getBottom());
    }

    @Test
    public void calendarDescribesItsVisibleState() throws Exception {
        RemoteViews calendar = WidgetDetails.render(app, "calendar", new JSONObject(), "", new Bundle());
        View month = render(calendar, 320, 180).findViewById(R.id.widget_month);
        assertEquals(View.VISIBLE, month.getVisibility());
        assertEquals("No marked dates", month.getContentDescription().toString());
    }
}
