package app.squadfit.girlies;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.util.Calendar;

/** Daily nudges to log meals and water. They only show if you haven't logged enough yet that day. */
final class Reminders {
    static final String CHANNEL = "squadfit_reminders";
    // hour, minute, kind, how many logged already means "no need to remind"
    static final int[][] TIMES = {
        { 9, 30, 0, 1 },   // breakfast: no meals yet
        { 13, 30, 0, 2 },  // lunch: fewer than 2 meals
        { 19, 30, 0, 3 },  // dinner: fewer than 3 meals
        { 11, 0, 1, 2 },   // water: fewer than 2 glasses
        { 15, 0, 1, 4 },   // water: fewer than 4
        { 18, 0, 1, 6 },   // water: fewer than 6
    };
    private Reminders() {}

    static boolean enabled(Context c) { return StepStore.prefs(c).getBoolean("remind", true); }

    static void scheduleAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        for (int i = 0; i < TIMES.length; i++) {
            PendingIntent pi = intent(c, i);
            am.cancel(pi);
            if (!enabled(c)) continue;
            Calendar t = Calendar.getInstance();
            t.set(Calendar.HOUR_OF_DAY, TIMES[i][0]); t.set(Calendar.MINUTE, TIMES[i][1]); t.set(Calendar.SECOND, 0); t.set(Calendar.MILLISECOND, 0);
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
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Meal & water reminders", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("A nudge if you haven't logged your meals or water yet");
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    /** What the app last told us: meals and glasses of water logged today. */
    static int logged(Context c, int kind) {
        android.content.SharedPreferences p = StepStore.prefs(c);
        if (!StepStore.today().equals(p.getString("countsDay", ""))) return 0;
        return kind == 0 ? p.getInt("mealsToday", 0) : p.getInt("waterToday", 0);
    }
}
