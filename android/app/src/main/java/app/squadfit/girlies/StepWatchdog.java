package app.squadfit.girlies;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;

/** Every ~15 minutes: make sure step counting is still on (Samsung sometimes stops it) and save the latest count. */
public class StepWatchdog extends BroadcastReceiver {
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(c, 880, new Intent(c, StepWatchdog.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.cancel(pi);
        if (!StepStore.enabled(c)) return;
        am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP, android.os.SystemClock.elapsedRealtime() + 15 * 60_000L, AlarmManager.INTERVAL_FIFTEEN_MINUTES, pi);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        if (!StepStore.enabled(c) || !StepChipPlugin.hasPermission(c)) return;
        if (!StepService.running) {
            try { ContextCompat.startForegroundService(c, new Intent(c, StepService.class)); }
            catch (Exception e) { StepStore.prefs(c).edit().putString("err", "Phone stopped counting in the background: " + e.getClass().getSimpleName()).apply(); }
        }
        final PendingResult pr = goAsync();
        StepReader.readNow(c, 3000, () -> {
            // then send today's steps to the squad (own thread; the alarm can finish meanwhile)
            StepSync.syncSoon(c, false);
            pr.finish();
        });
    }
}
