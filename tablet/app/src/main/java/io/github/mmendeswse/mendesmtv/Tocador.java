package io.github.mmendeswse.mendesmtv;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadataRetriever;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.videolan.libvlc.LibVLC;
import org.videolan.libvlc.Media;
import org.videolan.libvlc.MediaPlayer;
import org.videolan.libvlc.interfaces.IMedia;
import org.videolan.libvlc.util.VLCVideoLayout;

/** Toca com o motor do VLC (libVLC), que conhece todos os formatos. A imagem fica atrás da página, que desenha os botões por cima. */
final class Tocador {
    interface Aviso { void de(JSONObject x); }
    private final Activity tela; private final Arquivos arq; private final FrameLayout quadro; private final Aviso aviso;
    private final Handler principal = new Handler(Looper.getMainLooper()), disco, fim;      // disco: lê os DVDs; fim: encerra vídeos, o que pode demorar
    private LibVLC vlc; private MediaPlayer mp; private ParcelFileDescriptor aberto; private int vez; private boolean abriu;
    private final AudioManager som; private final AudioFocusRequest foco;

    Tocador(Activity tela, Arquivos arq, FrameLayout quadro, Aviso aviso) {
        this.tela = tela; this.arq = arq; this.quadro = quadro; this.aviso = aviso;
        apagar = () -> quadro.setKeepScreenOn(false);
        disco = linha("disco"); fim = linha("fim");
        som = tela.getSystemService(AudioManager.class);
        foco = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build())
            .setOnAudioFocusChangeListener((m) -> { if (m == AudioManager.AUDIOFOCUS_LOSS || m == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) pausar(); }, principal).build();
        tela.registerReceiver(semFone, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));      // tirou o fone
    }
    private final BroadcastReceiver semFone = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { pausar(); } };
    void encerrar() { parar(); try { tela.unregisterReceiver(semFone); } catch (IllegalArgumentException e) { /* não estava ligado */ } fim.post(() -> { synchronized (this) { if (vlc != null) vlc.release(); vlc = null; } fim.getLooper().quitSafely(); disco.getLooper().quitSafely(); }); }
    private static Handler linha(String n) { HandlerThread t = new HandlerThread(n); t.start(); return new Handler(t.getLooper()); }
    private synchronized LibVLC motor() {
        if (vlc == null) { ArrayList<String> o = new ArrayList<>(); o.add("--no-sub-autodetect-file"); o.add("--no-video-title-show"); o.add("--audio-time-stretch"); vlc = new LibVLC(tela.getApplicationContext(), o); }
        return vlc;
    }
    private ParcelFileDescriptor abrirArquivo(String c) throws IOException { return Dvd.eh(c) ? Dvd.abrir(tela, arq, c, disco) : arq.abrir(c); }
    private static void fechar(ParcelFileDescriptor p) { if (p != null) try { p.close(); } catch (IOException e) { /* já fechado */ } }

    /* ---------- o que há dentro do arquivo ---------- */
    private static String txt(String s) { return s == null ? "" : s.length() > 80 ? s.substring(0, 80) : s; }
    private static JSONObject descrever(IMedia m, boolean dvd) throws JSONException {
        JSONArray sons = new JSONArray(), legendas = new JSONArray(); JSONObject video = null;
        for (int i = 0; i < m.getTrackCount(); i++) {
            IMedia.Track t = m.getTrack(i); if (t == null) continue;
            String l = txt(t.language), codec = txt(t.codec); if (l.equalsIgnoreCase("und")) l = "";
            JSONObject x = new JSONObject().put("i", t.id).put("idioma", l).put("titulo", txt(t.description)).put("codec", codec);
            if (t instanceof IMedia.VideoTrack) { IMedia.VideoTrack v = (IMedia.VideoTrack) t; if (video == null) video = x.put("l", v.width).put("a", v.height); }
            else if (t instanceof IMedia.AudioTrack) { int n = ((IMedia.AudioTrack) t).channels; sons.put(x.put("canais", n == 1 ? "mono" : n == 2 ? "estéreo" : n == 6 ? "5.1" : n == 8 ? "7.1" : "").put("padrao", false)); }
            else if (t instanceof IMedia.SubtitleTrack) legendas.put(x.put("forcada", txt(t.description).matches("(?i).*(forced|forçad|forcad).*")).put("imagem", false));
        }
        if (video == null && sons.length() == 0) return null;
        return new JSONObject().put("formato", dvd ? "dvd" : "vlc").put("dur", Math.max(0, m.getDuration()) / 1000.0).put("video", video == null ? JSONObject.NULL : video).put("audios", sons).put("legendas", legendas);
    }

    /* ---------- tocar (tudo aqui na linha principal) ---------- */
    private void dizer(int id, String tipo, Object... x) { try { JSONObject o = new JSONObject().put("id", id).put("tipo", tipo); for (int i = 0; i < x.length; i += 2) o.put((String) x[i], x[i + 1]); aviso.de(o); } catch (JSONException e) { Log.w("MTV", e); } }

    void tocar(int id, String caminho, double t, int audio, String idioma, int legenda, double ritmo, int volume, boolean parado) {
        parar(); final int minha = vez = id; abriu = false;
        // na mesma fila que encerra: dois vídeos vivos ao mesmo tempo, na mesma tela, às vezes deixavam a imagem parada com o som andando
        Runnable abrir = () -> {
            ParcelFileDescriptor p = null; try { p = abrirArquivo(caminho); } catch (IOException e) { Log.w("MTV", e); }
            final ParcelFileDescriptor q = p; motor();
            principal.post(() -> {
                if (vez != minha) { fechar(q); return; }
                if (q == null) { dizer(id, "erro", "qual", "arquivo"); return; }
                comecar(id, q, Dvd.eh(caminho), t, audio, idioma, legenda, ritmo, volume, parado);
            });
        };
        fim.post(abrir);
    }
    private void comecar(int id, ParcelFileDescriptor p, boolean dvd, double t, int audio, String idioma, int legenda, double ritmo, int volume, boolean parado) {
        aberto = p; IMedia m = new Media(motor(), p.getFileDescriptor());
        m.setHWDecoderEnabled(true, false); m.addOption(":file-caching=1000"); m.addOption(":fd-caching=1000");
        if (t > 0 && !dvd) m.addOption(":start-time=" + t);
        if (parado) m.addOption(":start-paused");
        if (audio >= 0) m.addOption(":audio-track-id=" + audio); else if (idioma.matches("[a-z]{2,3}")) m.addOption(":audio-language=" + idioma);
        if (legenda >= 0) m.addOption(":sub-track-id=" + legenda);
        final MediaPlayer x = mp = new MediaPlayer(motor()); x.setMedia(m); m.release();
        quadro.setVisibility(View.VISIBLE); quadro.setKeepScreenOn(true);
        VLCVideoLayout v = new VLCVideoLayout(tela); quadro.removeAllViews(); quadro.addView(v, new FrameLayout.LayoutParams(-1, -1));       // uma tela nova para cada vídeo
        x.attachViews(v, null, true, false); som.requestAudioFocus(foco);
        x.setEventListener((e) -> {
            if (mp != x) return;
            switch (e.type) {
                case MediaPlayer.Event.Playing:
                    if (!abriu) { abriu = true; if (legenda < 0) x.setSpuTrack(-1); x.setVolume(volume); if (ritmo != 1) x.setRate((float) ritmo); if (dvd && t > 0) x.setTime((long) (t * 1000)); contar(id, x, dvd, "abriu"); }
                    principal.removeCallbacks(apagar); quadro.setKeepScreenOn(true); dizer(id, "play"); break;
                case MediaPlayer.Event.Paused: principal.removeCallbacks(apagar); principal.postDelayed(apagar, 10 * 60000); dizer(id, "pause"); break;
                case MediaPlayer.Event.Buffering: dizer(id, "enche", "p", Math.round(e.getBuffering())); break;
                case MediaPlayer.Event.TimeChanged: dizer(id, "tempo", "t", e.getTimeChanged() / 1000.0); break;
                case MediaPlayer.Event.LengthChanged: dizer(id, "dura", "d", e.getLengthChanged() / 1000.0); break;
                case MediaPlayer.Event.ESAdded:          // no DVD e no TS as faixas aparecem aos poucos
                    if (!abriu) break; if (semLegenda) x.setSpuTrack(-1);
                    principal.removeCallbacksAndMessages(x); principal.postAtTime(() -> { if (mp == x) contar(id, x, dvd, "faixas"); }, x, SystemClock.uptimeMillis() + 400); break;
                case MediaPlayer.Event.EndReached: principal.removeCallbacks(apagar); quadro.setKeepScreenOn(false); dizer(id, "fim"); break;
                case MediaPlayer.Event.EncounteredError: dizer(id, "erro", "qual", "formato"); break;
                default:
            }
        });
        semLegenda = legenda < 0; x.play();
    }
    private final Runnable apagar;      // pausado, a tela fica acesa por mais dez minutos: dá tempo de a página mostrar o que está passando
    private boolean semLegenda = true;
    private void contar(int id, MediaPlayer x, boolean dvd, String tipo) {
        IMedia m = x.getMedia(); if (m == null) return;
        try { JSONObject i = descrever(m, dvd); if (i != null) i.put("tocando", x.getAudioTrack()); dizer(id, tipo, "d", Math.max(0, x.getLength()) / 1000.0, "info", i == null ? JSONObject.NULL : i); } catch (JSONException e) { Log.w("MTV", e); } finally { m.release(); }
    }
    void pausar() { if (mp != null && mp.isPlaying()) mp.pause(); }
    void mandar(int id, String o, double n) {
        final MediaPlayer x = mp; if (x == null || id != vez) return;
        switch (o) {
            case "play": som.requestAudioFocus(foco); x.play(); break;
            case "pause": pausar(); break;
            case "ir": x.setTime((long) (n * 1000)); break;
            case "ritmo": x.setRate((float) n); break;
            case "volume": x.setVolume((int) n); break;
            case "audio": x.setAudioTrack((int) n); break;
            case "legenda": semLegenda = n < 0; x.setSpuTrack((int) n); break;
            case "atraso": x.setSpuDelay((long) (n * 1e6)); break;
            default:
        }
    }
    /** Quantas imagens e quantos trechos de som o VLC já mostrou: diz se o vídeo está mudo ou sem imagem. */
    JSONObject numeros() throws JSONException {
        IMedia m = mp == null ? null : mp.getMedia(); if (m == null) return null;
        try { IMedia.Stats s = m.getStats(); return s == null ? null : new JSONObject().put("imagens", s.displayedPictures).put("sons", s.playedAbuffers).put("audio", mp.getAudioTrack()).put("legenda", mp.getSpuTrack()); } finally { m.release(); }
    }
    void parar() {
        vez = 0; final MediaPlayer x = mp; final ParcelFileDescriptor p = aberto; mp = null; aberto = null;
        principal.removeCallbacks(apagar); quadro.setKeepScreenOn(false);
        if (x == null) { fechar(p); return; }
        x.setEventListener(null); x.detachViews(); quadro.removeAllViews(); quadro.setVisibility(View.GONE); som.abandonAudioFocusRequest(foco);
        fim.post(() -> { x.stop(); x.release(); fechar(p); });
    }

    /* ---------- foto de um trecho, para o título que veio sem imagem ---------- */
    /** Usa o leitor do Android, que não conhece todos os formatos: null quando não consegue. */
    String foto(String caminho, int largura) {
        if (Dvd.eh(caminho)) return null;
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try (ParcelFileDescriptor p = arq.abrir(caminho)) {
            r.setDataSource(p.getFileDescriptor());
            long d = Long.parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)); Bitmap melhor = null; double mais = -1;
            for (double f : PONTOS) {
                Bitmap b = r.getFrameAtTime((long) (d * f * 1000), MediaMetadataRetriever.OPTION_CLOSEST_SYNC); if (b == null) continue;
                double[] x = medir(b); if (x[1] < 32 || x[2] < 0.25) continue;             // escura
                double nota = x[0] * Math.min(1, x[1] / 50) * Math.min(1, x[2] / 0.5); if (nota > mais) { mais = nota; melhor = b; }
                if (x[0] > 22 && x[1] > 50 && x[2] > 0.5) break;
            }
            if (melhor == null) return null;
            double e = Math.min(1, (double) largura / melhor.getWidth()); ByteArrayOutputStream s = new ByteArrayOutputStream();
            Bitmap.createScaledBitmap(melhor, (int) Math.round(melhor.getWidth() * e), (int) Math.round(melhor.getHeight() * e), true).compress(Bitmap.CompressFormat.JPEG, 82, s);
            return Base64.encodeToString(s.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) { Log.i("MTV", "sem foto: " + e); return null; }
        finally { try { r.release(); } catch (Exception e) { /* nada a fazer */ } }
    }
    private static final double[] PONTOS = { 0.2, 0.35, 0.5, 0.65, 0.27, 0.43, 0.58, 0.73, 0.12, 0.8, 0.16, 0.31 };
    /** Contraste, brilho e quanto não é escuro, no miolo da imagem: a mesma conta do js/quadros.js. */
    private static double[] medir(Bitmap b) {
        Bitmap m = Bitmap.createScaledBitmap(b, 32, 18, true); double s = 0, q = 0, claros = 0; int n = 24 * 12;
        for (int y = 3; y < 15; y++) for (int x = 4; x < 28; x++) { int c = m.getPixel(x, y); double l = 0.3 * Color.red(c) + 0.6 * Color.green(c) + 0.1 * Color.blue(c); s += l; q += l * l; if (l > 40) claros++; }
        s /= n; return new double[] { Math.sqrt(Math.max(0, q / n - s * s)), s, claros / n };
    }
}
