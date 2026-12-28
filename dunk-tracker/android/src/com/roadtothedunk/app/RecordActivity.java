package com.roadtothedunk.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.SurfaceTexture;
import android.graphics.drawable.GradientDrawable;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.AudioManager;
import android.media.MediaRecorder;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Size;
import android.view.Gravity;
import android.view.OrientationEventListener;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/** The jump camera. Records straight into the vault; there is no way to watch the clip here. */
public class RecordActivity extends Activity implements TextureView.SurfaceTextureListener {
    private static final int MAX_SECONDS = 60;
    private static final long MIN_FREE = 300L << 20;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private TextureView view;
    private TextView info, record, timer, flip, close, action, discard;
    private OrientationEventListener tilt;
    private CameraDevice camera;
    private CameraCaptureSession session;
    private MediaRecorder recorder;
    private Surface preview;
    private Size size;
    private File temp;
    private String savedId;
    private boolean front, opening, recording, starting, resumed;
    private int wait = 0, degrees = 0, sensor = 90, countdown = 0;
    private long startedAt;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setDecorFitsSystemWindows(false);
        temp = new File(Vault.dir(this), "recording.tmp");
        temp.delete(); // left behind only if the app was killed while recording

        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF000000);
        view = new TextureView(this);
        view.setSurfaceTextureListener(this);
        root.addView(view, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        info = text("", 17);
        info.setGravity(Gravity.CENTER);
        info.setPadding(dp(18), dp(10), dp(18), dp(10));
        GradientDrawable plate = new GradientDrawable();
        plate.setColor(0x99142836);
        plate.setCornerRadius(dp(22));
        info.setBackground(plate);
        FrameLayout.LayoutParams top = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        top.setMargins(dp(24), dp(56), dp(24), 0);
        root.addView(info, top);

        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setGravity(Gravity.CENTER);
        LinearLayout after = new LinearLayout(this);
        after.setGravity(Gravity.CENTER);
        action = button("Record another", v -> tapAction());
        discard = button("Delete it", v -> discard());
        after.addView(action, gap());
        after.addView(discard, gap());
        record = new TextView(this);
        record.setContentDescription("Record");
        record.setOnClickListener(v -> tapRecord());
        LinearLayout tools = new LinearLayout(this);
        tools.setGravity(Gravity.CENTER);
        close = button("Close", v -> finish());
        timer = button("Timer off", v -> {
            wait = wait == 0 ? 5 : wait == 5 ? 10 : 0;
            draw();
        });
        flip = button("Flip", v -> {
            front = !front;
            closeCamera();
            openCamera();
        });
        tools.addView(close, gap());
        tools.addView(timer, gap());
        tools.addView(flip, gap());
        bottom.addView(after);
        LinearLayout.LayoutParams big = new LinearLayout.LayoutParams(dp(78), dp(78));
        big.setMargins(0, dp(14), 0, dp(18));
        bottom.addView(record, big);
        bottom.addView(tools);
        FrameLayout.LayoutParams low = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        low.bottomMargin = dp(32);
        root.addView(bottom, low);
        setContentView(root);

        tilt = new OrientationEventListener(this) {
            @Override
            public void onOrientationChanged(int d) {
                if (d != ORIENTATION_UNKNOWN) degrees = (d + 45) / 90 * 90 % 360;
            }
        };
        WindowInsetsController c = root.getWindowInsetsController();
        if (c != null) {
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        }
        draw();
        if (!allowed()) requestPermissions(new String[] {Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}, 1);
    }

    // ---- small view helpers

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }

    private TextView text(String s, int sp) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(0xFFFFFFFF);
        return t;
    }

    private TextView button(String s, View.OnClickListener tap) {
        TextView t = text(s, 16);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(46));
        t.setPadding(dp(18), 0, dp(18), 0);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[] {0xB36F8FA4, 0xB32F4A5C});
        g.setCornerRadius(dp(23));
        g.setStroke(dp(1), 0x99FFFFFF);
        t.setBackground(g);
        t.setOnClickListener(tap);
        return t;
    }

    private LinearLayout.LayoutParams gap() {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
        p.setMargins(dp(5), 0, dp(5), 0);
        return p;
    }

    private void draw() {
        boolean ask = !allowed(), busy = recording || starting || countdown > 0;
        GradientDrawable g = new GradientDrawable();
        g.setColor(recording || countdown > 0 ? 0xFFFFFFFF : 0xFFE5484D);
        g.setCornerRadius(dp(recording || countdown > 0 ? 20 : 39));
        g.setStroke(dp(5), recording || countdown > 0 ? 0xFFE5484D : 0xFFFFFFFF);
        record.setBackground(g);
        record.setContentDescription(busy ? "Stop" : "Record");
        record.setVisibility(ask ? View.INVISIBLE : View.VISIBLE);
        record.setEnabled(!starting && (camera != null || busy));
        record.setAlpha(record.isEnabled() ? 1 : .5f);
        int tools = busy ? View.INVISIBLE : View.VISIBLE;
        close.setVisibility(tools);
        timer.setVisibility(ask ? View.INVISIBLE : tools);
        flip.setVisibility(ask ? View.INVISIBLE : tools);
        timer.setText(wait == 0 ? "Timer off" : "Timer " + wait + " s");
        action.setText("Allow camera");
        action.setVisibility(ask ? View.VISIBLE : View.GONE);
        discard.setVisibility(savedId != null && !busy ? View.VISIBLE : View.GONE);
        if (ask) info.setText("Dunk needs your camera to record jumps. Clips stay inside this app.");
        else if (countdown > 0) info.setText(String.valueOf(countdown));
        else if (savedId != null && !busy) info.setText(Vault.unlocked(this) ? "Saved to your vault." : "Locked in the vault until you dunk.");
        else if (!busy) info.setText("Prop your phone up so the rim is in frame.");
        info.setTextSize(countdown > 0 ? 80 : 17);
    }

    private void fail(String s) {
        info.setTextSize(17);
        info.setText(s);
    }

    // ---- permission

    private boolean allowed() {
        return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        draw();
        if (allowed()) openCamera();
    }

    private void tapAction() {
        if (shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) {
            requestPermissions(new String[] {Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO}, 1);
        } else {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
        }
    }

    // ---- camera

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        tilt.enable();
        draw();
        openCamera();
    }

    @Override
    protected void onPause() {
        resumed = false;
        tilt.disable();
        ui.removeCallbacksAndMessages(null);
        countdown = 0;
        if (recording) stop();
        dropRecorder();
        closeCamera();
        super.onPause();
    }

    private void openCamera() {
        if (!resumed || !allowed() || camera != null || opening || !view.isAvailable()) return;
        CameraManager m = getSystemService(CameraManager.class);
        try {
            String id = null;
            for (String s : m.getCameraIdList()) {
                Integer f = m.getCameraCharacteristics(s).get(CameraCharacteristics.LENS_FACING);
                boolean isFront = f != null && f == CameraCharacteristics.LENS_FACING_FRONT;
                if (id == null || isFront == front) id = s;
                if (isFront == front) break;
            }
            if (id == null) {
                fail("No camera found.");
                return;
            }
            CameraCharacteristics c = m.getCameraCharacteristics(id);
            Integer o = c.get(CameraCharacteristics.SENSOR_ORIENTATION);
            sensor = o == null ? 90 : o;
            size = pick(c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP));
            opening = true;
            m.openCamera(id, new CameraDevice.StateCallback() {
                @Override
                public void onOpened(CameraDevice d) {
                    opening = false;
                    if (!resumed) {
                        d.close();
                        return;
                    }
                    camera = d;
                    showPreview();
                    draw();
                }

                @Override
                public void onDisconnected(CameraDevice d) {
                    lost(d, "Another app took the camera. Close it and try again.");
                }

                @Override
                public void onError(CameraDevice d, int code) {
                    lost(d, "The camera didn't start. Close this screen and try again.");
                }
            }, ui);
        } catch (CameraAccessException | SecurityException | IllegalArgumentException e) {
            opening = false;
            fail("The camera didn't start. Close this screen and try again.");
        }
    }

    private void lost(CameraDevice d, String why) {
        opening = false;
        if (recording) stop();
        dropRecorder();
        d.close();
        if (camera == d) camera = null;
        session = null;
        draw();
        fail(why);
    }

    /** 1080p when the camera has it, otherwise the largest size below that. */
    private static Size pick(StreamConfigurationMap map) {
        Size best = null;
        Size[] all = map == null ? null : map.getOutputSizes(MediaRecorder.class);
        if (all != null) for (Size s : all) {
            if (s.getWidth() == 1920 && s.getHeight() == 1080) return s;
            if (s.getWidth() > 1920 || s.getHeight() > 1080) continue;
            if (best == null || (long) s.getWidth() * s.getHeight() > (long) best.getWidth() * best.getHeight()) best = s;
        }
        return best == null ? new Size(1280, 720) : best;
    }

    private void showPreview() {
        SurfaceTexture t = view.getSurfaceTexture();
        if (camera == null || t == null) return;
        t.setDefaultBufferSize(size.getWidth(), size.getHeight());
        // the screen is upright, so the picture's long side runs top to bottom
        int w = Math.min(root.getWidth(), root.getHeight() * size.getHeight() / size.getWidth());
        view.setLayoutParams(new FrameLayout.LayoutParams(w, w * size.getWidth() / size.getHeight(), Gravity.CENTER));
        if (preview == null) preview = new Surface(t);
        start(CameraDevice.TEMPLATE_PREVIEW, List.of(preview), null);
    }

    private void start(int template, List<Surface> out, Runnable ready) {
        CameraDevice d = camera;
        try {
            CaptureRequest.Builder b = d.createCaptureRequest(template);
            for (Surface s : out) b.addTarget(s);
            b.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO);
            d.createCaptureSession(new ArrayList<>(out), new CameraCaptureSession.StateCallback() {
                @Override
                public void onConfigured(CameraCaptureSession s) {
                    if (camera != d) return;
                    session = s;
                    try {
                        s.setRepeatingRequest(b.build(), null, ui);
                        if (ready != null) ready.run();
                    } catch (CameraAccessException | IllegalStateException e) {
                        broken();
                    }
                }

                @Override
                public void onConfigureFailed(CameraCaptureSession s) {
                    broken();
                }
            }, ui);
        } catch (CameraAccessException | IllegalStateException | IllegalArgumentException e) {
            broken();
        }
    }

    private void broken() {
        dropRecorder();
        recording = starting = false;
        draw();
        fail("Recording didn't start. Close this screen and try again.");
    }

    private void closeCamera() {
        if (session != null) session.close();
        session = null;
        if (camera != null) camera.close();
        camera = null;
        draw();
    }

    // ---- recording

    private void tapRecord() {
        if (recording) {
            stop();
            showPreview();
        } else if (countdown > 0) {
            ui.removeCallbacksAndMessages(null);
            countdown = 0;
            draw();
        } else if (camera != null && !starting) {
            if (temp.getParentFile().getUsableSpace() < MIN_FREE) {
                fail("Your phone is almost full. Free up some space first.");
                return;
            }
            savedId = null;
            if (wait == 0) begin();
            else {
                countdown = wait + 1;
                tick();
            }
        }
    }

    private void tick() {
        countdown--;
        if (countdown <= 3) beep(countdown == 0 ? 400 : 120);
        draw();
        if (countdown > 0) ui.postDelayed(this::tick, 1000);
        else ui.postDelayed(this::begin, 450); // let the last beep finish
    }

    private void beep(int ms) {
        try {
            ToneGenerator t = new ToneGenerator(AudioManager.STREAM_MUSIC, 90);
            t.startTone(ToneGenerator.TONE_PROP_BEEP, ms);
            ui.postDelayed(t::release, ms + 100);
        } catch (RuntimeException e) {
            // no free audio track; the number on screen still counts down
        }
    }

    private void begin() {
        if (camera == null || preview == null) return;
        starting = true;
        draw();
        boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
        MediaRecorder r = mic ? prepare(true) : null;
        if (r == null) r = prepare(false); // a silent clip beats losing the jump
        if (r == null) {
            broken();
            return;
        }
        recorder = r;
        MediaRecorder ready = r;
        start(CameraDevice.TEMPLATE_RECORD, List.of(preview, r.getSurface()), () -> {
            if (recorder != ready) return;
            ready.start();
            starting = false;
            recording = true;
            startedAt = SystemClock.elapsedRealtime();
            draw();
            clock();
        });
    }

    /** A recorder ready to start, or null if this phone refused the setup. */
    private MediaRecorder prepare(boolean mic) {
        MediaRecorder r = new MediaRecorder();
        try {
            if (mic) r.setAudioSource(MediaRecorder.AudioSource.CAMCORDER);
            r.setVideoSource(MediaRecorder.VideoSource.SURFACE);
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            r.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
            r.setVideoSize(size.getWidth(), size.getHeight());
            r.setVideoFrameRate(30);
            r.setVideoEncodingBitRate(size.getHeight() >= 1080 ? 12_000_000 : 6_000_000);
            if (mic) {
                r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
                r.setAudioSamplingRate(44100);
                r.setAudioEncodingBitRate(128_000);
            }
            r.setOrientationHint(front ? (sensor - degrees + 360) % 360 : (sensor + degrees) % 360);
            r.setMaxDuration(MAX_SECONDS * 1000);
            r.setOnInfoListener((x, what, extra) -> {
                if (what == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED && recording) tapRecord();
            });
            r.setOutputFile(temp);
            r.prepare();
            return r;
        } catch (IOException | RuntimeException e) {
            r.release();
            return null;
        }
    }

    private void clock() {
        if (!recording) return;
        long s = (SystemClock.elapsedRealtime() - startedAt) / 1000;
        if (s >= MAX_SECONDS) {
            tapRecord();
            return;
        }
        info.setText(String.format(java.util.Locale.US, "%d:%02d", s / 60, s % 60));
        ui.postDelayed(this::clock, 250);
    }

    /** Ends the clip and puts it in the vault right away, so leaving the screen never loses it. */
    private void stop() {
        recording = false;
        int secs = Math.round((SystemClock.elapsedRealtime() - startedAt) / 1000f);
        boolean ok;
        try {
            recorder.stop();
            ok = true;
        } catch (RuntimeException e) {
            ok = false; // stopped before the first frame arrived
        }
        dropRecorder();
        String id = String.valueOf(System.currentTimeMillis());
        if (ok && temp.length() > 0 && temp.renameTo(new File(Vault.dir(this), id + ".mp4"))) {
            savedId = id;
            try {
                String goal = getIntent().getStringExtra("goal");
                Store.save(this, "v-" + id, new JSONObject().put("secs", secs).put("goal", goal == null ? "" : goal).toString());
            } catch (JSONException e) {
                // the clip is safe; only its label is missing
            }
            draw();
        } else {
            temp.delete();
            draw();
            fail("That was too short to save. Try again.");
        }
    }

    private void dropRecorder() {
        if (recorder != null) recorder.release();
        recorder = null;
        starting = false;
    }

    private void discard() {
        Vault.delete(this, savedId);
        savedId = null;
        draw();
    }

    // ---- preview surface

    @Override
    public void onSurfaceTextureAvailable(SurfaceTexture t, int w, int h) {
        openCamera();
    }

    @Override
    public void onSurfaceTextureSizeChanged(SurfaceTexture t, int w, int h) {}

    @Override
    public boolean onSurfaceTextureDestroyed(SurfaceTexture t) {
        if (preview != null) preview.release();
        preview = null;
        return true;
    }

    @Override
    public void onSurfaceTextureUpdated(SurfaceTexture t) {}
}
