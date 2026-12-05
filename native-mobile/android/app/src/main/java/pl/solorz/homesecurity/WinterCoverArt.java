package pl.solorz.homesecurity;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.view.View;

/** A quiet center between the native title and the button, exposing the full-bleed illustration. */
public final class WinterCoverArt extends View {
    public WinterCoverArt(Context context, AttributeSet attrs) { super(context, attrs); }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        float dp = getResources().getDisplayMetrics().density;
        int width = View.MeasureSpec.getSize(widthSpec);
        // Keep the book's portrait ratio on narrow screens; large system lettering can still wrap.
        int sceneHeight = Math.round(Math.max(122 * dp, (width + 48 * dp) * 1.24f - 123 * dp));
        setMeasuredDimension(resolveSize(width, widthSpec), resolveSize(sceneHeight, heightSpec));
    }

    static Drawable jacket(Context context) {
        Bitmap illustration = BitmapFactory.decodeResource(context.getResources(), R.drawable.winter_book_illustration);
        if (illustration == null) return context.getDrawable(R.drawable.book_winter_cover);
        return new Jacket(illustration, context.getResources().getDisplayMetrics().density);
    }

    private static final class Jacket extends Drawable {
        private final Bitmap illustration;
        private final float dp;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private final Path clip = new Path();
        private final RectF front = new RectF();
        private int opacity = 255;

        Jacket(Bitmap illustration, float dp) {
            this.illustration = illustration;
            this.dp = dp;
        }

        @Override public void draw(Canvas c) {
            Rect bounds = getBounds();
            front.set(bounds.left, bounds.top, bounds.right - 4 * dp, bounds.bottom - 7 * dp);
            if (front.width() < 1 || front.height() < 1) return;
            p.setShader(null);
            p.setColor(0xff162a27);
            p.setAlpha(opacity);
            c.drawRoundRect(front.left + 4 * dp, front.top + 6 * dp,
                    front.right + 4 * dp, front.bottom + 7 * dp, 17 * dp, 17 * dp, p);
            p.setColor(0xffd0b988);
            p.setAlpha(opacity);
            c.drawRoundRect(front.left + 2 * dp, front.top + 3 * dp,
                    front.right + 2 * dp, front.bottom + 4 * dp, 16 * dp, 16 * dp, p);
            c.save();
            clip.reset(); clip.addRoundRect(front, 16 * dp, 16 * dp, Path.Direction.CW);
            c.clipPath(clip);
            p.setAlpha(opacity);
            c.drawBitmap(illustration, null, front, p);
            // The one outer outline is painted into the original picture; scrims only improve text contrast.
            p.setShader(new LinearGradient(0, front.top, 0, front.bottom,
                    new int[] {0x3e071a16, 0x00071a16, 0x00071a16, 0x65071a16},
                    new float[] {0, .35f, .73f, 1}, Shader.TileMode.CLAMP));
            c.drawRect(front, p);
            p.setShader(null);
            c.restore();
        }

        @Override public void setAlpha(int alpha) { opacity = alpha; invalidateSelf(); }
        @Override public void setColorFilter(ColorFilter filter) { p.setColorFilter(filter); invalidateSelf(); }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}
