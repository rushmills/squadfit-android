package app.squadfit.girlies;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

/**
 * Daily nudges (log your meals, do today's challenge). The web app sends the times and words,
 * so they can change without a new app. Each only shows if you haven't done that thing yet today.
 */
final class Reminders {
    static final String CHANNEL = "squadfit_reminders";
    static final int MAX = 12;
    // kind: "meals" (count logged today) or "challenge" (1 = done); need = count that means "no need to remind"
    static final String DEFAULT = "[{\"h\":10,\"m\":0,\"kind\":\"meals\",\"need\":1,\"title\":\"What did you have for breakfast? 🍳\",\"text\":\"Tap to add it. A quick pick takes 2 seconds.\"},"
        + "{\"h\":13,\"m\":0,\"kind\":\"meals\",\"need\":2,\"title\":\"What did you have for lunch? 🍛\",\"text\":\"Tap to add it to your food diary.\"},"
        + "{\"h\":16,\"m\":0,\"kind\":\"challenge\",\"need\":1,\"title\":\"Today's challenge is waiting 💪\",\"text\":\"Just 10 minutes. Keep your streak going!\"},"
        + "{\"h\":19,\"m\":0,\"kind\":\"meals\",\"need\":3,\"title\":\"What did you have for dinner? 🍽️\",\"text\":\"Tap to add it before you forget.\"}]";
    private Reminders() {}

    static boolean enabled(Context c) { return StepStore.prefs(c).getBoolean("remind", true); }

    static JSONArray slots(Context c) {
        try { return new JSONArray(StepStore.prefs(c).getString("slots", DEFAULT)); } catch (Exception e) { try { return new JSONArray(DEFAULT); } catch (Exception x) { return new JSONArray(); } }
    }

    static void scheduleAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONArray s = slots(c);
        for (int i = 0; i < MAX; i++) {
            PendingIntent pi = intent(c, i);
            am.cancel(pi);
            if (!enabled(c) || i >= s.length()) continue;
            JSONObject o = s.optJSONObject(i); if (o == null) continue;
            Calendar t = Calendar.getInstance();
            t.set(Calendar.HOUR_OF_DAY, o.optInt("h", 12)); t.set(Calendar.MINUTE, o.optInt("m", 0)); t.set(Calendar.SECOND, 0); t.set(Calendar.MILLISECOND, 0);
            if (t.getTimeInMillis() <= System.currentTimeMillis()) t.add(Calendar.DAY_OF_YEAR, 1);
            am.setInexactRepeating(AlarmManager.RTC_WAKEUP, t.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
        }
    }

    private static PendingIntent intent(Context c, int i) {
        Intent it = new Intent(c, ReminderReceiver.class).putExtra("slot", i);
        return PendingIntent.getBroadcast(c, 900 + i, it, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void makeChannel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Meal & challenge reminders", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("A nudge if you haven't logged your meals or done today's challenge yet");
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    /** What the app last told us about today (meals logged, challenge done, water). */
    static int logged(Context c, String kind) {
        android.content.SharedPreferences p = StepStore.prefs(c);
        if (!StepStore.today().equals(p.getString("countsDay", ""))) return 0;
        if ("challenge".equals(kind)) return p.getInt("challengeToday", 0);
        if ("water".equals(kind)) return p.getInt("waterToday", 0);
        return p.getInt("mealsToday", 0);
    }
}
