package com.roadtothedunk.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalDate;
import org.json.JSONException;
import org.json.JSONObject;

/** The saved sessions, shared by the page and the widget. Each write changes one record, so neither undoes the other. */
final class Store {
    private Store() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("dunk", Context.MODE_PRIVATE);
    }

    static synchronized String load(Context c) {
        return prefs(c).getString("docs", "{}");
    }

    static synchronized boolean save(Context c, String id, String json) {
        try {
            JSONObject all = new JSONObject(load(c));
            all.put(id, new JSONObject(json));
            return prefs(c).edit().putString("docs", all.toString()).commit();
        } catch (JSONException e) {
            return false;
        }
    }

    static synchronized boolean toggle(Context c, LocalDate date, String key) {
        try {
            JSONObject all = new JSONObject(load(c));
            JSONObject day = all.optJSONObject("d-" + date);
            if (day == null) day = new JSONObject();
            boolean on = !day.optBoolean(key);
            day.put(key, on);
            if (on && key.equals("ball") && day.optString("focus").isEmpty()) {
                day.put("focus", Plan.FOCUS[date.getDayOfWeek().getValue() - 1]);
            }
            return save(c, "d-" + date, day.toString());
        } catch (JSONException e) {
            return false;
        }
    }
}
