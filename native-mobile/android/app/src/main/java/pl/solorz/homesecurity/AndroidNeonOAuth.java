package pl.solorz.homesecurity;

import android.content.Intent;
import android.content.pm.verify.domain.DomainVerificationManager;
import android.content.pm.verify.domain.DomainVerificationUserState;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.webkit.WebView;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.lang.ref.WeakReference;
import java.util.Collections;
import org.json.JSONObject;

/** Keeps the authorization challenge in the original WebView. Never persists a verifier or a session. */
final class AndroidNeonOAuth {
    private static final String ORIGIN = NavigationPolicy.ORIGIN;
    private static final String CHANNEL = "HomeSecurityAndroidOAuth";
    private static final long TIMEOUT_MS = 180_000;
    private static WeakReference<AndroidNeonOAuth> active = new WeakReference<>(null);
    private final MainActivity owner;
    private final WebView web;
    private String pendingState;
    private long started;
    private JavaScriptReplyProxy reply;

    private AndroidNeonOAuth(MainActivity owner, WebView web) {
        this.owner = owner;
        this.web = web;
    }

    private static boolean verified(MainActivity owner) {
        if (!BuildConfig.ENABLE_ANDROID_NEON_OAUTH || Build.VERSION.SDK_INT < 31) return false;
        try {
            DomainVerificationManager manager = owner.getSystemService(DomainVerificationManager.class);
            if (manager == null) return false;
            DomainVerificationUserState state = manager.getDomainVerificationUserState(owner.getPackageName());
            return state != null && state.isLinkHandlingAllowed() && Integer.valueOf(
                DomainVerificationUserState.DOMAIN_STATE_VERIFIED
            ).equals(state.getHostToStateMap().get(AndroidNeonOAuthPolicy.APP_HOST));
        } catch (Exception ignored) { return false; }
    }

    static AndroidNeonOAuth attach(MainActivity owner, WebView web) {
        if (!verified(owner) || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return null;
        AndroidNeonOAuth handoff = new AndroidNeonOAuth(owner, web);
        WebViewCompat.addWebMessageListener(web, CHANNEL, Collections.singleton(ORIGIN),
            (view, message, sourceOrigin, mainFrame, proxy) -> {
                if (!mainFrame || view != web || !ORIGIN.equals(sourceOrigin.toString())
                     || !AndroidNeonOAuthPolicy.ownerPanel(web.getUrl())) return;
                String raw;
                try { raw = message.getData(); } catch (RuntimeException ignored) { return; }
                handoff.message(raw, proxy);
            });
        return handoff;
    }

    private void message(String raw, JavaScriptReplyProxy endpoint) {
        if (raw == null || raw.length() > 4096) return;
        try {
            JSONObject request = new JSONObject(raw);
            String state = request.optString("state");
            if (!AndroidNeonOAuthPolicy.state(state)) return;
            if ("cancel".equals(request.optString("type"))) {
                if (state.equals(pendingState)) cancel();
                return;
            }
            if (!"open".equals(request.optString("type")) || request.length() != 3) return;
            String url = request.optString("url");
            if (!verified(owner) || !AndroidNeonOAuthPolicy.authorize(url) ||
                (pendingState != null && SystemClock.elapsedRealtime() - started <= TIMEOUT_MS)) {
                respond(endpoint, state, null);
                return;
            }
            pendingState = state;
            started = SystemClock.elapsedRealtime();
            reply = endpoint;
            active = new WeakReference<>(this);
            try {
                owner.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    .addCategory(Intent.CATEGORY_BROWSABLE));
            } catch (RuntimeException ignored) {
                cancel();
                respond(endpoint, state, null);
            }
        } catch (Exception ignored) { /* Reject malformed bridge messages without leaking their contents. */ }
    }

    void cancel() {
        pendingState = null;
        started = 0;
        reply = null;
        if (active.get() == this) active.clear();
    }

    private static void respond(JavaScriptReplyProxy proxy, String state, String verifier) {
        try {
            JSONObject message = new JSONObject().put("type", "result").put("state", state);
            if (verifier != null) message.put("verifier", verifier);
            proxy.postMessage(message.toString());
        } catch (Exception ignored) { /* The originating document may have been destroyed. */ }
    }

    static boolean acceptAppLink(String url) {
        AndroidNeonOAuth handoff = active.get();
        if (handoff == null || !verified(handoff.owner) || handoff.pendingState == null) return false;
        if (SystemClock.elapsedRealtime() - handoff.started > TIMEOUT_MS ||
            !AndroidNeonOAuthPolicy.ownerPanel(handoff.web.getUrl())) {
            handoff.cancel();
            return false;
        }
        String state = handoff.pendingState;
        String verifier = AndroidNeonOAuthPolicy.callbackVerifier(url, state);
        if (verifier == null) return false;
        JavaScriptReplyProxy outgoing = handoff.reply;
        handoff.cancel(); // Consume before redemption; replay cannot reuse the bridge.
        respond(outgoing, state, verifier);
        return true;
    }
}
