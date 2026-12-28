package com.roadtothedunk.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Iterator;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Home screen widget: today's sessions with check marks, and the week's progress. */
public class Widget extends AppWidgetProvider {
    static final String TOGGLE = "com.roadtothedunk.app.TOGGLE";
    static final String NEW_DAY = "com.roadtothedunk.app.NEW_DAY";
    private static final int[] CELL = {R.id.c0, R.id.c1, R.id.c2, R.id.c3};
    private static final int[] BOX = {R.id.b0, R.id.b1, R.id.b2, R.id.b3};
    private static final int[] TEXT = {R.id.t0, R.id.t1, R.id.t2, R.id.t3};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        refresh(c);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (TOGGLE.equals(a) && i.getData() != null) {
            // A tap on a widget still showing yesterday only refreshes it
            LocalDate today = LocalDate.now();
            if (today.toString().equals(i.getData().getHost())) Store.toggle(c, today, i.getData().getLastPathSegment());
            refresh(c);
        } else if (NEW_DAY.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)) {
            refresh(c);
        } else {
            super.onReceive(c, i);
        }
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        ComponentName me = new ComponentName(c, Widget.class);
        if (m == null || m.getAppWidgetIds(me).length == 0) return;
        m.updateAppWidget(me, build(c, LocalDate.now()));
        long midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 1000;
        c.getSystemService(AlarmManager.class).set(AlarmManager.RTC, midnight, PendingIntent.getBroadcast(c, 9,
                new Intent(c, Widget.class).setAction(NEW_DAY), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    static RemoteViews build(Context c, LocalDate date) {
        JSONObject all;
        try {
            all = new JSONObject(Store.load(c));
        } catch (JSONException e) {
            all = new JSONObject();
        }
        int day = date.getDayOfWeek().getValue() - 1;
        LocalDate monday = date.minusDays(day);
        JSONObject week = record(all, "w-" + monday), today = record(all, "d-" + date);
        boolean tue = week.optBoolean("g1"), thu = week.optBoolean("g3"), game = Plan.isGame(day, tue, thu) && !isOff(all, date, "prac");
        String note = note(all, date);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        int n = 0, done = 0, total = 0, goal = 0;
        for (int k = 0; k < Plan.KEYS.length; k++) {
            String key = Plan.KEYS[k];
            int count = 0;
            boolean[] off = new boolean[7];
            for (int d = 0; d < 7; d++) {
                if (record(all, "d-" + monday.plusDays(d)).optBoolean(key)) count++;
                off[d] = isOff(all, monday.plusDays(d), key);
            }
            int target = Plan.goal(k, tue, thu, off);
            total += Math.min(count, target);
            goal += target;
            if (off[day] || !Plan.planned(key, day, tue, thu)) continue;
            boolean on = today.optBoolean(key);
            String name = Plan.name(key, game);
            if (on) done++;
            v.setViewVisibility(CELL[n], View.VISIBLE);
            v.setTextViewText(TEXT[n], name);
            v.setImageViewResource(BOX[n], on ? R.drawable.check_on : R.drawable.check_off);
            v.setContentDescription(CELL[n], name + (on ? ", done" : ", not done"));
            Intent tap = new Intent(c, Widget.class).setAction(TOGGLE).setData(Uri.parse("dunk://" + date + "/" + key));
            v.setOnClickPendingIntent(CELL[n], PendingIntent.getBroadcast(c, 0, tap, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            n++;
        }
        for (int i = n; i < 4; i++) v.setViewVisibility(CELL[i], View.INVISIBLE);
        v.setViewVisibility(R.id.row1, n > 2 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.row0, n > 0 ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.rest, n == 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.day, date.format(DateTimeFormatter.ofPattern("EEEE", Locale.US)));
        v.setTextViewText(R.id.sum, n == 0 ? (note == null ? "Rest day" : "Time off") : done == n ? "All done" : done + " of " + n + " done");
        v.setTextViewText(R.id.rest, note == null ? "Nothing today. Let your legs recover." : note);
        v.setTextViewText(R.id.wk, (goal == 0 ? "Week off" : "This week " + total + " of " + goal) + (note == null || n == 0 ? "" : " · " + note));
        v.setProgressBar(R.id.bar, Math.max(goal, 1), total, false);
        v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }

    private static boolean covers(JSONObject b, LocalDate d) {
        return !b.optBoolean("gone") && !b.optString("from").isEmpty()
                && b.optString("from").compareTo(d.toString()) <= 0 && b.optString("to").compareTo(d.toString()) >= 0;
    }

    private static boolean isOff(JSONObject all, LocalDate date, String key) {
        for (Iterator<String> i = all.keys(); i.hasNext(); ) {
            String id = i.next();
            if (!id.startsWith("b-") || !covers(record(all, id), date)) continue;
            JSONArray off = record(all, id).optJSONArray("off");
            for (int n = 0; off != null && n < off.length(); n++) if (key.equals(off.optString(n))) return true;
        }
        return false;
    }

    /** The first note that covers the day, or null. */
    private static String note(JSONObject all, LocalDate date) {
        for (Iterator<String> i = all.keys(); i.hasNext(); ) {
            String id = i.next();
            if (!id.startsWith("b-") || !covers(record(all, id), date)) continue;
            String text = record(all, id).optString("note");
            return text.isEmpty() ? "Time off" : text;
        }
        return null;
    }

    private static JSONObject record(JSONObject all, String id) {
        JSONObject o = all.optJSONObject(id);
        return o == null ? new JSONObject() : o;
    }
}
