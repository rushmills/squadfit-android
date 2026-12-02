package app.squadfit.girlies;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import org.json.JSONObject;

/** Fires at a reminder time; only nudges if that thing isn't done yet today. */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        if (!Reminders.enabled(c)) return;
        int slot = intent.getIntExtra("slot", -1);
        JSONObject o = Reminders.slots(c).optJSONObject(slot);
        if (o == null) return;
        String kind = o.optString("kind", "meals");
        if (Reminders.logged(c, kind) >= o.optInt("need", 1)) return;
        Reminders.makeChannel(c);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            nm.notify(5000 + slot, new NotificationCompat.Builder(c, Reminders.CHANNEL)
                .setSmallIcon(c.getApplicationInfo().icon)
                .setContentTitle(o.optString("title", "SquadFit"))
                .setContentText(o.optString("text", ""))
                .setAutoCancel(true).setContentIntent(pi)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT).build());
        } catch (SecurityException ignored) { }   // notifications turned off
    }
}
