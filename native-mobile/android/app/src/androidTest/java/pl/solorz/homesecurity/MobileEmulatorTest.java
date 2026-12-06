package pl.solorz.homesecurity;

import android.content.Context;
import android.content.Intent;
import android.graphics.Rect;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.UiObject2;
import androidx.test.uiautomator.Until;
import org.junit.Test;
import org.junit.Before;
import org.junit.After;
import androidx.test.runner.lifecycle.ActivityLifecycleCallback;
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry;
import androidx.test.runner.lifecycle.Stage;
import org.junit.FixMethodOrder;
import org.junit.runners.MethodSorters;
import org.junit.runner.RunWith;
import java.io.File;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class MobileEmulatorTest {
    private final Context context=InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final UiDevice device=UiDevice.getInstance(InstrumentationRegistry.getInstrumentation());
    private final AtomicBoolean privacyGuardObserved=new AtomicBoolean();
    private ActivityLifecycleCallback screenshotLifecycle;
    @Before public void observePrivacyBeforeCapturingFreshTestScreens() {
        // Instrumentation only; no screenshot override is shipped inside the app APK.
        screenshotLifecycle=(activity,stage)->{
            if(activity instanceof MainActivity && stage==Stage.CREATED) {
                assertTrue("App must protect real sessions",(activity.getWindow().getAttributes().flags&WindowManager.LayoutParams.FLAG_SECURE)!=0);
                privacyGuardObserved.set(true);
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        };
        InstrumentationRegistry.getInstrumentation().runOnMainSync(()->ActivityLifecycleMonitorRegistry.getInstance().addLifecycleCallback(screenshotLifecycle));
    }
    @After public void removeScreenshotInstrumentation() {
        InstrumentationRegistry.getInstrumentation().runOnMainSync(()->ActivityLifecycleMonitorRegistry.getInstance().removeLifecycleCallback(screenshotLifecycle));
    }
    private File proofDirectory() {
        File directory=new File(context.getFilesDir(),"emulator-proof");directory.mkdirs();return directory;
    }
    private ActivityScenario<MainActivity> launch(boolean fixture) {
        return ActivityScenario.launch(new Intent(context,MainActivity.class).putExtra("hsEmulatorFixture",fixture));
    }
    private UiObject2 control(String id) {
        UiObject2 object=device.wait(Until.findObject(By.res(context.getPackageName(),id)),5000);
        if(object==null && device.hasObject(By.text("Pixel Launcher isn't responding"))) {
            // An observed emulator launcher ANR, never an ANR from our app.
            UiObject2 close=device.findObject(By.res("android","aerr_close"));
            if(close!=null) { System.out.println("EMULATOR_LAUNCHER_ANR_CLOSED");close.click(); }
            object=device.wait(Until.findObject(By.res(context.getPackageName(),id)),10000);
        }
        if(object==null) {
            try { device.dumpWindowHierarchy(new File(proofDirectory(),"missing-"+id+".xml"));device.takeScreenshot(new File(proofDirectory(),"missing-"+id+".png")); }
            catch(Exception ignored) {}
            System.out.println("ACTIVE_PACKAGE="+device.getCurrentPackageName());
        }
        assertNotNull("Missing visible control: "+id,object); return object;
    }
    private void waitFor(Callable<Boolean> condition,long timeout) throws Exception {
        long end=SystemClock.uptimeMillis()+timeout;
        while(SystemClock.uptimeMillis()<end) { if(condition.call())return; SystemClock.sleep(100); }
        fail("Condition did not become true within "+timeout+" ms");
    }
    private void waitForNetwork() throws Exception {
        android.net.ConnectivityManager manager=(android.net.ConnectivityManager)context.getSystemService(Context.CONNECTIVITY_SERVICE);
        waitFor(()->{
            android.net.Network network=manager.getActiveNetwork();
            android.net.NetworkCapabilities capabilities=manager.getNetworkCapabilities(network);
            return capabilities!=null && capabilities.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && capabilities.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        },30000);
    }
    private boolean supportedEngine() { return MainActivity.supportsCurrentWebView(); }
    private void assertUpdateScreen(ActivityScenario<MainActivity> scenario) throws Exception {
        waitFor(()->visible(scenario,R.id.errorScreen),10000);
        scenario.onActivity(a->assertEquals(a.getString(R.string.engine_update_title),((android.widget.TextView)a.findViewById(R.id.errorTitle)).getText().toString()));
        capture(scenario,"07-outdated-system-component");
    }
    private boolean visible(ActivityScenario<MainActivity> scenario,int id) {
        AtomicBoolean shown=new AtomicBoolean();scenario.onActivity(a->shown.set(a.findViewById(id).isShown()));return shown.get();
    }
    private String js(ActivityScenario<MainActivity> scenario,String script) throws Exception {
        AtomicReference<String> result=new AtomicReference<>();scenario.onActivity(a->((WebView)a.findViewById(R.id.ownerWeb)).evaluateJavascript(script,result::set));
        waitFor(()->result.get()!=null,10000);return result.get();
    }
    private void capture(ActivityScenario<MainActivity> scenario,String name) throws Exception {
        assertTrue("Privacy guard must be verified before test capture",privacyGuardObserved.get());
        device.waitForIdle(2000);
        File out=new File(proofDirectory(),name+".png");
        if(!device.takeScreenshot(out)) { SystemClock.sleep(500); assertTrue("Could not save screenshot",device.takeScreenshot(out)); }
    }
    @Test public void a_nativePhoneHomeAndNavigation() throws Exception {
        try(ActivityScenario<MainActivity> scenario=launch(true)) {
            assertTrue(visible(scenario,R.id.homeScreen));assertFalse(visible(scenario,R.id.ownerWeb));
            scenario.onActivity(a->{
                float density=a.getResources().getDisplayMetrics().density;
                assertTrue("Use phone-sized emulator",a.findViewById(R.id.nativeRoot).getWidth()/density<600);
                for(int id:new int[]{R.id.navHome,R.id.navRecordings,R.id.navAccount}) {
                    View v=a.findViewById(id);assertTrue("Touch target height",v.getHeight()/density>=48);assertTrue("Touch target width",v.getWidth()/density>=48);
                }
                WebView w=a.findViewById(R.id.ownerWeb);
                assertFalse(w.getSettings().getAllowFileAccess());assertFalse(w.getSettings().getAllowContentAccess());
                assertEquals(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW,w.getSettings().getMixedContentMode());
            });
            capture(scenario,"01-native-home");
            if(!supportedEngine()) { control("navRecordings").click();assertUpdateScreen(scenario);control("errorGoHome").click();return; }
            control("navRecordings").click();waitFor(()->visible(scenario,R.id.ownerWeb)&&!visible(scenario,R.id.panelLoading),20000);
            waitFor(()->"true".equals(js(scenario,"document.body.dataset.mobileView==='recordings'")),20000);
            control("navAccount").click();waitFor(()->!visible(scenario,R.id.panelLoading),20000);
            waitFor(()->"true".equals(js(scenario,"document.body.dataset.mobileView==='menu'")),20000);
            control("navHome").click();
            waitFor(()->"true".equals(js(scenario,"document.body.dataset.mobileView==='home'")),20000);
            control("navAccount").click();
            waitFor(()->"true".equals(js(scenario,"document.body.dataset.mobileView==='menu'")),20000);
            assertEquals("true",js(scenario,"typeof window.hsMobileBack==='function' && location.origin==='https://dominiksolorz.github.io' && location.pathname.startsWith('/kamera/') && new URLSearchParams(location.search).get('lang')==='en'"));
            // Exercise the same native callback registered for Android back without depending on emulator key injection.
            scenario.onActivity(a->a.getOnBackPressedDispatcher().onBackPressed());
            waitFor(()->"true".equals(js(scenario,"document.body.dataset.mobileView==='home'")),20000);
            device.pressBack();waitFor(()->visible(scenario,R.id.homeScreen),10000);
        }
    }
    @Test public void b_syntheticWebRtcVideoAndResponsivePanel() throws Exception {
        try(ActivityScenario<MainActivity> scenario=launch(true)) {
            control("navHome").click();
            if(!supportedEngine()) { assertUpdateScreen(scenario); return; }
            waitFor(()->!visible(scenario,R.id.panelLoading),20000);
            UiObject2 start=device.wait(Until.findObject(By.text("Uruchom test mediów")),15000);assertNotNull("Web media test button",start);start.click();
            try { waitFor(()->"true".equals(js(scenario,"Boolean(window.testMedia&&window.testMedia.ready&&window.testMedia.decoded>5&&document.getElementById('testRemote').videoWidth>0)")),30000); }
            finally { System.out.println("MEDIA_DIAGNOSTICS="+js(scenario,"JSON.stringify({test:window.testMedia,time:document.getElementById('testRemote').currentTime,width:document.getElementById('testRemote').videoWidth})")); capture(scenario,"02-media-diagnostics"); }
            assertEquals("true",js(scenario,"document.documentElement.scrollWidth<=innerWidth+1"));
            assertEquals("true",js(scenario,"innerWidth<600"));capture(scenario,"02-webrtc-test-video");
        }
    }
    @Test public void c_smallScreenLargeTextAndLandscape() throws Exception {
        try {
            device.executeShellCommand("wm size 720x1280");device.executeShellCommand("wm density 320");device.executeShellCommand("settings put system font_scale 1.3");
            try(ActivityScenario<MainActivity> scenario=launch(true)) {
                control("navHome");capture(scenario,"03-small-phone-large-text");
                scenario.onActivity(a->{Rect rect=new Rect();for(int id:new int[]{R.id.navHome,R.id.navRecordings,R.id.navAccount})assertTrue(a.findViewById(id).getGlobalVisibleRect(rect));});
                device.setOrientationLeft();device.waitForIdle(2000);control("navHome").click();waitFor(()->!visible(scenario,R.id.panelLoading),20000);
                capture(scenario,"04-landscape-panel");
                scenario.moveToState(androidx.lifecycle.Lifecycle.State.CREATED);scenario.moveToState(androidx.lifecycle.Lifecycle.State.RESUMED);
                assertTrue(privacyGuardObserved.get());
            }
        } finally { device.setOrientationNatural();device.unfreezeRotation();device.executeShellCommand("wm size reset");device.executeShellCommand("wm density reset");device.executeShellCommand("settings put system font_scale 1.0"); }
    }
    @Test public void d_offlineErrorAndRetry() throws Exception {
        try {
            device.executeShellCommand("svc wifi disable");device.executeShellCommand("svc data disable");
            try(ActivityScenario<MainActivity> scenario=launch(false)) {
                control("navHome").click();waitFor(()->visible(scenario,R.id.errorScreen),30000);capture(scenario,"05-offline-error");
                if(supportedEngine()) { control("retryPanel").click();waitFor(()->visible(scenario,R.id.errorScreen),30000); } else assertUpdateScreen(scenario);
                control("errorGoHome").click();waitFor(()->visible(scenario,R.id.homeScreen),10000);
            }
        } finally { device.executeShellCommand("svc wifi enable");device.executeShellCommand("svc data enable"); if(supportedEngine())waitForNetwork(); }
    }
    @Test public void e_publicLoginLoadsInPhoneViewport() throws Exception {
        if(supportedEngine())waitForNetwork();
        try(ActivityScenario<MainActivity> scenario=launch(false)) {
            control("navHome").click();
            if(!supportedEngine()) { assertUpdateScreen(scenario); return; }
            waitFor(()->!visible(scenario,R.id.panelLoading),45000);
            if(visible(scenario,R.id.errorScreen)) {
                capture(scenario,"06-login-first-load-error");
                control("retryPanel").click();waitFor(()->!visible(scenario,R.id.panelLoading),45000);
            }
            assertFalse("Public login failed to load after restoring network and one native retry",visible(scenario,R.id.errorScreen));
            assertEquals("true",js(scenario,"location.host==='dominiksolorz.github.io'&&innerWidth<600"));
            waitFor(()->"true".equals(js(scenario,"Boolean(document.getElementById('authDialog')&&!document.getElementById('authDialog').hidden&&!document.getElementById('loginForm').hidden)")),30000);
            assertEquals("true",js(scenario,"document.documentElement.scrollWidth<=innerWidth+1"));capture(scenario,"06-real-public-login");
        }
    }
    @Test public void f_tabletLayoutVersionAndHeaderAction() throws Exception {
        try {
            device.executeShellCommand("wm size 1600x2560");
            device.executeShellCommand("wm density 240");
            device.executeShellCommand("settings put system font_scale 1.3");
            try(ActivityScenario<MainActivity> scenario=launch(true)) {
                waitFor(()->visible(scenario,R.id.homeScreen),10000);
                scenario.onActivity(a->{
                    float density=a.getResources().getDisplayMetrics().density;
                    View content=a.findViewById(R.id.homeContent);
                    assertTrue("Tablet content is bounded",content.getWidth()/density<=681);
                    assertTrue("Tablet content is wide enough",content.getWidth()/density>=600);
                    assertEquals(android.widget.LinearLayout.HORIZONTAL,((android.widget.LinearLayout)a.findViewById(R.id.homeCards)).getOrientation());
                    assertEquals(a.getString(R.string.preview_note,BuildConfig.VERSION_NAME),((android.widget.TextView)a.findViewById(R.id.versionNote)).getText().toString());
                    Rect root=new Rect();a.findViewById(R.id.nativeRoot).getGlobalVisibleRect(root);
                    for(int id:new int[]{R.id.navHome,R.id.navRecordings,R.id.navAccount}) {
                        Rect rect=new Rect();assertTrue(a.findViewById(id).getGlobalVisibleRect(rect));
                        assertTrue("Navigation stays on screen",root.contains(rect));
                    }
                });
                capture(scenario,"08-tablet-graphite-interface");
                control("refreshPanel").click();
                if(supportedEngine())waitFor(()->visible(scenario,R.id.ownerWeb),10000);
                else assertUpdateScreen(scenario);
                assertFalse("Header action opens the panel from home",visible(scenario,R.id.homeScreen));
            }
        } finally {
            device.executeShellCommand("wm size reset");
            device.executeShellCommand("wm density reset");
            device.executeShellCommand("settings put system font_scale 1.0");
        }
    }
    private boolean swipeBook(ActivityScenario<MainActivity> scenario, boolean left) {
        Rect rect = new Rect();
        scenario.onActivity(a -> assertTrue(a.findViewById(R.id.nativeBookStage).getGlobalVisibleRect(rect)));
        int inset = rect.width() / 4;
        int from = left ? rect.right - inset : rect.left + inset;
        int to = left ? rect.left + inset : rect.right - inset;
        return device.swipe(from, rect.centerY(), to, rect.centerY(), 20);
    }

    private void waitForBookLeaf(ActivityScenario<MainActivity> scenario, boolean moving) throws Exception {
        waitFor(() -> {
            AtomicBoolean matches = new AtomicBoolean();
            scenario.onActivity(a -> matches.set(("book-turn".equals(
                    a.findViewById(R.id.nativeBookStage).getTag())) == moving));
            return matches.get();
        }, 8000);
    }

    private void captureBookTurn(ActivityScenario<MainActivity> scenario, int button, String name) throws Exception {
        scenario.onActivity(a -> {
            View stage = a.findViewById(R.id.nativeBookStage);
            assertTrue(stage.getWidth() > 0 && stage.getHeight() > 0);
            assertTrue(a.findViewById(button).performClick());
            assertEquals("book-turn", stage.getTag());
            Object state = stage.getTag(R.id.nativeBookStage);
            assertTrue("A real leaf animator must start", state instanceof android.animation.ValueAnimator);
            android.animation.ValueAnimator animation = (android.animation.ValueAnimator) state;
            animation.setCurrentPlayTime(650);
            animation.pause();
        });
        capture(scenario, name);
        scenario.onActivity(a -> {
            Object state = a.findViewById(R.id.nativeBookStage).getTag(R.id.nativeBookStage);
            assertTrue(state instanceof android.animation.ValueAnimator);
            ((android.animation.ValueAnimator) state).resume();
        });
    }

    @Test public void g_nativeBookTurnsAndKeepsDirectMonitoring() throws Exception {
        final String oldScale = device.executeShellCommand("settings get global animator_duration_scale").trim();
        device.executeShellCommand("settings put global animator_duration_scale 1");
        try (ActivityScenario<MainActivity> scenario = launch(true)) {
            java.util.GregorianCalendar january = new java.util.GregorianCalendar(2026, 0, 10);
            java.util.GregorianCalendar december = new java.util.GregorianCalendar(2026, 11, 10);
            assertFalse(NativeBook.isWinter(january));
            assertTrue(NativeBook.isWinter(december));
            assertEquals(NativeBook.isWinter(java.util.Calendar.getInstance()),
                    visible(scenario,R.id.nativeBookWinterArt));
            assertTrue(visible(scenario,R.id.nativeBookCover));
            assertFalse(visible(scenario,R.id.nativeBookReader));
            assertTrue(visible(scenario,R.id.navHome));
            capture(scenario,"09-native-book-cover");
            waitFor(android.animation.ValueAnimator::areAnimatorsEnabled,8000);
            captureBookTurn(scenario,R.id.nativeBookOpen,"09b-native-book-opening-frame");
            waitForBookLeaf(scenario,false);
            assertTrue(visible(scenario,R.id.nativeBookReader));
            scenario.onActivity(a->assertEquals(a.getString(R.string.book_counter,1,4),((android.widget.TextView)a.findViewById(R.id.nativeBookCounter)).getText().toString()));
            assertFalse("No duplicate monitoring card below the open book",visible(scenario,R.id.liveCard));
            scenario.onActivity(a -> {
                View controls = a.findViewById(R.id.nativeBookControls);
                assertSame("Controls are outside the animated snapshot stage",
                        a.findViewById(R.id.nativeBookStage).getParent(), controls.getParent());
                assertEquals(a.getString(R.string.book_close), ((android.widget.Button) a.findViewById(R.id.nativeBookClose)).getText().toString());
            });
            assertEquals(NativeBook.isWinter(java.util.Calendar.getInstance()),
                    visible(scenario,R.id.nativeBookChapterArt));
            assertTrue("Bottom monitoring route stays visible",visible(scenario,R.id.navHome));
            capture(scenario,"10-native-book-paper");
            captureBookTurn(scenario,R.id.nativeBookNext,"10b-native-book-turn-frame");
            waitForBookLeaf(scenario,false);
            scenario.onActivity(a->assertEquals(a.getString(R.string.book_counter,2,4),((android.widget.TextView)a.findViewById(R.id.nativeBookCounter)).getText().toString()));
            capture(scenario,"11-native-book-monitoring-chapter");
            assertTrue(swipeBook(scenario, true));
            waitForBookLeaf(scenario,false);
            scenario.onActivity(a->assertEquals(a.getString(R.string.book_counter,3,4),((android.widget.TextView)a.findViewById(R.id.nativeBookCounter)).getText().toString()));
            capture(scenario,"11b-native-book-private-chapter-after-swipe");
            assertTrue(swipeBook(scenario, false));
            waitForBookLeaf(scenario,false);
            scenario.onActivity(a->assertEquals(a.getString(R.string.book_counter,2,4),((android.widget.TextView)a.findViewById(R.id.nativeBookCounter)).getText().toString()));
            control("nativeBookPrev").click();
            waitForBookLeaf(scenario,false);
            waitFor(()->!visible(scenario,R.id.nativeBookAction),8000);
            control("nativeBookClose").click();
            waitForBookLeaf(scenario,false);
            waitFor(()->visible(scenario,R.id.nativeBookCover),8000);
            control("navHome").click();
            if(supportedEngine())waitFor(()->visible(scenario,R.id.ownerWeb),8000);
            else assertUpdateScreen(scenario);
            assertFalse("Direct navigation must not require opening the book",visible(scenario,R.id.homeScreen));
        } finally {
            if (oldScale.matches("[0-9]+([.][0-9]+)?")) {
                device.executeShellCommand("settings put global animator_duration_scale " + oldScale);
            } else {
                device.executeShellCommand("settings delete global animator_duration_scale");
            }
        }
    }

    @Test public void h_nativeLanguageChangesAllMainControlsAndPersists() throws Exception {
        try (ActivityScenario<MainActivity> scenario = launch(true)) {
            assertEquals("EN", control("nativeLanguage").getText());
            assertEquals("Recordings", control("navRecordings").getText());
            control("nativeLanguage").click();
            device.wait(Until.findObject(By.text("Polski")), 5000).click();
            waitFor(() -> "PL".equals(control("nativeLanguage").getText()), 8000);
            assertEquals("Nagrania", control("navRecordings").getText());
            assertEquals("Więcej", control("navAccount").getText());
            scenario.recreate();
            assertEquals("PL", control("nativeLanguage").getText());
            capture(scenario, "12-native-language-polish");
            control("nativeLanguage").click();
            device.wait(Until.findObject(By.text("English")), 5000).click();
            waitFor(() -> "EN".equals(control("nativeLanguage").getText()), 8000);
            assertEquals("Recordings", control("navRecordings").getText());
            assertEquals("More", control("navAccount").getText());
            capture(scenario, "13-native-language-english");
        }
    }

}
