package com.devdeybos.cozyroom;

import static org.junit.Assert.assertEquals;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.ActivityInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class RoomShellTest {
    @Test
    public void debugShellUsesSeparateIdAndLandscape() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        ComponentName room = new ComponentName(app, MainActivity.class);
        ActivityInfo activity = app.getPackageManager().getActivityInfo(room, 0);

        assertEquals("com.devdeybos.cozyroom.debug", app.getPackageName());
        assertEquals(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE, activity.screenOrientation);
    }
}
