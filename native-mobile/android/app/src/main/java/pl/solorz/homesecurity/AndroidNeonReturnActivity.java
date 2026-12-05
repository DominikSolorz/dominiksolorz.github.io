package pl.solorz.homesecurity;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** Only verified HTTPS links matching the currently active attempt are accepted. */
public final class AndroidNeonReturnActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent incoming = getIntent();
        if (Intent.ACTION_VIEW.equals(incoming.getAction()) &&
            AndroidNeonOAuth.acceptAppLink(incoming.getDataString())) {
            // Foreground the existing WebView. Do not copy the callback URI or verifier.
            startActivity(new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        }
        finish();
    }
}
