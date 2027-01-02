package org.example.cameraratetest;

import android.Manifest;
import android.content.ContentValues;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Matrix;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.CaptureResult;
import android.hardware.camera2.TotalCaptureResult;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Range;
import android.util.Size;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.ComponentActivity;
import androidx.camera.camera2.interop.Camera2CameraInfo;
import androidx.camera.camera2.interop.Camera2Interop;
import androidx.camera.camera2.interop.ExperimentalCamera2Interop;
import androidx.camera.core.CameraInfo;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.lifecycle.ProcessCameraProvider;
import com.google.mediapipe.framework.image.BitmapImageBuilder;
import com.google.mediapipe.tasks.components.containers.Landmark;
import com.google.mediapipe.tasks.components.containers.NormalizedLandmark;
import com.google.mediapipe.tasks.core.BaseOptions;
import com.google.mediapipe.tasks.core.Delegate;
import com.google.mediapipe.tasks.vision.core.RunningMode;
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker;
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarkerResult;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.GZIPOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * One controlled experiment (2 Jan 2027): does asking Android for 30 to 30 pictures a second, with automatic exposure left
 * ON, give better movement data than the phone's usual changing rate? Rules: bench/results/2027-01-02-android-30fps/CRITERIA.md.
 * Saves numbers and body points only, never a picture. No internet permission.
 */
@androidx.annotation.OptIn(markerClass = ExperimentalCamera2Interop.class)
public class MainActivity extends ComponentActivity {
    private static final int W = 1280, H = 960;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private TextView cue, info;
    private ImageView view;
    private LinearLayout buttons;
    private ToneGenerator tone;
    private ProcessCameraProvider provider;
    private PoseLandmarker pose;
    private Range<Integer> auto;
    private final Range<Integer> fixed = new Range<>(30, 30);
    private JSONObject out;
    private JSONArray runs;
    private volatile Run run;
    private boolean realtimeClock;
    private long lastTs = 0;

    /** One block: one setting, one script. */
    private static final class Run {
        String setting, script; long started; boolean recording;
        final JSONArray frames = new JSONArray(), sensor = new JSONArray(), heat = new JSONArray(), cues = new JSONArray();
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(Color.BLACK); root.setPadding(24, 90, 24, 40);
        cue = new TextView(this); cue.setTextColor(Color.WHITE); cue.setTextSize(34); cue.setGravity(Gravity.CENTER);
        info = new TextView(this); info.setTextColor(Color.LTGRAY); info.setTextSize(14);
        view = new ImageView(this); view.setScaleX(-1);
        buttons = new LinearLayout(this); buttons.setOrientation(LinearLayout.VERTICAL);
        root.addView(cue); root.addView(view, new LinearLayout.LayoutParams(-1, 0, 1)); root.addView(info); root.addView(buttons);
        setContentView(root);
        tone = new ToneGenerator(AudioManager.STREAM_MUSIC, 90);
        cue.setText("Camera rate test");
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) prepare();
        else requestPermissions(new String[] {Manifest.permission.CAMERA}, 1);
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        super.onRequestPermissionsResult(code, p, r);
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) prepare(); else info.setText("The camera permission is needed.");
    }

    private void prepare() {
        var future = ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            try {
                provider = future.get();
                CameraInfo ci = CameraSelector.DEFAULT_FRONT_CAMERA.filter(provider.getAvailableCameraInfos()).get(0);
                Camera2CameraInfo c2 = Camera2CameraInfo.from(ci);
                Range<Integer>[] ranges = c2.getCameraCharacteristic(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
                Integer source = c2.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE);
                realtimeClock = source != null && source == CameraCharacteristics.SENSOR_INFO_TIMESTAMP_SOURCE_REALTIME;
                boolean has = false; StringBuilder list = new StringBuilder();
                for (Range<Integer> r : ranges) {
                    list.append(r.getLower()).append('-').append(r.getUpper()).append("  ");
                    if (r.equals(fixed)) has = true;
                    // "Usual" = reaches 30 but may slow down: the widest such range.
                    if (r.getUpper() == 30 && r.getLower() < 30 && (auto == null || r.getLower() < auto.getLower())) auto = r;
                }
                out = new JSONObject().put("tool", "camera-rate-test 1").put("model", Build.MANUFACTURER + " " + Build.MODEL).put("android", Build.VERSION.SDK_INT)
                    .put("ranges", list.toString().trim()).put("fixed30", has).put("usual", auto == null ? JSONObject.NULL : auto.toString()).put("realtimeClock", realtimeClock);
                info.setText("Rates this phone offers: " + list + "\nFixed 30: " + (has ? "yes" : "NO, the experiment stops here"));
                if (!has || auto == null) { runs = new JSONArray(); save("ranges-only"); return; }
                button("1. Movement test, normal light (about 9 minutes)", () -> movement("normal"));
                button("2. Movement test, dim light (about 9 minutes)", () -> movement("dim"));
                button("3. Heat: usual rate (10 minutes)", () -> heat("usual"));
                button("4. Heat: fixed 30 (10 minutes)", () -> heat("fixed30"));
            } catch (Exception e) { fail(e); }
        }, getMainExecutor());
    }

    private void button(String text, Runnable go) {
        Button b = new Button(this); b.setText(text); b.setAllCaps(false); b.setOnClickListener(v -> go.run()); buttons.addView(b);
    }

    private static final Object[][] MOVES = {{15, "STAND STILL", "still"}, {8, "GET READY: SQUATS", "ready"}, {45, "SQUATS, until told to stop", "squat"}, {5, "STOP. Stand still", "rest"},
        {7, "TURN SIDE-ON: HEEL RAISES", "ready"}, {35, "HEEL RAISES, until told to stop", "calf-raise"}, {5, "STOP. Face the phone", "rest"}};

    private void movement(String light) { begin("movement-" + light, new String[] {"usual", "fixed30", "fixed30", "usual"}, MOVES); }
    private void heat(String setting) { begin("heat-" + setting, new String[] {setting}, new Object[][] {{600, "STAY IN VIEW. Move or rest as you like", "sustained"}}); }

    private void begin(String name, String[] order, Object[][] script) {
        buttons.setVisibility(LinearLayout.GONE); runs = new JSONArray();
        cue.setText("Loading");
        worker.execute(() -> {
            try {
                if (pose != null) pose.close();
                pose = PoseLandmarker.createFromOptions(this, PoseLandmarker.PoseLandmarkerOptions.builder()
                    .setBaseOptions(BaseOptions.builder().setModelAssetPath("pose_landmarker_full.task").setDelegate(Delegate.GPU).build())
                    .setRunningMode(RunningMode.VIDEO).setNumPoses(1).setMinPoseDetectionConfidence(0.5f).setMinPosePresenceConfidence(0.5f).setMinTrackingConfidence(0.5f).build());
                ui.post(() -> block(name, order, 0, script));
            } catch (Exception e) { ui.post(() -> fail(e)); }
        });
    }

    private void block(String name, String[] order, int i, Object[][] script) {
        if (i == order.length) { provider.unbindAll(); run = null; save(name); cue.setText("DONE"); buttons.setVisibility(LinearLayout.VISIBLE); return; }
        Run r = new Run(); r.setting = order[i]; r.script = name;
        try { bind(r); } catch (Exception e) { fail(e); return; }
        cue.setText("Part " + (i + 1) + " of " + order.length + "\nStep back to your mark");
        ui.postDelayed(() -> { r.started = SystemClock.elapsedRealtime(); r.recording = true; sampleHeat(r); step(r, script, 0, () -> {
            r.recording = false; provider.unbindAll();
            // let the last picture finish before the block is stored
            worker.execute(() -> { try { runs.put(new JSONObject().put("setting", r.setting).put("script", r.script).put("frames", r.frames).put("sensor", r.sensor).put("heat", r.heat).put("cues", r.cues)); } catch (Exception e) { ui.post(() -> fail(e)); return; }
                ui.post(() -> block(name, order, i + 1, script)); });
        }); }, 8000);
    }

    private void step(Run r, Object[][] script, int k, Runnable done) {
        if (k == script.length) { done.run(); return; }
        cue.setText((String) script[k][1]); tone.startTone(ToneGenerator.TONE_PROP_BEEP2, 250);
        try { r.cues.put(new JSONArray().put(SystemClock.elapsedRealtime()).put(script[k][2])); } catch (Exception e) { fail(e); return; }
        ui.postDelayed(() -> step(r, script, k + 1, done), 1000L * (Integer) script[k][0]);
    }

    private void bind(Run r) {
        provider.unbindAll();
        ImageAnalysis.Builder b = new ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
            .setResolutionSelector(new ResolutionSelector.Builder().setResolutionStrategy(new ResolutionStrategy(new Size(W, H), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build());
        // Automatic exposure stays on. Only the range of picture rates it may choose from differs between the two settings.
        new Camera2Interop.Extender<>(b)
            .setCaptureRequestOption(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, r.setting.equals("fixed30") ? fixed : auto)
            .setSessionCaptureCallback(new CameraCaptureSession.CaptureCallback() {
                @Override public void onCaptureCompleted(CameraCaptureSession s, CaptureRequest q, TotalCaptureResult t) {
                    if (!r.recording) return;
                    Long ts = t.get(CaptureResult.SENSOR_TIMESTAMP), ex = t.get(CaptureResult.SENSOR_EXPOSURE_TIME); Integer iso = t.get(CaptureResult.SENSOR_SENSITIVITY);
                    synchronized (r.sensor) { try { r.sensor.put(new JSONArray().put(ts == null ? -1 : ts / 1e6).put(ex == null ? -1 : ex / 1e6).put(iso == null ? -1 : iso)); } catch (Exception ignored) { } }
                }
            });
        ImageAnalysis a = b.build();
        a.setAnalyzer(worker, p -> analyse(r, p));
        run = r;
        provider.bindToLifecycle(this, CameraSelector.DEFAULT_FRONT_CAMERA, a);
    }

    private void analyse(Run r, ImageProxy p) {
        try (p) {
            double got = SystemClock.elapsedRealtimeNanos() / 1e6, sensor = p.getImageInfo().getTimestamp() / 1e6;
            Bitmap raw = p.toBitmap(); Matrix m = new Matrix(); m.postRotate(p.getImageInfo().getRotationDegrees());
            Bitmap img = Bitmap.createBitmap(raw, 0, 0, raw.getWidth(), raw.getHeight(), m, true);
            double ready = SystemClock.elapsedRealtimeNanos() / 1e6;
            long ts = Math.max((long) got, lastTs + 1); lastTs = ts;
            PoseLandmarkerResult res = pose.detectForVideo(new BitmapImageBuilder(img).build(), ts);
            double end = SystemClock.elapsedRealtimeNanos() / 1e6;
            if (r.recording) {
                JSONObject f = new JSONObject().put("start", ts).put("sensor", sensor).put("prepMs", round(ready - got, 10)).put("modelMs", round(end - ready, 10)).put("lateMs", realtimeClock ? round(end - sensor, 10) : -1).put("light", brightness(img));
                f.put("pf", res.landmarks().isEmpty() ? JSONObject.NULL : pack(ts, img.getWidth() / (double) img.getHeight(), res.landmarks().get(0), res.worldLandmarks().get(0)));
                r.frames.put(f);
            }
            Bitmap small = Bitmap.createScaledBitmap(img, img.getWidth() / 3, img.getHeight() / 3, false);
            ui.post(() -> { view.setImageBitmap(small); if (run == r) info.setText(r.script + "  " + r.setting + "  results " + r.frames.length()); });
        } catch (Exception e) { ui.post(() -> fail(e)); }
    }

    private static double round(double v, int k) { return Math.round(v * k) / (double) k; }

    /** Same order as replay.ts unpackDiagFrame: t, aspect, 33 x (x y z visibility presence), 33 x (x y z visibility). */
    private static JSONArray pack(long t, double aspect, List<NormalizedLandmark> img, List<Landmark> world) throws Exception {
        JSONArray a = new JSONArray().put(t).put(aspect);
        for (NormalizedLandmark l : img) a.put(round(l.x(), 100000)).put(round(l.y(), 100000)).put(round(l.z(), 100000)).put(round(l.visibility().orElse(0f), 1000)).put(round(l.presence().orElse(-1f), 1000));
        for (Landmark l : world) a.put(round(l.x(), 100000)).put(round(l.y(), 100000)).put(round(l.z(), 100000)).put(round(l.visibility().orElse(0f), 1000));
        return a;
    }

    /** Mean green of a coarse grid, 0 to 255: how dark the picture is. */
    private static double brightness(Bitmap b) {
        long s = 0; int n = 0;
        for (int y = 20; y < b.getHeight(); y += 80) for (int x = 20; x < b.getWidth(); x += 80) { s += Color.green(b.getPixel(x, y)); n++; }
        return round(s / (double) n, 10);
    }

    private void sampleHeat(Run r) {
        if (!r.recording) return;
        try {
            Intent i = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            PowerManager pm = getSystemService(PowerManager.class);
            r.heat.put(new JSONArray().put(SystemClock.elapsedRealtime()).put(i == null ? -1 : i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -10) / 10.0)
                .put(Build.VERSION.SDK_INT >= 29 ? pm.getCurrentThermalStatus() : -1).put(i == null ? -1 : i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)).put(i == null ? -1 : i.getIntExtra(BatteryManager.EXTRA_PLUGGED, -1)));
        } catch (Exception e) { fail(e); return; }
        ui.postDelayed(() -> sampleHeat(r), 10000);
    }

    private void save(String name) {
        try {
            out.put("test", name).put("runs", runs);
            String file = String.format(Locale.US, "camera-rate-%s-%d.json.gz", name, System.currentTimeMillis());
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues v = new ContentValues(); v.put(MediaStore.Downloads.DISPLAY_NAME, file); v.put(MediaStore.Downloads.MIME_TYPE, "application/gzip"); v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                try (OutputStream o = new GZIPOutputStream(getContentResolver().openOutputStream(u))) { o.write(out.toString().getBytes(StandardCharsets.UTF_8)); }
            } else try (OutputStream o = new GZIPOutputStream(new java.io.FileOutputStream(new java.io.File(getExternalFilesDir(null), file)))) { o.write(out.toString().getBytes(StandardCharsets.UTF_8)); }
            info.append("\nSaved in Downloads: " + file);
        } catch (Exception e) { fail(e); }
    }

    private void fail(Exception e) { cue.setText("Stopped"); info.setText(String.valueOf(e)); Run r = run; if (r != null) r.recording = false; run = null; buttons.setVisibility(LinearLayout.VISIBLE); }
    @Override protected void onPause() { super.onPause(); if (run != null && run.recording) fail(new Exception("Interrupted: the app was left during a test. Start that test again.")); }
    @Override protected void onDestroy() { super.onDestroy(); tone.release(); worker.execute(() -> { if (pose != null) pose.close(); }); worker.shutdown(); }
}
