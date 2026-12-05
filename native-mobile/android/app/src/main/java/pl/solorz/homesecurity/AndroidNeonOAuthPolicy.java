package pl.solorz.homesecurity;

import java.net.URI;

/** URLs accepted from the initiating panel and from Android App Links. */
final class AndroidNeonOAuthPolicy {
    static final String APP_HOST = "dominiksolorz.github.io";
    static final String CALLBACK_PATH = "/kamera/android-neon-return.html";
    private static final String AUTH_HOST = "ep-super-water-bh3zxt4a.neonauth.c-10.eu-central-1.aws.neon.tech";
    private static final String AUTH_PATH = "/homesecurity/auth/sign-in/social/init";
    private static final String VERIFIER = "neon_auth_session_verifier";
    private AndroidNeonOAuthPolicy() {}

    static boolean state(String value) {
        return value != null && value.matches("[a-f0-9]{64}");
    }

    private static URI exact(String value, String host, String path) {
        if (value == null || value.length() > 4096) return null;
        try {
            URI uri = URI.create(value);
            return "https".equals(uri.getScheme()) && host.equals(uri.getHost())
                && uri.getPort() == -1 && uri.getRawUserInfo() == null
                && uri.getRawFragment() == null && path.equals(uri.getRawPath()) ? uri : null;
        } catch (IllegalArgumentException ignored) { return null; }
    }

    static boolean ownerPanel(String url) {
        URI panel = exact(url, APP_HOST, "/kamera/panel.html");
        if (panel == null || panel.getRawQuery() == null) return false;
        int neon = 0, owner = 0;
        for (String part : panel.getRawQuery().split("&", -1)) {
            if (!part.matches("(?:auth|panel|konto|ui|mobileView|v)=[A-Za-z0-9_-]+")) return false;
            if (part.startsWith("konto=")) { if (!part.equals("konto=neon")) return false; neon++; }
            if (part.startsWith("panel=")) { if (!part.equals("panel=owner")) return false; owner++; }
        }
        return neon == 1 && owner == 1;
    }

    static boolean authorize(String url) {
        URI uri = exact(url, AUTH_HOST, AUTH_PATH);
        return uri != null && uri.getRawQuery() != null
            && uri.getRawQuery().matches("token=[A-Za-z0-9._~-]{8,2048}");
    }

    static String callbackVerifier(String value, String expectedState) {
        URI uri = exact(value, APP_HOST, CALLBACK_PATH);
        if (uri == null || uri.getRawQuery() == null || !state(expectedState)) return null;
        String foundState = null, verifier = null;
        for (String part : uri.getRawQuery().split("&", -1)) {
            String[] entry = part.split("=", 2);
            if (entry.length != 2) return null;
            if ("state".equals(entry[0]) && foundState == null) foundState = entry[1];
            else if (VERIFIER.equals(entry[0]) && verifier == null) verifier = entry[1];
            else return null;
        }
        return expectedState.equals(foundState) && verifier != null
            && verifier.matches("[A-Za-z0-9._~-]{8,2048}") ? verifier : null;
    }
}
