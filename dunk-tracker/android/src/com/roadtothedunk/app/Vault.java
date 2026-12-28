package com.roadtothedunk.app;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.provider.MediaStore;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.util.Arrays;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Jump clips, kept in the app's private storage so no gallery or other app sees them.
 * The folder is left out of phone backups: big videos would push the check marks over the backup limit.
 */
final class Vault {
    /** Position of "One-hand dunk" in STEPS in index.html. */
    static final String UNLOCK_STEP = "s5";

    private Vault() {}

    static File dir(Context c) {
        File d = new File(c.getNoBackupFilesDir(), "clips");
        d.mkdirs();
        return d;
    }

    static boolean unlocked(Context c) {
        try {
            JSONObject climb = new JSONObject(Store.load(c)).optJSONObject("climb");
            return climb != null && climb.optBoolean(UNLOCK_STEP);
        } catch (JSONException e) {
            return false;
        }
    }

    /** The clip's file, or null when the id isn't one of ours. */
    static File file(Context c, String id) {
        if (id == null || !id.matches("[0-9]{1,19}")) return null;
        File f = new File(dir(c), id + ".mp4");
        return f.isFile() ? f : null;
    }

    /** Newest first. Built from the files, so a record without a video never shows. */
    static String list(Context c) {
        JSONArray out = new JSONArray();
        try {
            JSONObject all = new JSONObject(Store.load(c));
            String[] names = dir(c).list((d, n) -> n.matches("[0-9]+\\.mp4"));
            if (names == null) return "[]";
            Arrays.sort(names, (a, b) -> Long.compare(at(b), at(a)));
            for (String n : names) {
                JSONObject r = all.optJSONObject("v-" + at(n));
                out.put(new JSONObject().put("id", String.valueOf(at(n))).put("at", at(n))
                        .put("bytes", new File(dir(c), n).length())
                        .put("secs", r == null ? 0 : r.optInt("secs")).put("goal", r == null ? "" : r.optString("goal")));
            }
        } catch (JSONException e) {
            return out.toString();
        }
        return out.toString();
    }

    private static long at(String name) {
        return Long.parseLong(name.substring(0, name.length() - 4));
    }

    static boolean delete(Context c, String id) {
        File f = file(c, id);
        return f != null && f.delete();
    }

    /** Copies a clip to the phone's gallery. Only once the vault is open. */
    static boolean export(Context c, String id) {
        File f = file(c, id);
        if (f == null || !unlocked(c)) return false;
        ContentResolver r = c.getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Video.Media.DISPLAY_NAME, "Dunk " + id + ".mp4");
        v.put(MediaStore.Video.Media.MIME_TYPE, "video/mp4");
        v.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/Dunk");
        v.put(MediaStore.Video.Media.IS_PENDING, 1);
        Uri u = null;
        try {
            u = r.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, v);
            if (u == null) return false;
            try (OutputStream o = r.openOutputStream(u)) {
                if (o == null) throw new IOException("no stream");
                Files.copy(f.toPath(), o);
            }
            v.clear();
            v.put(MediaStore.Video.Media.IS_PENDING, 0);
            r.update(u, v, null, null);
            return true;
        } catch (IOException | RuntimeException e) {
            if (u != null) r.delete(u, null, null);
            return false;
        }
    }
}
