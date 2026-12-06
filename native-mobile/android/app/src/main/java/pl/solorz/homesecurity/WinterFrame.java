package pl.solorz.homesecurity;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.view.ViewGroup;

/** December-only native frame. The WebView and its controls are never painted over. */
final class WinterFrame {
    private static final int DEEP = Color.rgb(9,24,20);
    private WinterFrame() {}

    static GradientDrawable panel(Context context, boolean rounded) {
        float density = context.getResources().getDisplayMetrics().density;
        GradientDrawable result = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{Color.rgb(24,56,44), Color.rgb(12,33,26)});
        result.setCornerRadius(rounded ? 16f * density : 0);
        result.setStroke(Math.max(1, Math.round(density)), Color.rgb(105,88,56));
        return result;
    }

    static void apply(Activity host) {
        int stroke = Math.max(1, Math.round(host.getResources().getDisplayMetrics().density));
        host.findViewById(R.id.nativeRoot).setBackgroundColor(DEEP);
        host.findViewById(R.id.nativeHeader).setBackground(panel(host, false));
        host.findViewById(R.id.nativeBottomNav).setBackground(panel(host, false));
        host.findViewById(R.id.nativeContentFrame).setBackgroundColor(Color.rgb(98,81,53));
        View web = host.findViewById(R.id.ownerWeb);
        ViewGroup.MarginLayoutParams margins = (ViewGroup.MarginLayoutParams) web.getLayoutParams();
        margins.setMargins(stroke, 0, stroke, 0);
        web.setLayoutParams(margins);
        for (int id : new int[]{R.id.homeScreen, R.id.errorScreen}) host.findViewById(id).setBackgroundColor(DEEP);
        for (int id : new int[]{R.id.liveCard, R.id.openRecordings, R.id.openSettings}) {
            host.findViewById(id).setBackground(panel(host, true));
        }
        host.findViewById(R.id.openLive).setBackgroundResource(R.drawable.book_winter_action);
    }
}
