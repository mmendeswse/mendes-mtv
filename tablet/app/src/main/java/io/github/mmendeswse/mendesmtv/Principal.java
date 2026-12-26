package io.github.mmendeswse.mendesmtv;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.videolan.libvlc.util.VLCVideoLayout;

/** MENDES MTV para tablet: a mesma página do site, levada dentro do aplicativo, com o vídeo do VLC por trás dela. */
public class Principal extends Activity {
    private static final String CASA = "appassets.androidplatform.net", INICIO = "https://" + CASA + "/";     // endereço reservado pelo Android: não existe na internet
    private static final int PASTA = 1, ARQUIVO = 2, SALVAR = 3;
    private WebView web; private Arquivos arq; private Tocador toca; private SharedPreferences guardado;
    private final ExecutorService linhas = Executors.newFixedThreadPool(4), fotos = Executors.newSingleThreadExecutor();
    private int pedindo = -1; private String paraSalvar; private ValueCallback<Uri[]> campo;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        guardado = getSharedPreferences("programa", MODE_PRIVATE); arq = new Arquivos(this);
        String p = guardado.getString("pasta", null); if (p != null) arq.usar(Uri.parse(p));
        if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        FrameLayout tudo = new FrameLayout(this); tudo.setBackgroundColor(Color.BLACK);
        VLCVideoLayout quadro = new VLCVideoLayout(this); quadro.setVisibility(View.GONE); tudo.addView(quadro, new FrameLayout.LayoutParams(-1, -1));
        web = new WebView(this); web.setBackgroundColor(Color.TRANSPARENT); web.setOverScrollMode(View.OVER_SCROLL_NEVER); tudo.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(tudo); telaToda();
        toca = new Tocador(this, arq, quadro, (x) -> rodar("mendesVLC(" + x + ")"));
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setMediaPlaybackRequiresUserGesture(false); s.setTextZoom(100);
        web.addJavascriptInterface(new Ponte(), "Nativo"); web.setWebViewClient(new Cliente()); web.setWebChromeClient(new Campos());
        ServiceWorkerController sw = ServiceWorkerController.getInstance(); sw.getServiceWorkerWebSettings().setAllowContentAccess(false); sw.getServiceWorkerWebSettings().setAllowFileAccess(false);
        sw.setServiceWorkerClient(new ServiceWorkerClient() { @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return servir(r.getUrl()); } });
        web.loadUrl(INICIO);
    }
    private void telaToda() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean tem) { super.onWindowFocusChanged(tem); if (tem) telaToda(); }
    @Override protected void onPause() { toca.pausar(); super.onPause(); }
    @Override protected void onStop() { rodar("mendesGuardar?.()"); super.onStop(); }
    @Override protected void onDestroy() { toca.encerrar(); web.destroy(); linhas.shutdownNow(); fotos.shutdownNow(); super.onDestroy(); }
    /** Quem sabe o que "voltar" faz é a página: fecha a janela aberta, sai do vídeo ou volta uma tela. */
    @Override public void onBackPressed() { web.evaluateJavascript("globalThis.mendesVoltar ? mendesVoltar() : false", (r) -> { if (!"true".equals(r)) moveTaskToBack(true); }); }
    private void rodar(String js) { runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript(js, null); }); }
    private void responder(int id, Object x) { rodar("mendesResposta(" + id + ",true," + (x == null ? "null" : x instanceof String ? JSONObject.quote((String) x) : x.toString()) + ")"); }
    private void recusar(int id, String motivo) { rodar("mendesResposta(" + id + ",false," + JSONObject.quote(motivo) + ")"); }

    /* ---------- o que a página pode pedir ---------- */
    private final class Ponte {
        @JavascriptInterface public void pedir(int id, String o, String dados) {
            (o.equals("foto") ? fotos : linhas).execute(() -> {
                try {
                    JSONArray a = new JSONArray(dados);
                    switch (o) {
                        case "listar": if (!arq.tem()) recusar(id, "sem pasta"); else responder(id, arq.listar()); break;
                        case "info": responder(id, arq.info(a.getString(0))); break;
                        case "foto": responder(id, toca.foto(a.getString(0), a.getInt(1))); break;
                        case "escolhida": { String nome = guardado.getString("escolhida", null); if (nome != null) guardado.edit().remove("escolhida").apply(); responder(id, nome); break; }
                        case "escolher": runOnUiThread(() -> escolher(id)); break;
                        case "salvar": { String nome = a.getString(0), texto = a.getString(1); runOnUiThread(() -> salvar(id, nome, texto)); break; }
                        case "numeros": runOnUiThread(() -> { try { responder(id, toca.numeros()); } catch (JSONException e) { recusar(id, "erro"); } }); break;
                        default: recusar(id, "desconhecido");
                    }
                } catch (Exception e) { Log.w("MTV", o, e); recusar(id, String.valueOf(e.getMessage())); }
            });
        }
        @JavascriptInterface public void tocar(int id, String caminho, double t, int audio, String idioma, int legenda, double ritmo, int volume, boolean parado) {
            runOnUiThread(() -> { if (isDestroyed()) return; setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER_LANDSCAPE); toca.tocar(id, caminho, t, audio, idioma, legenda, ritmo, volume, parado); });
        }
        @JavascriptInterface public void mandar(int id, String o, double n) { runOnUiThread(() -> toca.mandar(id, o, n)); }
        @JavascriptInterface public void parar() { runOnUiThread(() -> { toca.parar(); setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED); }); }
    }

    private void escolher(int id) {
        if (pedindo >= 0) recusar(pedindo, "cancelado");
        Intent i = null;
        // abre já no cartão, quando há um
        if (Build.VERSION.SDK_INT >= 29) for (StorageVolume v : getSystemService(StorageManager.class).getStorageVolumes()) if (v.isRemovable() && "mounted".equals(v.getState())) { i = v.createOpenDocumentTreeIntent(); break; }
        if (i == null) i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION); pedindo = id;
        try { startActivityForResult(i, PASTA); } catch (ActivityNotFoundException e) { pedindo = -1; recusar(id, "sem seletor"); }
    }
    private void salvar(int id, String nome, String texto) {
        paraSalvar = texto; pedindo = id;
        try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, nome), SALVAR); } catch (ActivityNotFoundException e) { pedindo = -1; recusar(id, "sem seletor"); }
    }
    @Override protected void onActivityResult(int q, int r, Intent d) {
        super.onActivityResult(q, r, d); Uri u = r == RESULT_OK && d != null ? d.getData() : null;
        if (q == ARQUIVO) { if (campo != null) campo.onReceiveValue(u == null ? null : new Uri[] { u }); campo = null; return; }
        int id = pedindo; pedindo = -1; if (id < 0 && q != PASTA) return;
        if (q == SALVAR) {
            String t = paraSalvar; paraSalvar = null; if (u == null) { responder(id, false); return; }
            linhas.execute(() -> { try (OutputStream s = getContentResolver().openOutputStream(u)) { s.write(t.getBytes(StandardCharsets.UTF_8)); responder(id, true); } catch (IOException | RuntimeException e) { recusar(id, "gravar"); } });
        } else if (q == PASTA) {
            if (u == null) { responder(id, null); return; }
            if (!Arquivos.serve(u)) { recusar(id, "lugar"); return; }
            try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (SecurityException e) { Log.w("MTV", e); }
            for (UriPermission p : getContentResolver().getPersistedUriPermissions()) if (!p.getUri().equals(u)) try { getContentResolver().releasePersistableUriPermission(p.getUri(), Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (SecurityException e) { Log.w("MTV", e); }
            arq.usar(u); SharedPreferences.Editor e1 = guardado.edit().putString("pasta", u.toString());
            if (id < 0) e1.putString("escolhida", Arquivos.nomeDe(u));       // o Android fechou o aplicativo com o seletor aberto: a página nova pergunta quando abrir
            e1.apply();
            try { responder(id, new JSONObject().put("nome", Arquivos.nomeDe(u))); } catch (JSONException e) { recusar(id, "erro"); }
        }
    }
    private final class Campos extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> volta, FileChooserParams p) {
            if (campo != null) campo.onReceiveValue(null); campo = volta;
            String[] t = p.getAcceptTypes(); boolean foto = t.length > 0 && t[0].startsWith("image/");
            try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(foto ? "image/*" : "*/*"), ARQUIVO); return true; }
            catch (ActivityNotFoundException e) { campo = null; return false; }
        }
    }

    /* ---------- os arquivos da página e do cartão ---------- */
    private static final Map<String, String> TIPOS = new HashMap<>();
    static { String[] t = { "html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "svg", "image/svg+xml", "png", "image/png", "woff2", "font/woff2" }; for (int i = 0; i < t.length; i += 2) TIPOS.put(t[i], t[i + 1]); }
    private static WebResourceResponse resposta(int n, String tipo, InputStream s) {
        boolean texto = tipo.startsWith("text/") || tipo.endsWith("json"); Map<String, String> h = new HashMap<>(); h.put("Cache-Control", "no-cache"); h.put("Content-Type", texto ? tipo + "; charset=utf-8" : tipo);
        return new WebResourceResponse(tipo, texto ? "utf-8" : null, n, n == 200 ? "OK" : "Not Found", h, s);
    }
    private static WebResourceResponse nada() { return resposta(404, "text/plain", new ByteArrayInputStream(new byte[0])); }
    /** null: endereço de fora, que segue o caminho normal da internet. */
    private WebResourceResponse servir(Uri u) {
        if (!CASA.equals(u.getHost())) return null;
        String c = u.getPath(); c = c == null || c.length() < 2 ? "index.html" : c.substring(1);
        try {
            if (c.equals("midia/:ponte.js")) return resposta(200, "text/javascript", getAssets().open("ponte.js"));
            if (c.startsWith("midia/")) {
                String de = u.getQueryParameter("de"), ate = u.getQueryParameter("ate");
                return resposta(200, "application/octet-stream", arq.trecho(c.substring(6), de == null ? 0 : Long.parseLong(de), ate == null ? -1 : Long.parseLong(ate)));
            }
            if (c.contains("..")) return nada();
            InputStream s = getAssets().open("site/" + c);
            if (c.equals("index.html")) s = new ByteArrayInputStream(texto(s).replaceFirst("<head>", "<head><script src=\"/midia/:ponte.js\"></script>").getBytes(StandardCharsets.UTF_8));
            String t = TIPOS.get(c.substring(c.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)); return resposta(200, t == null ? "application/octet-stream" : t, s);
        } catch (IOException | RuntimeException e) { return nada(); }
    }
    private static String texto(InputStream s) throws IOException { try (s) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n; while ((n = s.read(b)) > 0) o.write(b, 0, n); return o.toString("UTF-8"); } }
    private final class Cliente extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) { return servir(r.getUrl()); }
        @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
            Uri u = r.getUrl(); if (CASA.equals(u.getHost())) return false;
            if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { Log.w("MTV", e); }
            return true;
        }
        @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) { toca.parar(); recreate(); return true; }     // faltou memória: abre de novo
    }
}
