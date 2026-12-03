package app.squadfit.girlies;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.Looper;

/** Asks the step chip for its count right now (instead of trusting the last saved number), then calls back. */
final class StepReader {
    private StepReader() {}

    static void readNow(Context c, long timeoutMs, Runnable done) {
        final Context app = c.getApplicationContext();
        final SensorManager sm = (SensorManager) app.getSystemService(Context.SENSOR_SERVICE);
        final Sensor chip = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        final Handler h = new Handler(Looper.getMainLooper());
        if (chip == null || !StepChipPlugin.hasPermission(app)) { h.post(done); return; }
        final boolean[] finished = { false };
        final SensorEventListener[] holder = new SensorEventListener[1];
        final Runnable finish = () -> {
            if (finished[0]) return; finished[0] = true;
            try { sm.unregisterListener(holder[0]); } catch (Exception ignored) { }
            done.run();
        };
        holder[0] = new SensorEventListener() {
            @Override public void onSensorChanged(SensorEvent e) { StepStore.onCounter(app, (long) e.values[0]); ActivityWidget.updateAll(app, false); finish.run(); }
            @Override public void onAccuracyChanged(Sensor s, int a) { }
        };
        // maxReportLatency 0 = deliver now (also flushes anything the chip was holding back)
        sm.registerListener(holder[0], chip, SensorManager.SENSOR_DELAY_FASTEST, 0);
        try { sm.flush(holder[0]); } catch (Exception ignored) { }
        h.postDelayed(finish, timeoutMs);
    }
}
