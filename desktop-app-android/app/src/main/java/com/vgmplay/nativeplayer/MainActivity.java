package com.vgmplay.nativeplayer;

import android.Manifest;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.provider.DocumentsContract;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.Nullable;
import androidx.documentfile.provider.DocumentFile;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.Map;

/** Displays the service-owned player; never creates an engine or MediaSession. */
public class MainActivity extends Activity {
    private static final String TAG = "VGMPlayAndroid";
    private static final int REQUEST_OPEN_TREE = 10;
    private static final int REQUEST_POST_NOTIFICATIONS = 20;
    private static final String PREF_LIBRARY_TREE_URI = "libraryTreeUri";
    private static final String PREF_LIBRARY_DIRS = "libraryDirs";
    private static final String FOLDER_PICKER_HELP = "Choose a music subfolder; Android cannot grant access to storage root or Android/data.";
    private SharedPreferences prefs;
    private VGMPlayMediaBrowserService service;
    private boolean bound;
    private Intent pendingIntent;
    private static final String PREF_DEFAULT_DOWNLOAD_OFFERED = "defaultDownloadOffered";

    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder binder) {
            service = ((VGMPlayMediaBrowserService.LocalBinder) binder).getService();
            WebView playerView = service.attachPlayer(MainActivity.this, () -> openMusicFolder());
            setContentView(playerView);
            applySystemBarInsets(playerView);
            if (pendingIntent != null) { service.handlePlayerIntent(pendingIntent); pendingIntent = null; }
            if (hasWindowFocus()) offerDefaultDownloadFolder();
        }
        @Override public void onServiceDisconnected(ComponentName name) { service = null; }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        configureFullscreenWindow();
        prefs = getSharedPreferences(AndroidLibraryCatalog.PREFS_NAME, MODE_PRIVATE);
        migrateLegacyLibraryFolder();
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_POST_NOTIFICATIONS);
        }
        TextView loading = new TextView(this);
        loading.setText("Loading VGMPlay…");
        loading.setTextColor(Color.WHITE);
        loading.setBackgroundColor(Color.rgb(26, 27, 38));
        setContentView(loading);
        pendingIntent = getIntent();
        Intent player = new Intent(this, VGMPlayMediaBrowserService.class);
        startService(player);
        player.setAction(AndroidMediaContract.ACTION_LOCAL_BIND);
        bound = bindService(player, connection, BIND_AUTO_CREATE);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (service != null) service.handlePlayerIntent(intent); else pendingIntent = intent;
    }

    @Override protected void onResume() { super.onResume(); hideSystemBars(); }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            hideSystemBars();
            offerDefaultDownloadFolder();
        }
    }
    @Override protected void onDestroy() {
        if (service != null) service.detachPlayer(this);
        if (bound) unbindService(connection);
        service = null;
        super.onDestroy();
    }

    private void configureFullscreenWindow() {
        Window window = getWindow();
        window.setStatusBarColor(Color.rgb(26, 27, 38));
        window.setNavigationBarColor(Color.rgb(26, 27, 38));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
        }
    }

    private void hideSystemBars() {
        Window window = getWindow();
        View decor = window.getDecorView();
        decor.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = decor.getWindowInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        }
    }

    private void applySystemBarInsets(View root) {
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int top = 0;
            int bottom = 0;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = insets.getInsets(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                boolean barsVisible = insets.isVisible(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                if (barsVisible) {
                    top = bars.top;
                    bottom = bars.bottom;
                }
            } else {
                int visibility = getWindow().getDecorView().getSystemUiVisibility();
                boolean statusVisible = (visibility & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0;
                boolean navVisible = (visibility & View.SYSTEM_UI_FLAG_HIDE_NAVIGATION) == 0;
                if (statusVisible) top = insets.getSystemWindowInsetTop();
                if (navVisible) bottom = insets.getSystemWindowInsetBottom();
            }
            view.setPadding(0, top, 0, bottom);
            return insets;
        });
        root.requestApplyInsets();
    }

    private void offerDefaultDownloadFolder() {
        if (service == null || prefs.getBoolean(AndroidLibraryCatalog.PREF_DEFAULT_DOWNLOAD_HANDLED, false)
            || prefs.getBoolean(PREF_DEFAULT_DOWNLOAD_OFFERED, false)) return;

        prefs.edit().putBoolean(PREF_DEFAULT_DOWNLOAD_OFFERED, true).apply();
        openMusicFolder();
    }

    private void openMusicFolder() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        if (!prefs.getBoolean(AndroidLibraryCatalog.PREF_DEFAULT_DOWNLOAD_HANDLED, false)) {
            intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, AndroidLibraryCatalog.defaultDownloadPickerLocation());
        }
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
            | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
            | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(intent, REQUEST_OPEN_TREE);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, @Nullable Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_OPEN_TREE || resultCode != RESULT_OK || data == null || data.getData() == null) {
            if (requestCode == REQUEST_OPEN_TREE) {
                Toast.makeText(this, FOLDER_PICKER_HELP, Toast.LENGTH_LONG).show();
            }
            return;
        }

        Uri treeUri = data.getData();
        int flags = data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        try {
            getContentResolver().takePersistableUriPermission(treeUri, flags & Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException err) {
            Log.w(TAG, "Could not persist folder permission", err);
            Toast.makeText(this, "Could not retain access. Choose a music subfolder.", Toast.LENGTH_LONG).show();
            return;
        }
        addLibraryFolder(treeUri);
        if (service != null) service.refreshLibrary();
    }

    private void migrateLegacyLibraryFolder() {
        String savedTree = prefs.getString(PREF_LIBRARY_TREE_URI, "");
        if (savedTree != null && !savedTree.isEmpty()) {
            JSONArray dirs = loadLibraryDirs();
            if (findLibraryDir(dirs, savedTree) < 0) {
                Uri treeUri = Uri.parse(savedTree);
                DocumentFile root = DocumentFile.fromTreeUri(this, treeUri);
                if (root != null && root.isDirectory()) {
                    JSONObject dir = new JSONObject();
                    try {
                        dir.put("uri", savedTree);
                        dir.put("name", safeLibraryName(root.getName(), "Android Music"));
                        dir.put("enabled", true);
                        dirs.put(dir);
                        saveLibraryDirs(dirs);
                    } catch (JSONException err) {
                        Log.w(TAG, "Could not migrate saved music folder", err);
                    }
                }
            }
            prefs.edit().remove(PREF_LIBRARY_TREE_URI).apply();
        }
    }

    private void addLibraryFolder(Uri treeUri) {
        String uriText = treeUri.toString();
        JSONArray dirs = loadLibraryDirs();
        int existing = findLibraryDir(dirs, uriText);
        DocumentFile root = DocumentFile.fromTreeUri(this, treeUri);
        String name = safeLibraryName(root == null ? "" : root.getName(), "Android Music");
        try {
            if (existing >= 0) {
                JSONObject dir = dirs.getJSONObject(existing);
                dir.put("name", name);
                dir.put("enabled", true);
            } else {
                JSONObject dir = new JSONObject();
                dir.put("uri", uriText);
                dir.put("name", name);
                dir.put("enabled", true);
                dirs.put(dir);
            }
            saveLibraryDirs(dirs);
            if (AndroidLibraryCatalog.isDefaultDownloadTree(treeUri)) {
                prefs.edit().putBoolean(AndroidLibraryCatalog.PREF_DEFAULT_DOWNLOAD_HANDLED, true).apply();
            }
        } catch (JSONException err) {
            Log.w(TAG, "Could not save selected music folder", err);
        }
    }

    private JSONArray loadLibraryDirs() {
        String raw = prefs.getString(PREF_LIBRARY_DIRS, "[]");
        try {
            return new JSONArray(raw == null || raw.isEmpty() ? "[]" : raw);
        } catch (JSONException err) {
            Log.w(TAG, "Ignoring invalid library folder list", err);
            return new JSONArray();
        }
    }

    private void saveLibraryDirs(JSONArray dirs) {
        prefs.edit().putString(PREF_LIBRARY_DIRS, dirs == null ? "[]" : dirs.toString()).apply();
    }

    private int findLibraryDir(JSONArray dirs, String uriText) {
        if (dirs == null || uriText == null) return -1;
        for (int i = 0; i < dirs.length(); i++) {
            JSONObject dir = dirs.optJSONObject(i);
            if (dir != null && uriText.equals(dir.optString("uri", ""))) return i;
        }
        return -1;
    }

    private String safeLibraryName(String value, String fallback) {
        String name = value == null ? "" : value.trim();
        return name.isEmpty() ? fallback : name;
    }

    private String uniqueLibraryLabel(String baseName, Map<String, Integer> counts) {
        String base = safeLibraryName(baseName, "Android Music");
        int count = counts.containsKey(base) ? counts.get(base) + 1 : 1;
        counts.put(base, count);
        return count <= 1 ? base : base + " (" + count + ")";
    }

}
