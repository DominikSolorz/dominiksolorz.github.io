package pl.solorz.homesecurity;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.util.AttributeSet;
import android.view.View;

/** Offline illustration: a warm house in snow, engraved into the December cover. */
public final class WinterCoverArt extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF frame = new RectF(2, 2, 598, 276);
    private static final int CREAM = 0xfff9dfac;
    private static final int SNOW = 0xffdce9e7;
    private static final int PINE = 0xff153e39;

    public WinterCoverArt(Context context, AttributeSet attrs) { super(context, attrs); }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        int width = View.MeasureSpec.getSize(widthSpec);
        float density = getResources().getDisplayMetrics().density;
        int height = Math.min(Math.round(width * .46f), Math.round(220 * density));
        setMeasuredDimension(resolveSize(width, widthSpec), resolveSize(height, heightSpec));
    }

    @Override protected void onDraw(Canvas canvas) {
        if (getWidth() == 0 || getHeight() == 0) return;
        canvas.save();
        canvas.scale(getWidth() / 600f, getHeight() / 278f);
        path.reset();
        path.addRoundRect(frame, 23, 23, Path.Direction.CW);
        canvas.clipPath(path);
        p.setShader(new LinearGradient(0, 0, 0, 239, 0xff14212c, 0xff405d57, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, 600, 278, p);
        p.setShader(new RadialGradient(457, 68, 109, new int[] {0x93f8d7a1, 0x00f8d7a1}, null, Shader.TileMode.CLAMP));
        canvas.drawCircle(457, 68, 109, p);
        p.setShader(null);
        fill(CREAM);
        canvas.drawCircle(457, 68, 30, p);
        for (int i = 0; i < 53; i++) {
            float x = 14 + (i * 193 % 566), y = 11 + (i * 73 % 164);
            if ((x - 457) * (x - 457) + (y - 68) * (y - 68) < 1120) continue;
            fill(i % 5 == 0 ? 0xbafde6af : 0x7ae1efed);
            canvas.drawCircle(x, y, i % 5 == 0 ? 1.8f : .85f, p);
        }
        star(canvas, 344, 54, 7);
        star(canvas, 119, 43, 10);
        star(canvas, 553, 107, 6);
        shape(canvas, 0xff69817f, 0,189, 89,139, 131,164, 222,114, 302,157, 371,111, 474,169, 574,128, 600,166, 600,278, 0,278);
        shape(canvas, 0xffa0b7b4, 89,139, 132,164, 101,157, 88,151, 70,154);
        shape(canvas, 0xffa0b7b4, 222,114, 270,141, 232,132, 220,124, 198,134);
        shape(canvas, 0xffa0b7b4, 371,111, 418,137, 381,131, 368,121, 350,131);
        shape(canvas, 0xffbacdcb, 0,204, 76,186, 152,198, 250,172, 353,188, 450,174, 600,197, 600,278, 0,278);
        pine(canvas, 85, 224, 59, 0xff41665e);
        pine(canvas, 147, 225, 85, 0xff37574e);
        pine(canvas, 492, 225, 75, 0xff37574e);
        pine(canvas, 549, 234, 103, 0xff2a5147);
        fill(SNOW);
        path.reset();
        path.moveTo(0, 224); path.cubicTo(105, 199, 183, 226, 270, 218);
        path.cubicTo(420, 203, 486, 215, 600, 207); path.lineTo(600, 278); path.lineTo(0, 278);
        path.close(); canvas.drawPath(path, p);
        fill(0xffc7dad7);
        canvas.drawOval(153, 244, 486, 283, p);
        shape(canvas, 0xff7a483c, 253,153, 371,153, 371,235, 253,235);
        shape(canvas, 0xff594442, 246,157, 311,110, 380,156);
        shape(canvas, SNOW, 238,156, 311,105, 389,155, 379,157, 312,116, 248,160);
        fill(0xff5d3b39);
        canvas.drawRect(347, 116, 358, 138, p);
        fill(0xffd7e3de);
        canvas.drawRect(346, 114, 360, 119, p);
        glow(canvas, 277, 184); glow(canvas, 346, 184);
        window(canvas, 267, 174); window(canvas, 336, 174);
        fill(0xff34282c);
        canvas.drawRoundRect(299, 195, 322, 235, 4, 4, p);
        fill(0xffedb473); canvas.drawCircle(316, 219, 1.7f, p);
        fill(SNOW);
        canvas.drawRoundRect(246, 232, 377, 238, 3, 3, p);
        pine(canvas, 46, 267, 126, PINE);
        pine(canvas, 110, 262, 87, PINE);
        pine(canvas, 520, 269, 98, 0xff214b41);
        pine(canvas, 567, 273, 141, PINE);
        for (int i = 0; i < 24; i++) {
            fill(0x9ffffdf4);
            canvas.drawCircle(18 + i * 139 % 564, 98 + i * 61 % 164, 1.0f + i % 3 * .45f, p);
        }
        p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(3.2f); p.setColor(0xffc49760);
        canvas.drawRoundRect(frame, 23, 23, p);
        p.setStyle(Paint.Style.FILL);
        canvas.restore();
    }

    private void fill(int color) { p.setStyle(Paint.Style.FILL); p.setColor(color); }

    private void shape(Canvas c, int color, float... xy) {
        path.reset(); path.moveTo(xy[0], xy[1]);
        for (int i = 2; i < xy.length; i += 2) path.lineTo(xy[i], xy[i+1]);
        path.close(); fill(color); c.drawPath(path, p);
    }

    private void pine(Canvas c, float x, float y, float h, int color) {
        float w = h * .31f;
        fill(0xff594840); c.drawRect(x - h*.033f, y - h*.13f, x + h*.033f, y, p);
        shape(c, color, x,y-h, x-w*.50f,y-h*.51f, x-w*.21f,y-h*.54f, x-w*.77f,y-h*.30f,
                x-w*.39f,y-h*.33f, x-w,y-h*.10f, x,y-h*.15f, x+w,y-h*.10f, x+w*.39f,y-h*.33f,
                x+w*.77f,y-h*.30f, x+w*.21f,y-h*.54f, x+w*.50f,y-h*.51f);
        shape(c, 0xa2e6eeea, x,y-h*.95f, x-w*.23f,y-h*.66f, x,y-h*.72f, x+w*.16f,y-h*.67f);
        shape(c, 0x77dce8df, x-w*.56f,y-h*.42f, x,y-h*.47f, x+w*.49f,y-h*.43f, x,y-h*.53f);
    }

    private void glow(Canvas c, float x, float y) {
        p.setShader(new RadialGradient(x, y, 34, 0x84f9c977, Color.TRANSPARENT, Shader.TileMode.CLAMP));
        c.drawCircle(x,y,34,p);
        p.setShader(null);
    }

    private void window(Canvas c, float x, float y) {
        fill(0xff553935); c.drawRoundRect(x - 2, y - 2, x + 23, y + 23, 3, 3, p);
        fill(0xffffd888); c.drawRoundRect(x, y, x + 21, y + 21, 2, 2, p);
        fill(0xff94614a); c.drawRect(x + 9.5f,y,x + 11.5f,y + 21,p);
        c.drawRect(x,y + 9.5f,x + 21,y + 11.5f,p);
    }

    private void star(Canvas c, float x, float y, float r) {
        shape(c, CREAM, x,y-r, x+r*.23f,y-r*.22f, x+r*.66f,y, x+r*.23f,y+r*.22f,
                x,y+r, x-r*.23f,y+r*.22f, x-r*.66f,y, x-r*.23f,y-r*.22f);
    }
}
