package pl.solorz.homesecurity;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends ComponentActivity {
    private WebView web;
    private int fittedHomeWidth=-1;
    private AppUpdater updater;
    private NativeBook book;
    private final MicrophoneAccess microphone = new MicrophoneAccess(this);
    private TextView status;
    private View home, error, loading, bottom;
    private boolean showingHome = true, pageFailed = false, background = false;
    private String currentRoute = "home";
    private boolean engineUpdateRequired=false;
    public static boolean supportsCurrentWebView() {
        android.content.pm.PackageInfo provider=WebView.getCurrentWebViewPackage();
        try { return provider!=null && Integer.parseInt(provider.versionName.split("[.]")[0])>=124; }
        catch(RuntimeException invalidVersion) { return false; }
    }
    @Override protected void attachBaseContext(android.content.Context base) {
        super.attachBaseContext(AppLanguage.localized(base));
    }

    private String panelUrl(String route) {
        return NavigationPolicy.view(route) + "&lang=" + AppLanguage.current(this);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        getWindow().setDecorFitsSystemWindows(false);
        setContentView(R.layout.activity_main);
        android.widget.Button language = findViewById(R.id.nativeLanguage);
        String locale = AppLanguage.current(this);
        language.setText(locale.toUpperCase(java.util.Locale.ROOT));
        language.setContentDescription(getString(R.string.language_selected, AppLanguage.labels()[AppLanguage.selected(this)]));
        language.setOnClickListener(v -> new android.app.AlertDialog.Builder(this)
                .setTitle(R.string.language_choose)
                .setSingleChoiceItems(AppLanguage.labels(), AppLanguage.selected(this), (dialog, selected) -> {
                    dialog.dismiss();
                    if (AppLanguage.choose(this, selected)) recreate();
                })
                .setNegativeButton(android.R.string.cancel, null).show());
        if (NativeBook.isWinter(java.util.Calendar.getInstance())) WinterFrame.apply(this);
        book = new NativeBook(this, page -> {
            if (page == 1) openPanel("home", false);
            else if (page == 2) openBookDocument("dokumenty.html");
            else if (page == 3) openBookDocument("instrukcja.html");
        });
        if (state != null) book.restore(state.getInt("native.book.page",-1));
        ((TextView)findViewById(R.id.versionNote)).setText(getString(R.string.preview_note,BuildConfig.VERSION_NAME));
        findViewById(R.id.nativeRoot).addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->fitHomeContent());
        updater=new AppUpdater(this);
        UpdateNotifications.schedule(this);
        if (UpdateNotifications.shouldAskPermission(this)) {
            UpdateNotifications.permissionAsked(this);
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 4213);
        }
        findViewById(R.id.checkAppUpdate).setOnClickListener(v->updater.check(true));
        web = findViewById(R.id.ownerWeb); status = findViewById(R.id.nativeStatus);
        home = findViewById(R.id.homeScreen); error = findViewById(R.id.errorScreen);
        loading = findViewById(R.id.panelLoading); bottom = findViewById(R.id.nativeBottomNav);
        findViewById(R.id.nativeRoot).setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.ime());
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            bottom.setVisibility(insets.isVisible(android.view.WindowInsets.Type.ime()) ? View.GONE : View.VISIBLE);
            return insets;
        });
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true); settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // Opening the camera panel is explicit; allow its video track to start when connected.
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(settings.getUserAgentString()+" HomeSecurityNative/"+BuildConfig.VERSION_NAME+" Android");
        web.setBackgroundColor(getColor(R.color.hs_graphite));
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if(!request.isForMainFrame()) return false;
                if(NavigationPolicy.isPanel(url)) return false;
                if(request.getUrl().getPath()!=null && request.getUrl().getPath().contains("/auth/")) {
                    new AlertDialog.Builder(MainActivity.this).setTitle(R.string.login_title)
                        .setMessage(R.string.login_notice)
                        .setPositiveButton(R.string.login_open_neon_browser, (dialog, button) -> openNeonLoginInBrowser())
                        .setNegativeButton(R.string.understood, null).show();
                    return true;
                }
                if(request.hasGesture() && NavigationPolicy.isExternalHttps(url)) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url))); }
                    catch(android.content.ActivityNotFoundException ignored) { status.setText(R.string.no_browser); }
                }
                return true;
            }
            @Override public void onPageFinished(WebView view,String url) {
                loading.setVisibility(View.GONE);
                if(!pageFailed) status.setText(R.string.panel_access);
                if(NavigationPolicy.isPanel(url)) {
                    applyPhoneRoute();
                    // Remove duplicate web navigation; account and PIN gates are untouched.
                    web.evaluateJavascript("(()=>{if(document.getElementById('hs-native-chrome'))return;const s=document.createElement('style');s.id='hs-native-chrome';document.documentElement.classList.add('hsAndroidBook');s.textContent='.mobileBottomNav{display:none!important}body.mobileOwnerMode{padding-bottom:0!important}html.hsAndroidBook:not(.policeCommand):not(.usMilitary) #authDialog .authField{border-color:#76514d!important}html.hsAndroidBook:not(.policeCommand):not(.usMilitary) #authDialog .authCard{border-color:#76514d!important}';document.head.append(s)})()",null);
                }
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError failure) { if(request.isForMainFrame()) showError(); }
            @Override public void onReceivedHttpError(WebView view,WebResourceRequest request,WebResourceResponse response) { if(request.isForMainFrame() && response.getStatusCode()>=400) showError(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) { microphone.handle(request); }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) { microphone.cancel(request); }
        });
        findViewById(R.id.openLive).setOnClickListener(v->openPanel("home",false));
        findViewById(R.id.openRecordings).setOnClickListener(v->openPanel("recordings",false));
        findViewById(R.id.openSettings).setOnClickListener(v->openPanel("settings",false));
        findViewById(R.id.navHome).setOnClickListener(v->openPanel("home",false));
        findViewById(R.id.navRecordings).setOnClickListener(v->openPanel("recordings",false));
        findViewById(R.id.navAccount).setOnClickListener(v->openPanel("menu",false));
        findViewById(R.id.refreshPanel).setOnClickListener(v->{ if(showingHome) openPanel("home",false); else openPanel(currentRoute,true); });
        findViewById(R.id.retryPanel).setOnClickListener(v->{ if(engineUpdateRequired) openEngineUpdate(); else openPanel(currentRoute,true); });
        findViewById(R.id.errorGoHome).setOnClickListener(v->showHome());
        getOnBackPressedDispatcher().addCallback(this,new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if(showingHome) { if(!book.back())finish(); return; }
                if(pageFailed) { showHome(); return; }
                // Validate the active document; WebView.getUrl() may report about:blank for a loaded base URL.
                web.evaluateJavascript("(()=>location.origin==='https://dominiksolorz.github.io' && location.pathname.startsWith('/kamera/') && typeof window.hsMobileBack==='function' ? window.hsMobileBack() : null)()", result -> {
                    if(result==null) { showHome(); return; }
                    switch(result) {
                        case "\"home\"": currentRoute="home"; selectTab(R.id.navHome); break;
                        case "\"camera\"": currentRoute="camera"; selectTab(R.id.navAccount); break;
                        case "\"menu\"": currentRoute="menu"; selectTab(R.id.navAccount); break;
                        case "\"recordings\"": currentRoute="recordings"; selectTab(R.id.navRecordings); break;
                        case "\"settings\"": currentRoute="settings"; selectTab(R.id.navAccount); break;
                        case "null": showHome(); break;
                        default: break;
                    }
                });
            }
        });
        if(state!=null && !state.getBoolean("native.home",true)) {
            currentRoute=state.getString("native.route","home");
            if(AppLanguage.current(this).equals(state.getString("native.locale")) && web.restoreState(state)!=null) showPanel();
            else openPanel(currentRoute,true);
        } else showHome();
    }
    private int dp(float value) { return Math.round(value*getResources().getDisplayMetrics().density); }
    private void fitHomeContent() {
        int available=findViewById(R.id.homeScreen).getWidth();
        int width=Math.min(available,dp(680));
        if(width<=0 || width==fittedHomeWidth)return;
        fittedHomeWidth=width;
        View content=findViewById(R.id.homeContent);
        android.widget.FrameLayout.LayoutParams cp=(android.widget.FrameLayout.LayoutParams)content.getLayoutParams();
        cp.width=width;cp.gravity=android.view.Gravity.CENTER_HORIZONTAL;content.setLayoutParams(cp);
        for(int id:new int[]{R.id.nativeHeader,R.id.nativeBottomNav}) {
            View v=findViewById(id);
            android.widget.LinearLayout.LayoutParams p=(android.widget.LinearLayout.LayoutParams)v.getLayoutParams();
            p.width=width;p.gravity=android.view.Gravity.CENTER_HORIZONTAL;v.setLayoutParams(p);
        }
        boolean wide=width>=dp(600);
        android.widget.LinearLayout cards=findViewById(R.id.homeCards),quick=findViewById(R.id.quickActions);
        cards.setOrientation(wide?android.widget.LinearLayout.HORIZONTAL:android.widget.LinearLayout.VERTICAL);
        quick.setOrientation(wide?android.widget.LinearLayout.VERTICAL:android.widget.LinearLayout.HORIZONTAL);
        View live=findViewById(R.id.liveCard);
        android.widget.LinearLayout.LayoutParams lp=new android.widget.LinearLayout.LayoutParams(wide?0:-1,-2,wide?1.25f:0);
        lp.setMarginEnd(wide?dp(14):0);live.setLayoutParams(lp);
        android.widget.LinearLayout.LayoutParams qp=new android.widget.LinearLayout.LayoutParams(wide?0:-1,-2,wide?1f:0);
        qp.topMargin=wide?0:dp(16);quick.setLayoutParams(qp);
        for(int id:new int[]{R.id.openRecordings,R.id.openSettings}) {
            View v=findViewById(id);
            android.widget.LinearLayout.LayoutParams p=new android.widget.LinearLayout.LayoutParams(wide?-1:0,-2,wide?0:1);
            v.setLayoutParams(p);v.setMinimumHeight(dp(wide?104:136));
        }
        View gap=quick.getChildAt(1);
        gap.setLayoutParams(new android.widget.LinearLayout.LayoutParams(wide?1:dp(12),wide?dp(12):1));
    }
    private void showHome() {
        web.onPause();
        web.evaluateJavascript("document.querySelectorAll('video,audio').forEach(el=>el.pause())",null);
        showingHome=true; home.setVisibility(View.VISIBLE); web.setVisibility(View.GONE);
        error.setVisibility(View.GONE); loading.setVisibility(View.GONE);
        status.setText(R.string.private_access); selectTab(R.id.navHome);
    }
    private void showPanel() {
        web.onResume();
        showingHome=false; home.setVisibility(View.GONE); error.setVisibility(View.GONE); web.setVisibility(View.VISIBLE);
        selectTab(currentRoute.equals("recordings")?R.id.navRecordings:currentRoute.equals("home")?R.id.navHome:R.id.navAccount);
    }
    private void openPanel(String route,boolean refresh) {
        boolean reuse=web.getUrl()!=null && !pageFailed && !refresh;
        NavigationPolicy.view(route); currentRoute=route; showPanel();
        if(!supportsCurrentWebView()) { showEngineUpdate(); return; }
        engineUpdateRequired=false;
        if(reuse) { applyPhoneRoute(); return; }
        pageFailed=false; status.setText(R.string.loading); loading.setVisibility(View.VISIBLE);
        if(BuildConfig.DEBUG && getIntent().getBooleanExtra("hsEmulatorFixture",false)) {
            try {
                String html;
                try(InputStream stream=getAssets().open("emulator-panel.html"); ByteArrayOutputStream bytes=new ByteArrayOutputStream()) {
                    byte[] buffer=new byte[4096]; int count; while((count=stream.read(buffer))!=-1) bytes.write(buffer,0,count);
                    html=new String(bytes.toByteArray(),StandardCharsets.UTF_8);
                }
                web.loadDataWithBaseURL(panelUrl(route),html,"text/html","UTF-8",null);
            } catch(IOException failed) { showError(); }
        } else web.loadUrl(panelUrl(route));
    }
    private void applyPhoneRoute() {
        String route=org.json.JSONObject.quote(currentRoute);
        web.evaluateJavascript("(()=>{const route="+route+";window.__hsNativeRouteObserver?.disconnect();const select=()=>{if(typeof window.hsMobileNavigate==='function')return window.hsMobileNavigate(route);const b=document.querySelector('button[data-mobile-view=\"'+route+'\"]');if(!b)return false;b.click();document.querySelectorAll('video').forEach(v=>{if(!v.srcObject)return;if(route==='home'||route==='camera')v.play().catch(()=>{});else v.pause()});return true;};if(!select()){const observer=new MutationObserver(()=>{if(select())observer.disconnect()});window.__hsNativeRouteObserver=observer;observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class']});}})()",null);
    }
    private void showEngineUpdate() {
        engineUpdateRequired=true; pageFailed=true; loading.setVisibility(View.GONE);web.setVisibility(View.GONE);error.setVisibility(View.VISIBLE);
        ((TextView)findViewById(R.id.errorTitle)).setText(R.string.engine_update_title);
        ((TextView)findViewById(R.id.errorDescription)).setText(R.string.engine_update_description);
        ((TextView)findViewById(R.id.retryPanel)).setText(R.string.engine_update_action);
        status.setText(R.string.engine_update_title);
    }
    private void openNeonLoginInBrowser() {
        // Start a fresh browser sign-in at the fixed first-party URL. Never forward a WebView URL, account hint, or token.
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(NavigationPolicy.neonBrowserLogin()))
                .addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (android.content.ActivityNotFoundException ignored) {
            status.setText(R.string.no_browser);
        }
    }
    private void openBookDocument(String document) {
        if(!document.equals("dokumenty.html") && !document.equals("instrukcja.html"))return;
        try { startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://dominiksolorz.github.io/kamera/"+document).buildUpon().appendQueryParameter("lang", AppLanguage.current(this)).build())); }
        catch(android.content.ActivityNotFoundException ignored) { status.setText(R.string.no_browser); }
    }
    private void openEngineUpdate() {
        android.content.pm.PackageInfo provider=WebView.getCurrentWebViewPackage();
        String pkg=provider!=null?provider.packageName:"com.google.android.webview";
        try { startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://play.google.com/store/apps/details?id="+Uri.encode(pkg)))); }
        catch(android.content.ActivityNotFoundException ignored) { status.setText(R.string.no_browser); }
    }
    private void showError() {
        engineUpdateRequired=false;
        ((TextView)findViewById(R.id.errorTitle)).setText(R.string.connection_error_title);
        ((TextView)findViewById(R.id.errorDescription)).setText(R.string.connection_error_description);
        ((TextView)findViewById(R.id.retryPanel)).setText(R.string.retry);
        pageFailed=true; loading.setVisibility(View.GONE);
        if(!showingHome) { web.setVisibility(View.GONE); error.setVisibility(View.VISIBLE); status.setText(R.string.connection_error_title); }
    }
    private void selectTab(int selected) {
        for(int id:new int[]{R.id.navHome,R.id.navRecordings,R.id.navAccount}) {
            TextView tab=findViewById(id); boolean active=id==selected;
            tab.setSelected(active);
            if (active && NativeBook.isWinter(java.util.Calendar.getInstance())) tab.setBackground(WinterFrame.panel(this, true));
            else tab.setBackgroundResource(active ? R.drawable.nav_active : 0);
            int tint=getColor(active?R.color.hs_gilt:R.color.hs_text_muted);
            tab.setTextColor(tint); tab.setCompoundDrawableTintList(android.content.res.ColorStateList.valueOf(tint));
        }
    }
    @Override protected void onSaveInstanceState(Bundle state) { state.putString("native.locale", getResources().getConfiguration().getLocales().get(0).getLanguage()); state.putBoolean("native.home",showingHome); state.putString("native.route",currentRoute); state.putInt("native.book.page",book.page()); web.saveState(state); super.onSaveInstanceState(state); }
    @Override protected void onPause() { if(updater!=null)updater.pause(); if(!showingHome) web.setVisibility(View.INVISIBLE); web.onPause(); background=true; super.onPause(); }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }
    @Override protected void onResume() {
        super.onResume();
        if (updater != null) updater.resume(UpdateNotifications.consumeClick(this, getIntent()));
        if (web != null) {
            web.onResume();
            if (!showingHome && !pageFailed) web.setVisibility(View.VISIBLE);
            if (background && !showingHome) status.setText(R.string.returned);
            background = false;
        }
    }
    @Override protected void onDestroy() { if(updater!=null)updater.close(); if(book!=null)book.dispose(); web.destroy(); super.onDestroy(); }
}
