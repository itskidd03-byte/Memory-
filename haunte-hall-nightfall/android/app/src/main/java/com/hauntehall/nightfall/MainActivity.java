package com.hauntehall.nightfall;

import android.content.pm.ActivityInfo;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppOrientationPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        String saved = getSharedPreferences(AppOrientationPlugin.PREFS, MODE_PRIVATE)
            .getString(AppOrientationPlugin.KEY, "landscape");
        applyOrientation(saved);
        EdgeToEdge.enable(this);
    }

    private void applyOrientation(String value) {
        setRequestedOrientation(
            "portrait".equals(value)
                ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        );
    }
}
