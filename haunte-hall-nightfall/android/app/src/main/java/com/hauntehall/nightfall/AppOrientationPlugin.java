package com.hauntehall.nightfall;

import android.content.Context;
import android.content.pm.ActivityInfo;
import androidx.appcompat.app.AppCompatActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Native bridge for the portrait / landscape setting. */
@CapacitorPlugin(name = "AppOrientation")
public class AppOrientationPlugin extends Plugin {
    public static final String PREFS = "haunte_settings";
    public static final String KEY = "orientation";

    @PluginMethod
    public void setOrientation(PluginCall call) {
        String requested = call.getString("value", "landscape");
        final String value = "portrait".equals(requested) ? "portrait" : "landscape";
        getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY, value)
            .apply();
        AppCompatActivity activity = getActivity();
        if (activity == null) {
            call.reject("No activity");
            return;
        }
        activity.runOnUiThread(() -> activity.setRequestedOrientation(
            "portrait".equals(value)
                ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        ));
        call.resolve();
    }
}
