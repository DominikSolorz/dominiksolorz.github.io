package pl.solorz.homesecurity;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.view.View;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.widget.Button;
import android.widget.TextView;

/** Public onboarding book only. It never routes or renders the protected camera surface. */
final class NativeBook {
    static final int TURN_MILLIS = 2000;
    private static final int[] TITLES = {
        R.string.book_first_title, R.string.book_second_title, R.string.book_third_title, R.string.book_fourth_title
    };
    private static final int[] TEXTS = {
        R.string.book_first_text, R.string.book_second_text, R.string.book_third_text, R.string.book_fourth_text
    };
    private static final int[] ACTIONS = {
        0, R.string.book_second_action, R.string.book_third_action, R.string.book_fourth_action
    };
    interface OnAction { void open(int page); }

    private final Activity host;
    private final View stage, cover, reader, shortcuts;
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
        stage.setCameraDistance(4200 * host.getResources().getDisplayMetrics().density);
        open.setOnClickListener(v -> turnTo(0));
        next.setOnClickListener(v -> turnTo(page + 1));
        previous.setOnClickListener(v -> { if (page > 0) turnTo(page - 1); });
        host.findViewById(R.id.nativeBookClose).setOnClickListener(v -> turnTo(-1));
        action.setOnClickListener(v -> { if (running == null && page >= 0) actions.open(page); });
        render(-1);
    }
    int page() { return page; }
    void restore(int index) { render(index >= -1 && index < TITLES.length ? index : -1); }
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
        if (index < 0) return;
        if(wasCover)((android.widget.ScrollView)host.findViewById(R.id.homeScreen)).scrollTo(0,0);
        counter.setText(host.getString(R.string.book_counter, index + 1, TITLES.length));
        heading.setText(TITLES[index]);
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
        if (!ValueAnimator.areAnimatorsEnabled() || stage.getWidth() == 0) {
            render(target); announce(); return;
        }
        final boolean forward = target > page;
        final boolean receivesFromLeft = stage.getLayoutDirection() == View.LAYOUT_DIRECTION_RTL ? !forward : forward;
        final float sign = receivesFromLeft ? -1f : 1f;
        stage.setPivotX(receivesFromLeft ? 0f : stage.getWidth());
        stage.setPivotY(stage.getHeight() * .5f);
        ValueAnimator turn = ValueAnimator.ofFloat(0f, 1f);
        running = turn;
        turn.setDuration(TURN_MILLIS);
        turn.setInterpolator(new AccelerateDecelerateInterpolator());
        turn.addUpdateListener(a -> {
            float t = (float) a.getAnimatedValue();
            if (t >= .5f && page != target) render(target);
            stage.setRotationY(sign * (t < .5f ? 180f * t : 180f * (t - 1f)));
            stage.setAlpha(1f - .21f * (1f - Math.abs(t * 2f - 1f)));
        });
        turn.addListener(new AnimatorListenerAdapter() {
            @Override public void onAnimationCancel(Animator animation) { stage.setRotationY(0); stage.setAlpha(1); }
            @Override public void onAnimationEnd(Animator animation) {
                stage.setRotationY(0); stage.setAlpha(1);
                if (running == turn) running = null;
                announce();
            }
        });
        turn.start();
    }
}
