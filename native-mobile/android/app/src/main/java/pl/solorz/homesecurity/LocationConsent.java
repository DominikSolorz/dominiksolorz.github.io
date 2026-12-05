package pl.solorz.homesecurity;

import java.net.URI;

/** Foreground WebView geolocation decision. Never retains coordinates or an origin grant. */
final class LocationConsent {
    interface Decision { void resolve(boolean allow); }
    private Decision pending;
    private String pendingPage;
    private boolean requesting;

    static boolean allowed(String origin, String page) {
        if (!(NavigationPolicy.ORIGIN.equals(origin) || (NavigationPolicy.ORIGIN + ":443").equals(origin))) return false;
        if (!NavigationPolicy.isPanel(page)) return false;
        try { return "/kamera/panel.html".equals(new URI(page).getPath()); }
        catch (Exception ignored) { return false; }
    }

    /** Returns true only when the app must display Android's runtime permission prompt. */
    boolean request(String origin, String page, boolean permission, Decision decision) {
        if (!allowed(origin, page) || requesting) { decision.resolve(false); return false; }
        if (permission) { decision.resolve(true); return false; }
        requesting = true;
        pending = decision;
        pendingPage = page;
        return true;
    }

    void result(boolean granted, String page) {
        requesting = false;
        Decision decision = pending;
        String oldPage = pendingPage;
        pending = null; pendingPage = null;
        if (decision != null) decision.resolve(granted && oldPage.equals(page));
    }

    void cancel(boolean notify) {
        Decision decision = pending;
        pending = null; pendingPage = null;
        // An already visible OS permission dialog can return later. Ignore its answer.
        if (notify && decision != null) decision.resolve(false);
    }
}
