package io.github.mmendeswse.mendesmtv;

import android.content.Context;
import android.os.Handler;
import android.os.ParcelFileDescriptor;
import android.os.ProxyFileDescriptorCallback;
import android.os.storage.StorageManager;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** DVD copiado, em pasta VIDEO_TS ou .iso: junta as partes do filme principal como se fossem um arquivo só. */
final class Dvd {
    private static final int SETOR = 2048;
    private static final Pattern VOB = Pattern.compile("^VTS_(\\d+)_([1-9])\\.VOB$");
    static boolean eh(String c) { String m = c.toUpperCase(Locale.ROOT); return m.endsWith(".ISO") || m.matches("(.*/)?VIDEO_TS/VTS_\\d+_\\d\\.VOB"); }

    private static final class Parte { ParcelFileDescriptor f; long ini, n; Parte(ParcelFileDescriptor f, long ini, long n) { this.f = f; this.ini = ini; this.n = n; } }

    static ParcelFileDescriptor abrir(Context c, Arquivos arq, String caminho, Handler h) throws IOException {
        List<ParcelFileDescriptor> abertos = new ArrayList<>(); boolean ok = false;
        try {
            List<Parte> l = caminho.toUpperCase(Locale.ROOT).endsWith(".ISO") ? daIso(arq, caminho, abertos) : daPasta(arq, caminho, abertos);
            if (l.isEmpty()) throw new IOException("dvd");
            long total = 0; for (Parte p : l) total += p.n;
            final long tamanho = total;
            ParcelFileDescriptor r = c.getSystemService(StorageManager.class).openProxyFileDescriptor(ParcelFileDescriptor.MODE_READ_ONLY, new ProxyFileDescriptorCallback() {
                @Override public long onGetSize() { return tamanho; }
                @Override public int onRead(long de, int n, byte[] b) throws ErrnoException {
                    int feito = 0; long base = 0;
                    for (Parte p : l) {
                        while (feito < n && de + feito >= base && de + feito < base + p.n) {
                            long x = de + feito - base; int q;
                            try { q = Os.pread(p.f.getFileDescriptor(), b, feito, (int) Math.min(n - feito, p.n - x), p.ini + x); }
                            catch (java.io.InterruptedIOException e) { throw new ErrnoException("pread", OsConstants.EIO); }
                            if (q <= 0) return feito;
                            feito += q;
                        }
                        base += p.n;
                    }
                    return feito;
                }
                @Override public void onRelease() { fechar(abertos); }
            }, h);
            ok = true; return r;
        } finally { if (!ok) fechar(abertos); }
    }
    private static void fechar(List<ParcelFileDescriptor> l) { for (ParcelFileDescriptor p : l) try { p.close(); } catch (IOException e) { /* já fechado */ } }

    private static List<Parte> daPasta(Arquivos arq, String caminho, List<ParcelFileDescriptor> abertos) throws IOException {
        int b = caminho.lastIndexOf('/'); String nome = caminho.substring(b + 1).toUpperCase(Locale.ROOT), vts = nome.substring(0, nome.lastIndexOf('_') + 1); List<Parte> l = new ArrayList<>();
        for (Map.Entry<String, String> e : arq.daPasta(b < 0 ? "" : caminho.substring(0, b)).entrySet())
            if (e.getKey().startsWith(vts) && VOB.matcher(e.getKey()).matches()) { ParcelFileDescriptor f = arq.abrir(e.getValue()); abertos.add(f); l.add(new Parte(f, 0, f.getStatSize())); }
        return l;
    }

    /** Lê o índice ISO 9660 e fica com o conjunto de VOBs que tem mais dados. */
    private static List<Parte> daIso(Arquivos arq, String caminho, List<ParcelFileDescriptor> abertos) throws IOException {
        ParcelFileDescriptor f = arq.abrir(caminho); abertos.add(f);
        byte[] pvd = ler(f, 16L * SETOR, SETOR);
        if (!"CD001".equals(new String(pvd, 1, 5, StandardCharsets.ISO_8859_1))) throw new IOException("iso");
        Map<String, List<Parte>> grupos = new TreeMap<>(); long[] raiz = extensao(pvd, 156);
        for (Object[] x : pasta(f, raiz)) if ("VIDEO_TS".equals(x[0])) for (Object[] y : pasta(f, (long[]) x[1])) {
            Matcher m = VOB.matcher((String) y[0]); if (!m.matches()) continue;
            long[] e = (long[]) y[1]; grupos.computeIfAbsent(m.group(1), k -> new ArrayList<>()).add(new Parte(f, e[0], e[1]));
        }
        List<Parte> melhor = new ArrayList<>(); long mais = 0;
        for (List<Parte> g : grupos.values()) { long n = 0; for (Parte p : g) n += p.n; if (n > mais) { mais = n; melhor = g; } }
        return melhor;
    }
    private static long[] extensao(byte[] b, int o) { ByteBuffer x = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN); return new long[] { (x.getInt(o + 2) & 0xffffffffL) * SETOR, x.getInt(o + 10) & 0xffffffffL }; }
    private static List<Object[]> pasta(ParcelFileDescriptor f, long[] e) throws IOException {
        byte[] b = ler(f, e[0], (int) Math.min(e[1], 1 << 20)); List<Object[]> l = new ArrayList<>();
        for (int i = 0; i + 33 < b.length;) {
            int t = b[i] & 255; if (t == 0) { i = (i / SETOR + 1) * SETOR; continue; }
            int n = b[i + 32] & 255; if (t < 34 || i + 33 + n > b.length) break;
            l.add(new Object[] { new String(b, i + 33, n, StandardCharsets.ISO_8859_1).replaceAll(";\\d+$", "").toUpperCase(Locale.ROOT), extensao(b, i) }); i += t;
        }
        l.sort((x, y) -> ((String) x[0]).compareTo((String) y[0])); return l;
    }
    private static byte[] ler(ParcelFileDescriptor f, long de, int n) throws IOException {
        byte[] b = new byte[n]; int feito = 0;
        try { while (feito < n) { int q = Os.pread(f.getFileDescriptor(), b, feito, n - feito, de + feito); if (q <= 0) break; feito += q; } } catch (ErrnoException e) { throw new IOException(e); }
        return b;
    }
}
