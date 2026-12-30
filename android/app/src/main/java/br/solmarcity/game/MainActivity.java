package br.solmarcity.game;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.graphics.Color;
import android.view.View;
import android.view.MotionEvent;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.util.Log;

public final class MainActivity extends Activity {
    private static final String LOG = "SolmarCity";
    // Use the game's own save/input/audio entry points, so existing localStorage
    // saves remain compatible with the browser version.
    private static final String SUSPEND =
            "(function(){try{if(!window.G)return;var g=window.G;" +
            "if(g.inp){var i=g.inp;i.mx=i.my=i.act=i.sl=i.sr=i.camDX=i.camDY=i.thr=i.steer=0;" +
            "if(i.b)Object.keys(i.b).forEach(function(k){i.b[k]=0;});}" +
            "window.dispatchEvent(new Event('blur'));if(g.saveGame)g.saveGame();" +
            "if(g.sfx&&g.sfx.horn)g.sfx.horn(false);if(g.AC)g.AC.suspend();" +
            "}catch(e){console.error('[Android pause]',e);}})()";
    private static final String RESUME =
            "(function(){try{var g=window.G;if(g&&g.AC&&!g.paused)g.AC.resume().catch(function(){});" +
            "}catch(e){console.error('[Android resume]',e);}})()";
    private static final String BACK =
            "(function(){try{var g=window.G;" +
            "if(g&&g.Fliper&&g.Fliper.estado()){g.Fliper.sai();return true;}" +
            "if(g&&g.Inv&&g.Inv.isOpen()){g.Inv.close();return true;}" +
            "var p=document.getElementById('phone');if(p&&p.classList.contains('on')){" +
            "document.getElementById('phClose').click();return true;}" +
            "var m=document.getElementById('bigmap');if(m&&m.classList.contains('on')){" +
            "document.getElementById('bmClose').click();return true;}" +
            "if(g&&g.Settings&&g.Settings.isOpen()){g.Settings.close();return true;}" +
            "if(g&&g.Settings&&document.body.classList.contains('playing')){" +
            "if(g.saveGame)g.saveGame();g.Settings.open();return true;}" +
            "}catch(e){console.error('[Android back]',e);}return false;})()";

    private FrameLayout root;
    private WebView web;
    private Filme filme;
    private boolean backgrounded;
    private boolean awaitingBack;
    private long lifecycleEpoch;
    private final Handler handler = new Handler(Looper.getMainLooper());

    /** The game draws 60 frames a second: a 120 Hz panel would only burn battery and heat the phone. */
    private void tela60() {
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.preferredRefreshRate = 60f;
        try {
            android.view.Display d = getWindowManager().getDefaultDisplay();
            android.view.Display.Mode m = d.getMode();
            for (android.view.Display.Mode q : d.getSupportedModes())
                if (q.getPhysicalWidth() == m.getPhysicalWidth() && q.getPhysicalHeight() == m.getPhysicalHeight() && Math.abs(q.getRefreshRate() - 60f) < 1.5f) { lp.preferredDisplayModeId = q.getModeId(); break; }
        } catch (Exception e) { /* the plain request above still stands */ }
        getWindow().setAttributes(lp);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        tela60();
        if (Build.VERSION.SDK_INT >= 28) {
            // The gameplay viewport stays outside the S24 camera cutout.
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
            getWindow().setAttributes(p);
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(18, 13, 28));
        setContentView(root);
        immerse();
        createWebView();
        filme.abre(web);
    }

    @SuppressWarnings("deprecation")
    private void createWebView() {
        WebView view = new WebView(this);
        web = view;
        view.setBackgroundColor(Color.rgb(18, 13, 28));
        view.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        view.setHorizontalScrollBarEnabled(false);
        view.setVerticalScrollBarEnabled(false);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setOnLongClickListener(v -> true);

        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // INTERNET permission is intentionally absent. Leave the documented
        // default blockNetworkLoads=true; intercepted appassets still work.
        s.setBlockNetworkLoads(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setSaveFormData(false);

        if (filme == null) filme = new Filme(this, root, "video/abertura.mp4", null);
        view.addJavascriptInterface(filme, "SolmarApp");
        view.setWebViewClient(new LocalGameClient(getAssets()) {
            @Override
            public boolean onRenderProcessGone(WebView deadView, RenderProcessGoneDetail detail) {
                Log.e(LOG, "O mecanismo gráfico saiu; crash=" + detail.didCrash());
                if (web == deadView) {
                    root.removeView(deadView);
                    deadView.destroy();
                    web = null;
                    awaitingBack = false;
                    if (!isFinishing() && !isDestroyed()) {
                        new AlertDialog.Builder(MainActivity.this)
                                .setTitle("O jogo foi interrompido")
                                .setMessage("Reabra para continuar do último salvamento.")
                                .setPositiveButton("Reabrir jogo", (d, w) -> {
                                    if (web == null) createWebView();
                                    immerse();
                                })
                                .setNegativeButton("Sair", (d, w) -> finish())
                                .setCancelable(false)
                                .show();
                    }
                }
                return true;
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public android.graphics.Bitmap getDefaultVideoPoster() {
                return android.graphics.Bitmap.createBitmap(1, 1, android.graphics.Bitmap.Config.ARGB_8888);
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage message) {
                if (message.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    Log.e(LOG, message.sourceId() + ":" + message.lineNumber() + " " + message.message());
                }
                return true;
            }
        });

        WebView.setWebContentsDebuggingEnabled(
                (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        root.addView(view, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (!backgrounded) view.resumeTimers();
        view.loadUrl(LocalGameClient.START_URL);
    }

    @SuppressWarnings("deprecation")
    private void immerse() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immerse();
    }

    @Override public void onConfigurationChanged(android.content.res.Configuration config) {
        super.onConfigurationChanged(config);
        immerse();
    }

    @Override protected void onPause() {
        backgrounded = true;
        if (filme != null) filme.pausa();
        awaitingBack = false;
        final long epoch = ++lifecycleEpoch;
        final WebView view = web;
        if (view != null) {
            // Cancel any active multitouch gesture so the game's internal
            // joystick pointer capture receives its normal release event.
            long now = SystemClock.uptimeMillis();
            MotionEvent cancel = MotionEvent.obtain(now, now, MotionEvent.ACTION_CANCEL, 0f, 0f, 0);
            view.dispatchTouchEvent(cancel);
            cancel.recycle();
            // Save before suspending timers; use a guarded fallback if the
            // renderer is busy. A late callback must never pause a resumed app.
            Runnable pause = () -> {
                if (backgrounded && lifecycleEpoch == epoch && web == view) {
                    view.onPause();
                    view.pauseTimers();
                }
            };
            view.evaluateJavascript(SUSPEND, result -> pause.run());
            handler.postDelayed(pause, 180);
        }
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        backgrounded = false;
        lifecycleEpoch++;
        if (filme != null) filme.volta();
        if (web != null) {
            web.resumeTimers();
            web.onResume();
            web.evaluateJavascript(RESUME, null);
        }
        immerse();
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        final WebView view = web;
        if (view == null) {
            finish();
            return;
        }
        if (awaitingBack) return;
        awaitingBack = true;
        view.evaluateJavascript(BACK, handled -> {
            awaitingBack = false;
            if (web != view || isFinishing() || isDestroyed() || backgrounded) return;
            if (!"true".equals(handled)) {
                new AlertDialog.Builder(this)
                        .setMessage("Sair de Solmar City?")
                        .setPositiveButton("Sair", (d, w) -> {
                            if (web == view) {
                                view.evaluateJavascript(SUSPEND, r -> {});
                            }
                            // Retain the Activity and its WebView if Android has
                            // enough memory; onPause and the game autosave persist progress.
                            moveTaskToBack(true);
                        })
                        .setNegativeButton("Continuar", (d, w) -> immerse())
                        .show();
            }
        });
    }

    @Override protected void onDestroy() {
        lifecycleEpoch++;
        handler.removeCallbacksAndMessages(null);
        if (web != null) {
            WebView view = web;
            web = null;
            root.removeView(view);
            view.stopLoading();
            view.destroy();
        }
        super.onDestroy();
    }
}
