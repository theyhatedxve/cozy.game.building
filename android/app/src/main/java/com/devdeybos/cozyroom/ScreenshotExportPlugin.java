package com.devdeybos.cozyroom;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;

@CapacitorPlugin(name = "ScreenshotExport")
public class ScreenshotExportPlugin extends Plugin {
    @PluginMethod
    public void savePng(PluginCall call) {
        String png = call.getString("base64");
        String filename = call.getString("filename", "cozy-room.png");
        if (png == null || !png.startsWith("iVBORw0KGgo") || !filename.matches("[a-z0-9-]+\\.png")) {
            call.reject("Could not read the screenshot.");
            return;
        }

        File staged = null;
        try {
            staged = File.createTempFile("cozy-shot-", ".png", getContext().getCacheDir());
            Files.write(staged.toPath(), Base64.decode(png, Base64.DEFAULT));
        } catch (IOException | IllegalArgumentException exception) {
            if (staged != null) staged.delete();
            call.reject("Could not prepare the screenshot for saving.");
            return;
        }

        // Capacitor saves the call arguments in Android's activity state.
        // Keep the image on disk so large captures do not exceed the state limit.
        call.getData().remove("base64");
        call.getData().put("stagedFile", staged.getName());

        Intent saveDocument = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/png")
            .putExtra(Intent.EXTRA_TITLE, filename);
        try {
            startActivityForResult(call, saveDocument, "finishSave");
        } catch (ActivityNotFoundException exception) {
            staged.delete();
            call.reject("Android could not open the file picker.");
        }
    }

    @ActivityCallback
    private void finishSave(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String stagedName = call.getString("stagedFile", "");
        if (!stagedName.matches("cozy-shot-[0-9]+\\.png")) {
            call.reject("Could not find the screenshot to save.");
            return;
        }
        File staged = new File(getContext().getCacheDir(), stagedName);
        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            staged.delete();
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        Intent data = result.getData();
        Uri destination = data == null ? null : data.getData();
        if (result.getResultCode() != Activity.RESULT_OK || destination == null) {
            staged.delete();
            call.reject("Android did not return a save location.");
            return;
        }

        bridge.execute(() -> writePng(call, staged, destination));
    }

    private void writePng(PluginCall call, File staged, Uri destination) {
        try {
            if (!staged.isFile() || staged.length() == 0) throw new IOException("Missing staged image.");
            try (OutputStream stream = getContext().getContentResolver().openOutputStream(destination, "wt")) {
                if (stream == null) throw new IOException("Destination could not be opened.");
                Files.copy(staged.toPath(), stream);
            }
            call.resolve(new JSObject().put("saved", true));
        } catch (IOException | IllegalArgumentException | SecurityException exception) {
            call.reject("Could not write the screenshot. Choose another save location and try again.");
        } finally {
            staged.delete();
        }
    }
}
