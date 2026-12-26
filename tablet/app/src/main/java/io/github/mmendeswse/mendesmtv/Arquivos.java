package io.github.mmendeswse.mendesmtv;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Leitura da pasta que a pessoa escolheu, no cartão ou no tablet. Nunca grava. */
final class Arquivos {
    private static final String LOCAL = "com.android.externalstorage.documents";
    private static final Pattern OCULTA = Pattern.compile("^(\\$|\\.|System Volume Information$).*", Pattern.CASE_INSENSITIVE);
    private final ContentResolver cr;
    private volatile Uri raiz;

    Arquivos(Context c) { cr = c.getContentResolver(); }

    void usar(Uri u) { raiz = u; }
    boolean tem() { return raiz != null; }
    /** Só pasta do cartão ou do próprio tablet: nuvem e outros provedores não têm caminho. */
    static boolean serve(Uri u) { return u != null && LOCAL.equals(u.getAuthority()); }
    static String nomeDe(Uri u) {
        String id = DocumentsContract.getTreeDocumentId(u), n = id.substring(id.lastIndexOf('/') + 1);
        n = n.substring(n.indexOf(':') + 1);
        return n.isEmpty() ? "Cartão" : n;
    }

    private String id(String caminho) throws FileNotFoundException {
        Uri r = raiz; if (r == null) throw new FileNotFoundException("sem pasta");
        for (String p : caminho.split("/")) if (p.isEmpty() || p.equals("..") || p.equals(".")) if (!caminho.isEmpty()) throw new FileNotFoundException(caminho);
        String base = DocumentsContract.getTreeDocumentId(r);
        return caminho.isEmpty() ? base : base.endsWith(":") ? base + caminho : base + "/" + caminho;
    }
    private Uri uri(String caminho) throws FileNotFoundException { return DocumentsContract.buildDocumentUriUsingTree(raiz, id(caminho)); }

    interface Achado { void em(String caminho, String nome, long tamanho, long data) throws JSONException; }
    /** Os arquivos de uma pasta; as subpastas vão para a fila, quando há uma. */
    private void ler(String dir, ArrayDeque<String> fila, Achado f) throws IOException, JSONException {
        String pre = dir.isEmpty() ? "" : dir + "/";
        try (Cursor c = cr.query(DocumentsContract.buildChildDocumentsUriUsingTree(raiz, id(dir)),
                new String[] { Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED }, null, null, null)) {
            if (c == null) throw new IOException("pasta");
            while (c.moveToNext()) {
                String n = c.getString(0); if (n == null) continue;
                if (Document.MIME_TYPE_DIR.equals(c.getString(1))) { if (fila != null && !OCULTA.matcher(n).matches()) fila.add(pre + n); }
                else f.em(pre + n, n, c.getLong(2), c.getLong(3));
            }
        } catch (SecurityException | IllegalArgumentException | IllegalStateException e) { throw new IOException(e); }
    }
    JSONObject listar() throws IOException, JSONException {
        ArrayDeque<String> fila = new ArrayDeque<>(); JSONArray l = new JSONArray(); int erros = 0;
        Achado f = (c, n, t, d) -> l.put(new JSONArray().put(c).put(t).put(d));
        ler("", fila, f);
        while (!fila.isEmpty()) try { ler(fila.poll(), fila, f); } catch (IOException e) { erros++; }
        return new JSONObject().put("achados", l).put("erros", erros);
    }
    /** Os arquivos diretos de uma pasta: nome em maiúsculas → caminho. */
    java.util.TreeMap<String, String> daPasta(String dir) throws IOException {
        java.util.TreeMap<String, String> m = new java.util.TreeMap<>();
        try { ler(dir, null, (c, n, t, d) -> m.put(n.toUpperCase(java.util.Locale.ROOT), c)); } catch (JSONException e) { throw new IOException(e); }
        return m;
    }
    JSONObject info(String caminho) throws JSONException {
        try (Cursor c = cr.query(uri(caminho), new String[] { Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED }, null, null, null)) {
            return c != null && c.moveToFirst() ? new JSONObject().put("tamanho", c.getLong(0)).put("data", c.getLong(1)) : null;
        } catch (FileNotFoundException | RuntimeException e) { return null; }
    }
    ParcelFileDescriptor abrir(String caminho) throws FileNotFoundException {
        try {
            ParcelFileDescriptor p = cr.openFileDescriptor(uri(caminho), "r"); if (p == null) throw new FileNotFoundException(caminho); return p;
        } catch (SecurityException | IllegalArgumentException | IllegalStateException e) { throw new FileNotFoundException(caminho); }
    }
    /** Um trecho do arquivo, de "de" até antes de "ate"; ate negativo é o fim. */
    InputStream trecho(String caminho, long de, long ate) throws IOException {
        FileInputStream f = new ParcelFileDescriptor.AutoCloseInputStream(abrir(caminho));
        try { f.getChannel().position(de); } catch (IOException e) { f.close(); throw e; }
        if (ate < 0) return f;
        return new InputStream() {
            long falta = Math.max(0, ate - de);
            @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 1 ? -1 : b[0] & 255; }
            @Override public int read(byte[] b, int o, int n) throws IOException {
                if (falta <= 0) return -1;
                int r = f.read(b, o, (int) Math.min(n, falta)); if (r > 0) falta -= r; return r;
            }
            @Override public int available() { return (int) Math.min(falta, 1 << 16); }
            @Override public void close() throws IOException { f.close(); }
        };
    }
}
