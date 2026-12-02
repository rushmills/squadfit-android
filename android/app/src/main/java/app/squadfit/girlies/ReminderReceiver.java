package app.squadfit.girlies;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;

/** Fires at the reminder times; only nudges if you haven't logged enough yet today. */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if (!Reminders.enabled(c)) return;
        int slot = intent.getIntExtra("slot", -1);
        if (slot < 0 || slot >= Reminders.TIMES.length) return;
        int[] t = Reminders.TIMES[slot];
        int kind = t[2], need = t[3];
        if (Reminders.logged(c, kind) >= need) return;
        String title, text;
        if (kind == 0) {
            String meal = slot == 0 ? "breakfast" : slot == 1 ? "lunch" : "dinner";
            title = "What did you have for " + meal + "? 🍽️";
            text = "Tap to add it to your food diary. A quick pick takes 2 seconds.";
        } else {
            title = "Water break! 💧";
            text = "You've had " + Reminders.logged(c, 1) + " glasses today. Tap to add one.";
        }
        Reminders.makeChannel(c);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            nm.notify(5000 + kind, new NotificationCompat.Builder(c, Reminders.CHANNEL)
                .setSmallIcon(c.getApplicationInfo().icon)
                .setContentTitle(title).setContentText(text)
                .setAutoCancel(true).setContentIntent(pi)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT).build());
        } catch (SecurityException ignored) { }   // notifications turned off
    }
}
