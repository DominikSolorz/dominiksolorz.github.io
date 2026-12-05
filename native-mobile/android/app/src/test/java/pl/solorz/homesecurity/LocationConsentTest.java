package pl.solorz.homesecurity;

import java.util.ArrayList;
import java.util.List;
import org.junit.Test;
import static org.junit.Assert.*;

public class LocationConsentTest {
    private static final String ORIGIN = NavigationPolicy.ORIGIN;
    private static final String PAGE = NavigationPolicy.view("home");

    @Test public void onlyOfficialSecurePanelCanAsk() {
        assertTrue(LocationConsent.allowed(ORIGIN,PAGE));
        assertTrue(LocationConsent.allowed(ORIGIN+":443",PAGE));
        for (String origin : List.of("http://dominiksolorz.github.io", ORIGIN+".test",
             ORIGIN+"@evil.example", ORIGIN+":444", ORIGIN+"/kamera", "file://")) {
            assertFalse(origin,LocationConsent.allowed(origin,PAGE));
        }
        assertFalse(LocationConsent.allowed(ORIGIN,ORIGIN+"/kamera/index.html"));
        assertFalse(LocationConsent.allowed(ORIGIN,"https://outside.example/kamera/panel.html"));
        assertFalse(LocationConsent.allowed(ORIGIN,null));
    }

    @Test public void androidDenialAndLaterUserRetryAreRespected() {
        LocationConsent flow = new LocationConsent();
        List<Boolean> calls = new ArrayList<>();
        assertTrue(flow.request(ORIGIN, PAGE, false, calls::add));
        assertTrue(calls.isEmpty());
        flow.result(false, PAGE);
        assertEquals(List.of(false),calls);
        assertTrue(flow.request(ORIGIN, PAGE, false,calls::add));
        flow.result(true, PAGE);
        assertEquals(List.of(false,true),calls);
        assertFalse(flow.request(ORIGIN, PAGE, true,calls::add));
        assertEquals(List.of(false,true,true),calls);
    }

    @Test public void navigationAndDuplicateRequestsCannotReusePendingPermission() {
        LocationConsent flow = new LocationConsent();
        List<Boolean> calls = new ArrayList<>();
        assertTrue(flow.request(ORIGIN, PAGE, false,calls::add));
        assertFalse(flow.request(ORIGIN, PAGE, true,calls::add));
        flow.cancel(true);
        flow.result(true,PAGE);
        assertEquals(List.of(false,false),calls);
        assertTrue(flow.request(ORIGIN, PAGE, false,calls::add));
        flow.result(true,NavigationPolicy.view("settings"));
        assertEquals(List.of(false,false,false),calls);
        assertTrue(flow.request(ORIGIN, PAGE, false,calls::add));
        flow.cancel(false);
        flow.result(true,PAGE);
        assertEquals(List.of(false,false,false),calls);
    }
}
