package br.solmarcity.game;

import android.app.Activity;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * The opening film (J Games ident, 0-7 s, then the film), played by Android itself over the game while the game loads.
 * It used to be a video element of the page: the page is busy loading for many seconds, so on a real phone the film was
 * given up before its first frame. The system player has its own threads and does not depend on the page at all.
 * The page talks to it through window.SolmarApp (see VIN in index.html); at the end it calls VIN.sai().
 */
public class Filme implements SurfaceHolder.Callback {
    private static final String TAG = "SolmarFilme";
    private static final int VINHETA_MS = 7020;
    private final Activity tela;
    private final FrameLayout raiz;
    private final String arquivo;
    private final Runnable aoFim;
    private FrameLayout capa;
    private SurfaceView quadro;
    private TextView dica;
    private MediaPlayer mp;
    private volatile boolean acabou, pronto;
    private boolean preparado, comecou, pausado, temTela;
    private volatile float volume = 0.9f;
    private int larg = 1440, alt = 666;
    private long toque;
    private WebView web;
    /** a scene of the story, asked by the page in the middle of the game (cena): the opening object keeps the bridge and owns it */
    private Filme filha;
    private boolean cena;
    private long aviso;

    public Filme(Activity tela, FrameLayout raiz, String arquivo, Runnable aoFim) {
        this.tela = tela; this.raiz = raiz; this.arquivo = arquivo; this.aoFim = aoFim;
        volume = tela.getSharedPreferences("solmar", Context.MODE_PRIVATE).getFloat("vol", 0.9f);
    }

    /** Put the film over everything. Call once, after the web view was added. */
    public void abre(WebView web) {
        this.web = web;
        capa = new FrameLayout(tela);
        capa.setBackgroundColor(Color.BLACK);
        capa.setClickable(true);
        quadro = new SurfaceView(tela);
        quadro.setZOrderMediaOverlay(true);
        quadro.getHolder().addCallback(this);
        capa.addView(quadro, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        dica = new TextView(tela);
        dica.setText("Toque para pular");
        dica.setTextColor(0xB0FFFFFF);
        dica.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        dica.setShadowLayer(6f, 0f, 1f, Color.BLACK);
        dica.setAlpha(0f);
        int m = Math.round(tela.getResources().getDisplayMetrics().density * 18);
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.END);
        p.setMargins(m, m, m + m, m);
        capa.addView(dica, p);
        capa.setOnTouchListener(new Toque(this));
        capa.addOnLayoutChangeListener(new Medida(this));
        raiz.addView(capa, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        carrega();
        // never holds the game back: no first frame in 10 s = straight to the menu
        raiz.postDelayed(new Vigia(this), 10000);
    }

    private void carrega() {
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build());
            fonte();
            Eventos e = new Eventos(this);
            mp.setOnPreparedListener(e);
            mp.setOnCompletionListener(e);
            mp.setOnErrorListener(e);
            mp.setOnInfoListener(e);
            mp.setOnVideoSizeChangedListener(e);
            mp.setVolume(volume, volume);
            mp.prepareAsync();
        } catch (Exception x) {
            Log.e(TAG, "nao abriu", x);
            fecha();
        }
    }

    private void fonte() throws java.io.IOException {
        try {
            AssetFileDescriptor f = tela.getAssets().openFd(arquivo);
            mp.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength());
            f.close();
        } catch (java.io.IOException comprimido) { // the asset was packed compressed: play a copy
            File c = new File(tela.getCacheDir(), cena ? "cena.mp4" : "abertura.mp4");
            InputStream in = tela.getAssets().open(arquivo);
            OutputStream out = new FileOutputStream(c);
            byte[] b = new byte[65536];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            in.close(); out.close();
            mp.setDataSource(c.getAbsolutePath());
        }
    }

    /** The page asks for a story scene (video/NAME); at the end the page gets window.CENA_FIM(). */
    @JavascriptInterface public boolean cena(final String nome) {
        if (nome == null || !nome.matches("[a-z0-9_]+\\.mp4") || web == null) return false;
        tela.runOnUiThread(new Tarefa(this, 5, nome));
        return true;
    }
    private void abreCena(String nome) {
        if (filha != null && !filha.acabou) return;
        String pasta = arquivo.substring(0, arquivo.lastIndexOf('/') + 1);
        filha = new Filme(tela, raiz, pasta + nome, null);
        filha.cena = true;
        filha.volume = volume;
        filha.abre(web);
    }

    void toca() {
        if (acabou || mp == null || !preparado || !temTela || pausado) return;
        try { mp.start(); } catch (IllegalStateException x) { Log.e(TAG, "start", x); fecha(); }
    }

    void naTela() {
        if (comecou) return;
        comecou = true;
        Log.i(TAG, "comecou");
        if (!cena) dica.animate().alpha(1f).setStartDelay(1300).setDuration(400).start();
    }

    void encaixa() {
        int w = capa == null ? 0 : capa.getWidth(), h = capa == null ? 0 : capa.getHeight();
        if (w <= 0 || h <= 0 || larg <= 0 || alt <= 0) return;
        float k = Math.min(w / (float) larg, h / (float) alt);
        int fw = Math.round(larg * k), fh = Math.round(alt * k);
        ViewGroup.LayoutParams p = quadro.getLayoutParams();
        if (p.width == fw && p.height == fh) return;
        p.width = fw; p.height = fh;
        quadro.post(new Tarefa(this, 1, p));
    }

    boolean tocou(MotionEvent e) {
        if (e.getActionMasked() != MotionEvent.ACTION_DOWN) return true;
        long t = SystemClock.uptimeMillis();
        if (t - toque < 600 || !comecou) return true;
        toque = t;
        if (cena && t - aviso > 3000) { // story scene: the first tap only asks, so nobody loses it by accident
            aviso = t;
            dica.setText("Toque de novo para pular");
            dica.animate().cancel();
            dica.setAlpha(1f);
            dica.animate().alpha(0f).setStartDelay(2600).setDuration(400).start();
            return true;
        }
        if (cena) { fecha(); return true; }
        try { // first tap: past the ident, to the film; next one: to the game
            if (!pronto && mp != null && mp.getCurrentPosition() < VINHETA_MS - 400) {
                Log.i(TAG, "toque em " + mp.getCurrentPosition() + " ms: vai para o filme");
                if (Build.VERSION.SDK_INT >= 26) mp.seekTo(VINHETA_MS, MediaPlayer.SEEK_CLOSEST); else mp.seekTo(VINHETA_MS);
                return true;
            }
            if (mp != null) Log.i(TAG, "toque em " + mp.getCurrentPosition() + " ms: vai para o jogo");
        } catch (IllegalStateException x) { Log.e(TAG, "seek", x); }
        fecha();
        return true;
    }

    /** End, whatever the reason: the page carries on. */
    void fecha() {
        if (acabou) return;
        acabou = true;
        Log.i(TAG, "fim, tocou=" + comecou);
        final MediaPlayer m = mp; mp = null;
        if (m != null) try { m.release(); } catch (Exception ignored) { }
        if (web != null) web.evaluateJavascript(cena ? "window.CENA_FIM&&window.CENA_FIM(" + comecou + ")" : "window.VIN&&VIN.sai&&VIN.sai()", null);
        if (aoFim != null) aoFim.run();
        final FrameLayout c = capa;
        if (c == null) return;
        c.setOnTouchListener(null);
        c.setClickable(false);
        c.removeView(quadro); // leaves the black sheet, which fades away over the page
        dica.setVisibility(View.GONE);
        quadro = null;
        c.animate().alpha(0f).setStartDelay(120).setDuration(280).withEndAction(new Tarefa(this, 2, c)).start();
        capa = null;
    }

    boolean comecou() { return comecou; }
    boolean acabou() { return acabou; }

    public void pausa() { pausado = true; if (filha != null) filha.pausa(); try { if (mp != null && preparado && mp.isPlaying()) mp.pause(); } catch (IllegalStateException ignored) { } }
    public void volta() { pausado = false; if (filha != null) filha.volta(); toca(); }

    @Override public void surfaceCreated(SurfaceHolder h) { temTela = true; try { if (mp != null) mp.setDisplay(h); } catch (IllegalStateException ignored) { } toca(); }
    @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int a) { }
    @Override public void surfaceDestroyed(SurfaceHolder h) { temTela = false; try { if (mp != null) { if (preparado && mp.isPlaying()) mp.pause(); mp.setDisplay(null); } } catch (IllegalStateException ignored) { } }

    // ------------------------------------------------------------------ called by the page (another thread)
    /** true while the film is on: the page must not play its own copy. */
    @JavascriptInterface public boolean filme() { return !acabou; }

    // ---- the save: a copy of the progress on the phone's own disk. The storage of the WebView may keep the last writes in memory for a
    // minute and lose them when the app is closed. Two files: the last good one stays until the new one is complete.
    private static final java.util.concurrent.ExecutorService DISCO = java.util.concurrent.Executors.newSingleThreadExecutor();

    @JavascriptInterface public void guarda(String j) {
        if (j == null || j.length() < 8 || j.length() > 8000000) return;
        DISCO.execute(new Grava(tela.getFilesDir(), j));
    }

    @JavascriptInterface public String guardado() {
        for (String nome : new String[] { "progresso.json", "progresso.ant" }) {
            File f = new File(tela.getFilesDir(), nome);
            if (!f.exists() || f.length() < 8) continue;
            try {
                byte[] b = new byte[(int) f.length()];
                java.io.DataInputStream in = new java.io.DataInputStream(new java.io.FileInputStream(f));
                try { in.readFully(b); } finally { in.close(); }
                String s = new String(b, "UTF-8");
                if (s.startsWith("{") && s.endsWith("}")) return s;
            } catch (Exception e) { Log.w(TAG, "progresso", e); }
        }
        return "";
    }

    private static final class Grava implements Runnable {
        private final File dir; private final String j;
        Grava(File dir, String j) { this.dir = dir; this.j = j; }
        @Override public void run() {
            try {
                File novo = new File(dir, "progresso.tmp"), atual = new File(dir, "progresso.json"), ant = new File(dir, "progresso.ant");
                FileOutputStream o = new FileOutputStream(novo);
                try { o.write(j.getBytes("UTF-8")); o.flush(); o.getFD().sync(); } finally { o.close(); }
                if (atual.exists()) { ant.delete(); atual.renameTo(ant); }
                if (!novo.renameTo(atual)) Log.w(TAG, "progresso: troca falhou");
            } catch (Exception e) { Log.w(TAG, "progresso", e); }
        }
    }

    /** How hot the phone is: "status,headroom" (status 0 cool .. 6; headroom 1.0 = about to throttle; -1 = unknown). */
    @JavascriptInterface public String calor() {
        int st = -1; float h = -1f;
        try {
            android.os.PowerManager pm = (android.os.PowerManager) tela.getSystemService(android.content.Context.POWER_SERVICE);
            if (android.os.Build.VERSION.SDK_INT >= 29) st = pm.getCurrentThermalStatus();
            if (android.os.Build.VERSION.SDK_INT >= 30) { h = pm.getThermalHeadroom(10); if (Float.isNaN(h)) h = -1f; }
        } catch (Exception e) { /* unknown */ }
        return st + "," + h;
    }
    /** The game finished loading: from now on one tap goes to the menu. */
    @JavascriptInterface public void pronto() {
        pronto = true;
        tela.runOnUiThread(new Tarefa(this, 3, null));
    }
    /** Volume chosen in the settings (0 = muted); remembered for the next start. */
    @JavascriptInterface public void som(final float v) {
        if (!(v >= 0f && v <= 1f)) return;
        volume = v;
        tela.getSharedPreferences("solmar", Context.MODE_PRIVATE).edit().putFloat("vol", v).apply();
        tela.runOnUiThread(new Tarefa(this, 4, null));
    }

    private static final class Toque implements View.OnTouchListener {
        private final Filme f; Toque(Filme f) { this.f = f; }
        @Override public boolean onTouch(View v, MotionEvent e) { return f.tocou(e); }
    }
    private static final class Medida implements View.OnLayoutChangeListener {
        private final Filme f; Medida(Filme f) { this.f = f; }
        @Override public void onLayoutChange(View v, int a, int b, int c, int d, int e, int g, int h, int i) { f.encaixa(); }
    }
    /** small jobs for the UI thread */
    private static final class Tarefa implements Runnable {
        private final Filme f; private final int q; private final Object o;
        Tarefa(Filme f, int q, Object o) { this.f = f; this.q = q; this.o = o; }
        @Override public void run() {
            if (q == 1) { if (f.quadro != null) f.quadro.setLayoutParams((ViewGroup.LayoutParams) o); }
            else if (q == 2) f.raiz.removeView((View) o);
            else if (q == 3) { if (!f.acabou && f.dica != null) f.dica.setText("Jogo pronto \u00b7 toque para jogar"); }
            else if (q == 5) f.abreCena((String) o);
            else if (q == 4) { try { if (f.mp != null) f.mp.setVolume(f.volume, f.volume); } catch (IllegalStateException ignored) { } }
        }
    }
    private static final class Vigia implements Runnable {
        private final Filme f; Vigia(Filme f) { this.f = f; }
        @Override public void run() { if (!f.acabou() && !f.comecou() && !f.pausado) f.fecha(); }
    }
    private static final class Eventos implements MediaPlayer.OnPreparedListener, MediaPlayer.OnCompletionListener, MediaPlayer.OnErrorListener, MediaPlayer.OnInfoListener, MediaPlayer.OnVideoSizeChangedListener {
        private final Filme f; Eventos(Filme f) { this.f = f; }
        @Override public void onPrepared(MediaPlayer m) { f.preparado = true; f.toca(); }
        @Override public void onCompletion(MediaPlayer m) { f.fecha(); }
        @Override public boolean onError(MediaPlayer m, int a, int b) { Log.e(TAG, "erro " + a + "/" + b); f.fecha(); return true; }
        @Override public boolean onInfo(MediaPlayer m, int a, int b) { if (a == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) f.naTela(); return false; }
        @Override public void onVideoSizeChanged(MediaPlayer m, int w, int h) { if (w > 0 && h > 0) { f.larg = w; f.alt = h; f.encaixa(); } }
    }
}
