package pl.solorz.homesecurity;

import static org.junit.Assert.*;
import org.junit.Test;

public final class AndroidNeonOAuthPolicyTest {
    private static final String STATE = "ab".repeat(32);
    private static final String CALLBACK = "https://dominiksolorz.github.io/kamera/android-neon-return.html";
    private static final String AUTH = "https://ep-super-water-bh3zxt4a.neonauth.c-10.eu-central-1.aws.neon.tech/homesecurity/auth/sign-in/social/init";

    @Test public void restrictPanelToPrivateNeonOwner() {
        String panel = "https://dominiksolorz.github.io/kamera/panel.html";
        assertTrue(AndroidNeonOAuthPolicy.ownerPanel(panel + "?auth=login&panel=owner&ui=phone&mobileView=recordings&konto=neon"));
        assertFalse(AndroidNeonOAuthPolicy.ownerPanel(panel + "?panel=owner&konto=neon&konto=neon"));
        assertFalse(AndroidNeonOAuthPolicy.ownerPanel(panel + "?panel=owner&konto=neon&%6fdbiorca=other"));
        assertFalse(AndroidNeonOAuthPolicy.ownerPanel("https://elsewhere.invalid/kamera/panel.html?konto=neon&panel=owner"));
    }

    @Test public void callbackRequiresExactRouteAndNonce() {
        String query = "?state="+STATE+"&neon_auth_session_verifier=proof_token";
        assertEquals("proof_token", AndroidNeonOAuthPolicy.callbackVerifier(CALLBACK + query, STATE));
        assertNull(AndroidNeonOAuthPolicy.callbackVerifier(CALLBACK + query, "ba".repeat(32)));
        assertNull(AndroidNeonOAuthPolicy.callbackVerifier(CALLBACK + query + "&state="+STATE, STATE));
        assertNull(AndroidNeonOAuthPolicy.callbackVerifier(CALLBACK + query + "#fragment", STATE));
        assertNull(AndroidNeonOAuthPolicy.callbackVerifier(CALLBACK.replace("https:", "http:") + query, STATE));
        assertNull(AndroidNeonOAuthPolicy.callbackVerifier(CALLBACK.replace("android-neon-return.html", "%61ndroid-neon-return.html") + query, STATE));
    }

    @Test public void onlyNeonSocialInitCanOpenInBrowser() {
        assertTrue(AndroidNeonOAuthPolicy.authorize(AUTH + "?token=sample_token"));
        assertFalse(AndroidNeonOAuthPolicy.authorize(AUTH + "?token=sample_token&url=https://elsewhere.invalid"));
        assertFalse(AndroidNeonOAuthPolicy.authorize(AUTH.replace("https://", "https://u@") + "?token=sample_token"));
    }
}
