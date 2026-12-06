package pl.solorz.homesecurity;

import android.content.Context;
import android.util.AttributeSet;
import android.view.MotionEvent;
import android.view.ViewConfiguration;
import android.widget.FrameLayout;

/** Intercepts deliberate horizontal turns, while vertical scrolling belongs to the parent. */
public final class BookSwipeLayout extends FrameLayout {
    interface PageSwipe { void onSwipe(boolean left); }
    private final int slop;
    private final float threshold;
    private PageSwipe listener;
    private boolean enabled, tracking;
    private float startX, startY;

    public BookSwipeLayout(Context context, AttributeSet attrs) {
        super(context, attrs);
        slop = ViewConfiguration.get(context).getScaledTouchSlop();
        threshold = 52 * getResources().getDisplayMetrics().density;
    }
    void setPageSwipe(PageSwipe listener) { this.listener = listener; }
    void setSwipeEnabled(boolean enabled) { this.enabled = enabled; }

    @Override public boolean onInterceptTouchEvent(MotionEvent event) {
        if (!enabled) return false;
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                startX = event.getX();
                startY = event.getY();
                tracking = false;
                break;
            case MotionEvent.ACTION_MOVE:
                return beginHorizontal(event);
            case MotionEvent.ACTION_CANCEL:
            case MotionEvent.ACTION_POINTER_DOWN:
                tracking = false;
                break;
            default: break;
        }
        return false;
    }

    private boolean beginHorizontal(MotionEvent event) {
        float dx = Math.abs(event.getX() - startX);
        float dy = Math.abs(event.getY() - startY);
        if (event.getPointerCount() != 1 || dx <= slop || dx <= dy * 1.35f) return false;
        tracking = true;
        getParent().requestDisallowInterceptTouchEvent(true);
        return true;
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        if (!enabled && !tracking) return false;
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                startX = event.getX(); startY = event.getY(); tracking = false; return true;
            case MotionEvent.ACTION_MOVE:
                if (!tracking) beginHorizontal(event);
                return true;
            case MotionEvent.ACTION_UP:
                float dx = event.getX() - startX;
                float dy = event.getY() - startY;
                boolean turn = tracking && Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.35f;
                tracking = false;
                if (turn && listener != null) listener.onSwipe(dx < 0);
                else performClick();
                return true;
            case MotionEvent.ACTION_POINTER_DOWN:
            case MotionEvent.ACTION_CANCEL:
                tracking = false; return true;
            default: return true;
        }
    }

    @Override public boolean performClick() { return super.performClick(); }
}
