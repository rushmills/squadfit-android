package app.squadfit.girlies;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Sends today's step count to the squad (Supabase) from the background, so friends see it without the app open.
 * The phone keeps its own login (made once from your name + PIN; the PIN itself is never stored).
 */
final class StepSync {
    private StepSync() {}
    private static volatile boolean busy = false;

    static boolean linked(Context c) { return !StepStore.prefs(c).getString("sbRefresh", "").isEmpty(); }

    /** Log in once with the same details the app uses. Returns null if OK, else a short reason. */
    static String link(Context c, String url, String key, String email, String password, double stride, double calPerMile) {
        try {
            JSONObject body = new JSONObject().put("email", email).put("password", password);
            JSONObject r = http("POST", url + "/auth/v1/token?grant_type=password", key, null, body.toString());
            if (r == null || !r.has("refresh_token")) return "Couldn't log in";
            StepStore.prefs(c).edit().putString("sbUrl", url).putString("sbKey", key)
                .putString("sbUser", r.getJSONObject("user").getString("id"))
                .putFloat("stride", (float) stride).putFloat("calMile", (float) calPerMile).apply();
            saveTokens(c, r);
            return null;
        } catch (Exception e) { return e.getClass().getSimpleName(); }
    }

    static void unlink(Context c) {
        StepStore.prefs(c).edit().remove("sbRefresh").remove("sbAccess").remove("sbExp").remove("sbUser").apply();
    }

    private static void saveTokens(Context c, JSONObject r) throws Exception {
        long exp = r.has("expires_at") ? r.getLong("expires_at") * 1000 : System.currentTimeMillis() + r.optLong("expires_in", 3600) * 1000;
        StepStore.prefs(c).edit().putString("sbAccess", r.getString("access_token")).putString("sbRefresh", r.getString("refresh_token")).putLong("sbExp", exp).apply();
    }

    /** Runs on its own thread; safe to call often (does nothing if steps haven't changed or it ran in the last few minutes). */
    static void syncSoon(Context ctx, boolean force) {
        final Context c = ctx.getApplicationContext();
        SharedPreferences p = StepStore.prefs(c);
        if (!linked(c) || busy) return;
        if (!force && System.currentTimeMillis() - p.getLong("syncAt", 0) < 10 * 60_000L) return;
        busy = true;
        new Thread(() -> { try { syncNow(c); } catch (Exception ignored) { } finally { busy = false; } }).start();
    }

    static void syncNow(Context c) throws Exception {
        SharedPreferences p = StepStore.prefs(c);
        String day = StepStore.today();
        long steps = StepStore.todaySteps(c);
        p.edit().putLong("syncAt", System.currentTimeMillis()).apply();
        if (steps <= 0 || steps == p.getLong("synced_" + day, -1)) return;
        String url = p.getString("sbUrl", ""), key = p.getString("sbKey", ""), uid = p.getString("sbUser", "");
        String token = p.getString("sbAccess", "");
        if (System.currentTimeMillis() > p.getLong("sbExp", 0) - 120_000) {   // log-in ticket expiring: get a new one
            JSONObject r = http("POST", url + "/auth/v1/token?grant_type=refresh_token", key, null, new JSONObject().put("refresh_token", p.getString("sbRefresh", "")).toString());
            if (r == null || !r.has("access_token")) { p.edit().putString("syncErr", "login expired").apply(); return; }
            saveTokens(c, r); token = r.getString("access_token");
        }
        String q = url + "/rest/v1/activities?user_id=eq." + uid + "&day=eq." + day + "&source=eq.phone";
        JSONObject existing = http("GET", q + "&select=id,steps", key, token, null);
        JSONArray rows = existing == null ? new JSONArray() : existing.optJSONArray("_list");
        long have = 0; for (int i = 0; rows != null && i < rows.length(); i++) have = Math.max(have, rows.getJSONObject(i).optLong("steps", 0));
        if (have >= steps) { p.edit().putLong("synced_" + day, steps).apply(); return; }   // never lower a bigger count (e.g. from Samsung Health)
        double miles = Math.round(steps * p.getFloat("stride", 30.2f / 63360f) * 100) / 100.0;
        JSONObject row = new JSONObject().put("user_id", uid).put("day", day).put("kind", "walk").put("source", "phone")
            .put("steps", steps).put("distance_mi", miles).put("calories", Math.round(miles * p.getFloat("calMile", 80f)));
        http("DELETE", q, key, token, null);
        http("POST", url + "/rest/v1/activities", key, token, row.toString());
        p.edit().putLong("synced_" + day, steps).putLong("syncOkAt", System.currentTimeMillis()).remove("syncErr").apply();
    }

    private static JSONObject http(String method, String u, String key, String token, String body) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
        h.setRequestMethod(method); h.setConnectTimeout(8000); h.setReadTimeout(8000);
        h.setRequestProperty("apikey", key);
        h.setRequestProperty("Authorization", "Bearer " + (token != null ? token : key));
        h.setRequestProperty("Content-Type", "application/json");
        h.setRequestProperty("Prefer", "return=minimal");
        if (body != null) { h.setDoOutput(true); try (OutputStream o = h.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); } }
        int code = h.getResponseCode();
        if (code >= 400) { h.disconnect(); return null; }
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream(), StandardCharsets.UTF_8))) { String line; while ((line = r.readLine()) != null) sb.append(line); }
        catch (Exception ignored) { }
        h.disconnect();
        String s = sb.toString().trim();
        if (s.isEmpty()) return new JSONObject();
        if (s.startsWith("[")) return new JSONObject().put("_list", new JSONArray(s));
        return new JSONObject(s);
    }
}
