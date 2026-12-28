package com.roadtothedunk.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.MediaController;
import android.widget.Toast;
import android.widget.VideoView;
import java.io.File;

/** Plays one clip. Refuses while the vault is locked, whatever asked for it. */
public class PlayActivity extends Activity {
    private VideoView video;
    private int at;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        File f = Vault.file(this, getIntent().getStringExtra("id"));
        if (f == null || !Vault.unlocked(this)) {
            finish();
            return;
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setDecorFitsSystemWindows(false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF000000);
        video = new VideoView(this);
        root.addView(video, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        setContentView(root);
        MediaController bar = new MediaController(this);
        video.setMediaController(bar);
        video.setOnPreparedListener(p -> {
            p.setLooping(true);
            video.start();
        });
        video.setOnErrorListener((p, what, extra) -> {
            Toast.makeText(this, "This clip can't be played.", Toast.LENGTH_LONG).show();
            finish();
            return true;
        });
        video.setVideoPath(f.getPath());
        WindowInsetsController c = root.getWindowInsetsController();
        if (c != null) c.hide(WindowInsets.Type.systemBars());
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (video != null) at = video.getCurrentPosition();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (video != null && at > 0) video.seekTo(at);
    }
}
