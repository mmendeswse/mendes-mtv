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
import android.util.Base64;
import android.util.Log;
import android.view.View;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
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
    private final Activity tela; private final Arquivos arq; private final VLCVideoLayout quadro; private final Aviso aviso;
    private final Handler principal = new Handler(Looper.getMainLooper()), disco, fim;      // disco: lê os DVDs; fim: encerra vídeos, o que pode demorar
    private LibVLC vlc; private MediaPlayer mp; private ParcelFileDescriptor aberto; private int vez; private boolean abriu;
    private final AudioManager som; private final AudioFocusRequest foco;

    Tocador(Activity tela, Arquivos arq, VLCVideoLayout quadro, Aviso aviso) {
        this.tela = tela; this.arq = arq; this.quadro = quadro; this.aviso = aviso;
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
    /** Fora da linha principal: espera o VLC ler o começo do arquivo. */
    JSONObject info(String caminho) throws IOException, JSONException, InterruptedException {
        ParcelFileDescriptor p = abrirArquivo(caminho); IMedia m = null;
        try {
            m = new Media(motor(), p.getFileDescriptor()); CountDownLatch leu = new CountDownLatch(1);
            m.setEventListener((e) -> { if (e.type == IMedia.Event.ParsedChanged) leu.countDown(); });
            if (!m.parseAsync(IMedia.Parse.ParseLocal | IMedia.Parse.ParseNetwork, 15000)) return null;
            leu.await(16, TimeUnit.SECONDS);
            return descrever(m, Dvd.eh(caminho));
        } finally { if (m != null) { m.setEventListener(null); m.release(); } fechar(p); }
    }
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

    void tocar(int id, String caminho, double t, int audio, int legenda, double ritmo, int volume, boolean parado) {
        parar(); final int minha = vez = id; abriu = false;
        new Thread(() -> {                                      // abrir no cartão pode demorar
            ParcelFileDescriptor p = null; try { p = abrirArquivo(caminho); } catch (IOException e) { Log.w("MTV", e); }
            final ParcelFileDescriptor q = p; motor();
            principal.post(() -> {
                if (vez != minha) { fechar(q); return; }
                if (q == null) { dizer(id, "erro", "qual", "arquivo"); return; }
                comecar(id, q, Dvd.eh(caminho), t, audio, legenda, ritmo, volume, parado);
            });
        }).start();
    }
    private void comecar(int id, ParcelFileDescriptor p, boolean dvd, double t, int audio, int legenda, double ritmo, int volume, boolean parado) {
        aberto = p; IMedia m = new Media(motor(), p.getFileDescriptor());
        m.setHWDecoderEnabled(true, false); m.addOption(":file-caching=1000"); m.addOption(":fd-caching=1000");
        if (t > 0 && !dvd) m.addOption(":start-time=" + t);
        if (parado) m.addOption(":start-paused");
        if (audio >= 0) m.addOption(":audio-track-id=" + audio);
        if (legenda >= 0) m.addOption(":sub-track-id=" + legenda);
        final MediaPlayer x = mp = new MediaPlayer(motor()); x.setMedia(m); m.release();
        quadro.setVisibility(View.VISIBLE); quadro.setKeepScreenOn(true);
        x.attachViews(quadro, null, true, false); som.requestAudioFocus(foco);
        x.setEventListener((e) -> {
            if (mp != x) return;
            switch (e.type) {
                case MediaPlayer.Event.Playing:
                    if (!abriu) { abriu = true; if (legenda < 0) x.setSpuTrack(-1); x.setVolume(volume); if (ritmo != 1) x.setRate((float) ritmo); if (dvd && t > 0) x.setTime((long) (t * 1000)); contar(id, x, dvd); }
                    quadro.setKeepScreenOn(true); dizer(id, "play"); break;
                case MediaPlayer.Event.Paused: quadro.setKeepScreenOn(false); dizer(id, "pause"); break;
                case MediaPlayer.Event.Buffering: dizer(id, "enche", "p", Math.round(e.getBuffering())); break;
                case MediaPlayer.Event.TimeChanged: dizer(id, "tempo", "t", e.getTimeChanged() / 1000.0); break;
                case MediaPlayer.Event.LengthChanged: dizer(id, "dura", "d", e.getLengthChanged() / 1000.0); break;
                case MediaPlayer.Event.ESAdded: if (legenda < 0 && abriu && semLegenda) x.setSpuTrack(-1); break;
                case MediaPlayer.Event.EndReached: quadro.setKeepScreenOn(false); dizer(id, "fim"); break;
                case MediaPlayer.Event.EncounteredError: dizer(id, "erro", "qual", "formato"); break;
                default:
            }
        });
        semLegenda = legenda < 0; x.play();
    }
    private boolean semLegenda = true;
    private void contar(int id, MediaPlayer x, boolean dvd) {
        IMedia m = x.getMedia(); if (m == null) return;
        try { JSONObject i = descrever(m, dvd); dizer(id, "abriu", "d", Math.max(0, x.getLength()) / 1000.0, "info", i == null ? JSONObject.NULL : i); } catch (JSONException e) { Log.w("MTV", e); } finally { m.release(); }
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
        try { IMedia.Stats s = m.getStats(); return s == null ? null : new JSONObject().put("imagens", s.displayedPictures).put("perdidas", s.lostPictures).put("lidas", s.decodedVideo).put("sons", s.playedAbuffers).put("audio", mp.getAudioTrack()).put("legenda", mp.getSpuTrack()); } finally { m.release(); }
    }
    void parar() {
        vez = 0; final MediaPlayer x = mp; final ParcelFileDescriptor p = aberto; mp = null; aberto = null;
        quadro.setKeepScreenOn(false);
        if (x == null) { fechar(p); return; }
        x.setEventListener(null); x.detachViews(); quadro.setVisibility(View.GONE); som.abandonAudioFocusRequest(foco);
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
            for (double f : new double[] { 0.2, 0.35, 0.5, 0.65 }) {
                Bitmap b = r.getFrameAtTime((long) (d * f * 1000), MediaMetadataRetriever.OPTION_CLOSEST_SYNC); if (b == null) continue;
                double[] x = detalhe(b); if (x[0] > mais) { mais = x[0]; melhor = b; }
                if (x[0] > 25 && x[1] > 35) break;
            }
            if (melhor == null) return null;
            double e = Math.min(1, (double) largura / melhor.getWidth()); ByteArrayOutputStream s = new ByteArrayOutputStream();
            Bitmap.createScaledBitmap(melhor, (int) Math.round(melhor.getWidth() * e), (int) Math.round(melhor.getHeight() * e), true).compress(Bitmap.CompressFormat.JPEG, 82, s);
            return Base64.encodeToString(s.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) { Log.i("MTV", "sem foto: " + e); return null; }
        finally { try { r.release(); } catch (Exception e) { /* nada a fazer */ } }
    }
    private static double[] detalhe(Bitmap b) {
        Bitmap m = Bitmap.createScaledBitmap(b, 32, 18, true); double s = 0, q = 0; int n = 32 * 18;
        for (int y = 0; y < 18; y++) for (int x = 0; x < 32; x++) { int c = m.getPixel(x, y); double l = 0.3 * Color.red(c) + 0.6 * Color.green(c) + 0.1 * Color.blue(c); s += l; q += l * l; }
        s /= n; return new double[] { Math.sqrt(Math.max(0, q / n - s * s)), s };
    }
}
