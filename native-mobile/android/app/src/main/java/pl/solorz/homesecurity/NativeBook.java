package pl.solorz.homesecurity;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.GradientDrawable;
import android.widget.FrameLayout;
import android.widget.ImageView;
import java.util.Calendar;
import android.view.View;
import android.view.Gravity;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.Button;
import android.widget.TextView;

/** Public onboarding book only. It never routes or renders the protected camera surface. */
final class NativeBook {
    static final int TURN_MILLIS = 1800;
    private static final int[] TITLES = {
        R.string.book_first_title, R.string.book_second_title, R.string.book_third_title, R.string.book_fourth_title
    };
    private static final int[] TEXTS = {
        R.string.book_first_text, R.string.book_second_text, R.string.book_third_text, R.string.book_fourth_text
    };
    private static final int[] ACTIONS = {
        0, R.string.book_second_action, R.string.book_third_action, R.string.book_fourth_action
    };
    private static final int[] ILLUSTRATIONS = {
        R.drawable.book_chapter_1, R.drawable.book_chapter_2, R.drawable.book_chapter_3, R.drawable.book_chapter_4
    };
    interface OnAction { void open(int page); }

    private final Activity host;
    private final BookSwipeLayout stage;
    private final View cover, reader, shortcuts, close, controls;
    private final ImageView chapterArt;
    private final boolean winter;
    private final Button open, previous, next, action;
    private final TextView counter, heading, body;
    private final OnAction actions;
    private int page = -1;
    private ValueAnimator running;

    NativeBook(Activity host, OnAction actions) {
        this.host = host;
        this.actions = actions;
        stage = host.findViewById(R.id.nativeBookStage);
        cover = host.findViewById(R.id.nativeBookCover);
        reader = host.findViewById(R.id.nativeBookReader);
        shortcuts = host.findViewById(R.id.nativeHomeShortcuts);
        open = host.findViewById(R.id.nativeBookOpen);
        previous = host.findViewById(R.id.nativeBookPrev);
        next = host.findViewById(R.id.nativeBookNext);
        action = host.findViewById(R.id.nativeBookAction);
        counter = host.findViewById(R.id.nativeBookCounter);
        heading = host.findViewById(R.id.nativeBookHeading);
        body = host.findViewById(R.id.nativeBookText);
        close = host.findViewById(R.id.nativeBookClose);
        controls = host.findViewById(R.id.nativeBookControls);
        chapterArt = host.findViewById(R.id.nativeBookChapterArt);
        winter = isWinter(Calendar.getInstance());
        applySeason(winter);
        stage.setPageSwipe(left -> {
            boolean rtl = stage.getLayoutDirection() == View.LAYOUT_DIRECTION_RTL;
            int delta = left != rtl ? 1 : -1;
            if (page >= 0 && page + delta >= 0) turnTo(page + delta);
        });
        open.setOnClickListener(v -> turnTo(0));
        next.setOnClickListener(v -> turnTo(page + 1));
        previous.setOnClickListener(v -> { if (page > 0) turnTo(page - 1); });
        close.setOnClickListener(v -> turnTo(-1));
        action.setOnClickListener(v -> { if (running == null && page >= 0) actions.open(page); });
        render(-1);
    }
    static boolean isWinter(Calendar date) { return date.get(Calendar.MONTH) == Calendar.DECEMBER; }

    private void applySeason(boolean winter) {
        host.findViewById(R.id.nativeBookWinterArt).setVisibility(winter ? View.VISIBLE : View.GONE);
        host.findViewById(R.id.nativeBookWinterRule).setVisibility(winter ? View.VISIBLE : View.GONE);
        if (!winter) return;
        controls.setBackground(WinterFrame.panel(host, true));
        chapterArt.setBackground(WinterFrame.panel(host, true));
        chapterArt.setClipToOutline(true);
        cover.setBackground(WinterCoverArt.jacket(host));
        host.findViewById(R.id.nativeBookCoverMark).setVisibility(View.GONE);
        host.findViewById(R.id.nativeBookCoverDescription).setVisibility(View.GONE);
        TextView winterLabel = host.findViewById(R.id.nativeBookCoverLabel);
        TextView winterTitle = host.findViewById(R.id.homeTitle);
        winterLabel.setGravity(Gravity.CENTER_HORIZONTAL);
        winterLabel.setTextSize(10f);
        winterTitle.setGravity(Gravity.CENTER_HORIZONTAL);
        winterTitle.setTextSize(28f);
        stage.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
            int capped = Math.min(right - left, Math.round(420 * host.getResources().getDisplayMetrics().density));
            FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) cover.getLayoutParams();
            if (capped > 0 && (params.width != capped || params.gravity != Gravity.CENTER_HORIZONTAL)) {
                params.width = capped;
                params.gravity = Gravity.CENTER_HORIZONTAL;
                cover.setLayoutParams(params);
            }
        });
        reader.setBackgroundResource(R.drawable.book_winter_paper);
        open.setBackgroundResource(R.drawable.book_winter_action);
        action.setBackgroundResource(R.drawable.book_winter_action);
        winterLabel.setText(R.string.book_winter_label);
        winterTitle.setText(R.string.book_winter_title);
        open.setText(R.string.book_winter_open);
    }

    int page() { return page; }
    void restore(int index) { if (running != null) running.cancel(); render(index >= -1 && index < TITLES.length ? index : -1); }
    boolean back() {
        if (page < 0 && running == null) return false;
        if (running != null) running.cancel();
        if (page >= 0) turnTo(-1);
        return true;
    }
    void dispose() { if (running != null) running.cancel(); }

    private void render(int index) {
        final boolean wasCover=page<0;
        page = index;
        shortcuts.setVisibility(index < 0 ? View.VISIBLE : View.GONE);
        cover.setVisibility(index < 0 ? View.VISIBLE : View.GONE);
        reader.setVisibility(index < 0 ? View.GONE : View.VISIBLE);
        controls.setVisibility(index < 0 ? View.GONE : View.VISIBLE);
        stage.setSwipeEnabled(index >= 0);
        if (index < 0) { open.setEnabled(true); return; }
        if(wasCover)((android.widget.ScrollView)host.findViewById(R.id.homeScreen)).scrollTo(0,0);
        counter.setText(host.getString(R.string.book_counter, index + 1, TITLES.length));
        heading.setText(TITLES[index]);
        if (winter) {
            chapterArt.setImageResource(ILLUSTRATIONS[index]);
            chapterArt.setVisibility(View.VISIBLE);
        }
        body.setText(TEXTS[index]);
        previous.setEnabled(index > 0);
        next.setEnabled(index + 1 < TITLES.length);
        action.setVisibility(ACTIONS[index] == 0 ? View.GONE : View.VISIBLE);
        if (ACTIONS[index] != 0) action.setText(ACTIONS[index]);
    }
    private void announce() {
        if (page >= 0) stage.announceForAccessibility(counter.getText());
    }
    private void turnTo(int target) {
        if (running != null || target < -1 || target >= TITLES.length || target == page) return;
        final View source = page < 0 ? cover : reader;
        final int width = source.getWidth(), height = source.getHeight();
        if (!ValueAnimator.areAnimatorsEnabled() || width < 1 || height < 1) {
            render(target); announce(); return;
        }
        // Only the old leaf turns; the destination page remains flat and fully laid out.
        final boolean wasCover = page < 0;
        final boolean forward = target > page;
        final boolean leftHinge = (stage.getLayoutDirection() == View.LAYOUT_DIRECTION_RTL) != forward;
        final int oldMinHeight = stage.getMinimumHeight();
        float downsample = Math.min(1f, 1040f / Math.max(width, height));
        final Bitmap face = Bitmap.createBitmap(Math.max(1, Math.round(width * downsample)),
                Math.max(1, Math.round(height * downsample)), Bitmap.Config.ARGB_8888);
        Canvas snapshot = new Canvas(face);
        snapshot.scale(downsample, downsample);
        source.draw(snapshot);

        final ImageView leaf = new ImageView(host);
        leaf.setScaleType(ImageView.ScaleType.FIT_XY);
        leaf.setImageBitmap(face);
        leaf.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        leaf.layout(source.getLeft(), source.getTop(), source.getLeft() + width, source.getTop() + height);
        leaf.setCameraDistance(6400f * host.getResources().getDisplayMetrics().density);
        leaf.setPivotX(leftHinge ? 0f : width);
        leaf.setPivotY(height * .53f);
        final GradientDrawable shadow = new GradientDrawable(
                leftHinge ? GradientDrawable.Orientation.LEFT_RIGHT : GradientDrawable.Orientation.RIGHT_LEFT,
                new int[]{0xad2f1e20, 0x104e3624, 0x004e3624});
        shadow.setAlpha(0);
        leaf.setForeground(shadow);
        stage.setMinimumHeight(Math.max(oldMinHeight, height));
        render(target);
        open.setEnabled(false); previous.setEnabled(false); next.setEnabled(false);
        close.setEnabled(false); action.setEnabled(false);
        stage.getOverlay().add(leaf);
        stage.setTag("book-turn");

        ValueAnimator turn = ValueAnimator.ofFloat(0f, 1f);
        running = turn;
        stage.setTag(R.id.nativeBookStage, turn);
        turn.setDuration(TURN_MILLIS);
        turn.setInterpolator(new AccelerateDecelerateInterpolator());
        turn.addUpdateListener(a -> {
            float t = (float) a.getAnimatedValue();
            float swing = Math.min(1f, t / .84f);
            float reveal = Math.max(0f, (t - .78f) / .22f);
            leaf.setRotationY((leftHinge ? -1f : 1f) * 89.2f * swing);
            leaf.setScaleY(1f - .035f * (float) Math.sin(Math.PI * swing));
            leaf.setAlpha(1f - reveal);
            if (wasCover) leaf.setTranslationY(-height * .035f * (float) Math.sin(Math.PI * swing));
            shadow.setAlpha((int) (208 * swing));
        });
        turn.addListener(new AnimatorListenerAdapter() {
            @Override public void onAnimationEnd(Animator animation) {
                if (running != turn) return;
                stage.getOverlay().remove(leaf);
                leaf.setImageDrawable(null);
                stage.setTag(null);
                stage.setTag(R.id.nativeBookStage, null);
                stage.setMinimumHeight(oldMinHeight);
                running = null;
                close.setEnabled(true); action.setEnabled(true);
                open.setEnabled(true);
                previous.setEnabled(page > 0);
                next.setEnabled(page >= 0 && page + 1 < TITLES.length);
                announce();
            }
        });
        turn.start();
    }
}
