package com.vgmplay.nativeplayer;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.content.Intent;
import android.media.browse.MediaBrowser;
import android.media.session.MediaController;
import android.media.MediaMetadata;
import android.graphics.Bitmap;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Bundle;
import android.net.Uri;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.webkit.WebView;
import org.json.JSONTokener;
import org.junit.Test;
import org.junit.Rule;
import org.junit.runner.RunWith;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.rule.GrantPermissionRule;
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry;
import androidx.test.runner.lifecycle.Stage;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Exercises the same MediaController commands used by Bluetooth AVRCP. */
@RunWith(AndroidJUnit4.class)
public class PlaybackServiceSmokeTest {
    // Without this the system notification prompt can obscure the restarted
    // Activity and make lifecycle assertions fail while audio is still playing.
    @Rule public GrantPermissionRule notifications =
        GrantPermissionRule.grant(android.Manifest.permission.POST_NOTIFICATIONS);
    private final Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
    private Activity activity;
    private WebView webView;
    private MediaBrowser browser;
    private MediaController controller;
    private interface Check { boolean ok() throws Exception; }

    @Test public void mediaControllerAndServiceLifecycle() throws Exception {
        try {
            openActivity();
            await("native library ready", () -> "true".equals(js("!!(window.__vgmNativeLibraryApp && window.__vgmNativeLibraryApp.entries.length)")));
            // Start on the phone before any remote browser or controller joins.
            js("(()=>{const a=window.__vgmNativeLibraryApp; a.playEntry(a.playableEntries().find(e=>/2nd_pm\\.s3m$/i.test(e.name)));})()");
            await("phone audio advancing", () -> playbackSeconds() >= 1);
            int sequence = playbackSequence();
            double positionBeforeConnect = playbackSeconds();
            connectBrowser(null);
            require(AndroidLibraryCatalog.ROOT_ID.equals(browser.getRoot()),
                "ordinary media browser keeps the original library root");
            runOnMainSync(() -> browser.disconnect());
            connectBrowser();
            await("queue published", () -> controller.getQueue() != null && controller.getQueue().size() >= 2);
            require((controller.getPlaybackState().getActions() & PlaybackState.ACTION_SKIP_TO_QUEUE_ITEM) != 0, "queue selection advertised");
            List<MediaSession.QueueItem> queue = controller.getQueue();
            long selectedId = controller.getPlaybackState().getActiveQueueItemId();
            int index = 0;
            while (index < queue.size() && queue.get(index).getQueueId() != selectedId) index++;
            require(selectedId >= 0 && index < queue.size(), "playing S3M is in its folder queue");
            awaitPlaying(selectedId);
            List<MediaBrowser.MediaItem> tabs = browse(browser.getRoot());
            require(tabs.size() == 1 && tabs.get(0).isBrowsable() && !tabs.get(0).isPlayable(),
                "car receives one browsable Library tab");
            require(tabs.get(0).getDescription().getIconUri() != null, "Library tab has an icon");
            String includedId = browse(tabs.get(0).getMediaId()).stream().filter(MediaBrowser.MediaItem::isBrowsable)
                .filter(item -> item.getDescription().getTitle().toString().equals("Included Music"))
                .findFirst().orElseThrow(AssertionError::new).getMediaId();
            MediaBrowser.MediaItem direct = bundledFile(includedId, "2nd_pm.s3m");
            MediaBrowser.MediaItem reality = bundledFile(includedId, "2nd_reality.s3m");
            verifyGameQueueSwitch(selectedId);
            MediaBrowser.MediaItem archive = bundledFile(includedId, "nolimit.zip");
            require(direct.isPlayable() && reality.isPlayable() && archive.isBrowsable() && !archive.isPlayable(),
                "Included Music has direct tracks and a separate browsable archive");
            Bitmap artwork = controller.getMetadata().getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
            require(artwork != null && artwork.getWidth() <= 256 && artwork.getHeight() <= 256,
                "MediaSession publishes sized fallback artwork");
            controller.getTransportControls().play();
            controller.getTransportControls().playFromMediaId(queue.get(index).getDescription().getMediaId(), null);
            // Exercise the playback-side reaction used when Android reports an added output.
            getTargetContext().startService(new Intent(getTargetContext(), VGMPlayMediaBrowserService.class)
                .setAction(AndroidMediaContract.ACTION_REFRESH_AUDIO_ROUTE));
            await("position advances across controller connection and route refresh", () -> playbackSeconds() >= positionBeforeConnect + 1);
            require(playbackSequence() == sequence, "connecting and playing the same track never reopens it");
            require(publishedPositionMs() >= 1000, "remote session publishes advancing position");
            verifyProgressDoesNotRepublishState();
            exerciseTransientFocus(selectedId, sequence);
            controller.getTransportControls().pause();
            await("pause", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_PAUSED);
            controller.getTransportControls().play();
            awaitPlaying(selectedId);
            controller.getTransportControls().skipToNext();
            long nextId = queue.get((index + 1) % queue.size()).getQueueId();
            awaitPlaying(nextId);
            controller.getTransportControls().skipToPrevious();
            awaitPlaying(selectedId);

            // A car selection may target an archive member, not just a direct file.
            js("(async()=>{const a=window.__vgmNativeLibraryApp; const e=a.entries.find(e=>e.name==='nolimit.zip'); await a.inspectArchive(e,{expand:true,keepArchiveFiles:true}); window.__smokeArchiveReady=true;})()");
            await("archive expanded", () -> "true".equals(js("!!window.__smokeArchiveReady")));
            require(controller.getQueue().size() == queue.size(), "indexing an archive leaves the current folder queue unchanged");
            js("window.__vgmNativeLibraryApp.setSearch('no test track can match this')");
            require(controller.getQueue().size() == queue.size(), "phone search leaves the car queue unchanged");
            js("window.__vgmNativeLibraryApp.setSearch('')");
            MediaBrowser.MediaItem mbm = firstBrowsableTrack(archive.getMediaId(), "");
            require(mbm != null, "archive opens into selectable tracks");
            gateArchivePreparation();
            controller.getTransportControls().playFromMediaId(mbm.getMediaId(), null);
            await("archive preparation begins", () -> "1".equals(js("window.__archivePrepareCalls")));
            controller.getTransportControls().play();
            controller.getTransportControls().playFromMediaId(mbm.getMediaId(), null);
            await("silent archive playback is reported", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_PLAYING);
            long mbmId = controller.getPlaybackState().getActiveQueueItemId();
            require(mbmId >= 0 && mbmId != selectedId, "the archive has its own queue");
            long silentPosition = publishedPositionMs();
            await("silent preparation clock advances", () -> publishedPositionMs() >= silentPosition + 750);
            require("1".equals(js("window.__archivePrepareCalls")), "duplicate Play joins current archive request");
            require("false".equals(js("window.__vgmNativeLibraryApp.player.isVGMPlaying")), "compatibility clock advances before the music engine starts");
            controller.getTransportControls().stop();
            await("stop silences pending archive", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_STOPPED);
            // Changing the index's signature evicts cached browser entries. IDs already
            // shown in the car must remain selectable after that eviction.
            android.content.SharedPreferences prefs = getTargetContext().getSharedPreferences(AndroidLibraryCatalog.PREFS_NAME, 0);
            org.json.JSONObject archived = new org.json.JSONObject(prefs.getString("archiveMeta", "{}"));
            archived.put("testCatalogGeneration", SystemClock.elapsedRealtime());
            prefs.edit().putString("archiveMeta", archived.toString()).commit();
            controller.getTransportControls().playFromMediaId(direct.getMediaId(), null);
            awaitPlaying(selectedId);
            js("window.__releaseArchivePreparation()");
            SystemClock.sleep(1000);
            require(controller.getPlaybackState().getActiveQueueItemId() == selectedId, "released obsolete extraction cannot replace the new track");

            gateArchivePreparation();
            controller.getTransportControls().playFromMediaId(mbm.getMediaId(), null);
            await("second archive prepare begins", () -> "1".equals(js("window.__archivePrepareCalls")));
            awaitPlaying(mbmId);
            js("window.__releaseArchivePreparation()");
            await("silence hands off to the real archive track", () -> "true".equals(js("window.__vgmNativeLibraryApp.player.isVGMPlaying && /\\.mbm$/i.test(window.__vgmNativeLibraryApp.playingEntry.archivePath)")));
            awaitPlaying(mbmId);
            require("true".equals(js("/\\.mbm$/i.test(window.__vgmNativeLibraryApp.playingEntry.archivePath)")), "queue selects actual MBM member");
            WebView original = webView;
            runOnMainSync(() -> activity.finish());
            SystemClock.sleep(1000);
            require(controller.getPlaybackState().getState() == PlaybackState.STATE_PLAYING, "service plays after Activity closes");
            openActivity();
            require(webView == original, "reopening reuses same WebView/engine");
            awaitPlaying(mbmId);
            controller.getTransportControls().skipToQueueItem(Long.MAX_VALUE);
            SystemClock.sleep(500);
            require(controller.getPlaybackState().getActiveQueueItemId() == mbmId, "unknown queue ID ignored");
            verifyColdArchiveResume(includedId);
            controller.getTransportControls().stop();
            await("stop", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_STOPPED);
            verifyMissingRomRecovery();
        } finally {
            if (browser != null) runOnMainSync(() -> browser.disconnect());
            if (activity != null) runOnMainSync(() -> activity.finish());
        }
    }
    @Test public void nextGameStartsFirstTrackOfUnopenedArchiveAndWraps() throws Exception {
        try {
            openActivity();
            await("native library ready", () -> "true".equals(js("!!(window.__vgmNativeLibraryApp && window.__vgmNativeLibraryApp.entries.length)")));
            js("(()=>{const a=window.__vgmNativeLibraryApp; a.playEntry(a.playableEntries().find(e=>/2nd_pm\\.s3m$/i.test(e.name)));})()");
            await("phone audio advancing", () -> playbackSeconds() >= 1);
            connectBrowser();
            // Isolate two known groups so the test is independent of the bundled library.
            js("(()=>{const a=window.__vgmNativeLibraryApp; const original=a.androidPlaybackQueueItems;"
                + "const group=original.call(a).find(row=>/2nd_pm\\.s3m$/i.test(row.nativePath)).group;"
                + "a.androidPlaybackQueueItems=()=>original.call(a).filter(row=>row.group===group||/nolimit\\.zip$/i.test(row.nativePath));"
                + "a.sendAndroidPlaybackQueue();})()");
            String nextGame = AndroidMediaContract.ACTION_MEDIA_NEXT_GAME;
            await("next game action published", () -> controller.getPlaybackState().getCustomActions().stream()
                .anyMatch(action -> nextGame.equals(action.getAction())));
            controller.getTransportControls().sendCustomAction(nextGame, null);
            await("next game plays its first track", () -> "true".equals(js(
                "(()=>{const a=window.__vgmNativeLibraryApp; const first=a.playableEntries({includeSearch:false})"
                + ".find(e=>e.item&&e.item.nativePath&&/nolimit\\.zip$/i.test(e.item.nativePath));"
                + "return !!first&&a.playingEntry?.id===first.id&&a.player.isVGMPlaying&&!a.player.isPlaybackPaused;})()")));
            await("archive is active in the media session", () ->
                controller.getPlaybackState().getActiveQueueItemId() >= 0
                    && controller.getPlaybackState().getState() == PlaybackState.STATE_PLAYING);
            controller.getTransportControls().sendCustomAction(nextGame, null);
            await("next game wraps to included folder", () -> "true".equals(js(
                "(()=>{const a=window.__vgmNativeLibraryApp; const first=a.playableEntries({includeSearch:false})"
                + ".find(e=>e.item&&e.item.nativePath&&!e.archivePath);"
                + "return !!first&&a.playingEntry?.id===first.id&&a.player.isVGMPlaying&&!a.player.isPlaybackPaused;})()")));
        } finally {
            if (controller != null) controller.getTransportControls().stop();
            if (browser != null) runOnMainSync(() -> browser.disconnect());
            if (activity != null) runOnMainSync(() -> activity.finish());
        }
    }

    private void verifyGameQueueSwitch(long playingId) throws Exception {
        MediaSession.QueueItem toggle = controller.getQueue().get(0);
        require(toggle.getQueueId() != playingId, "game browser is a distinct queue entry");
        controller.getTransportControls().skipToQueueItem(toggle.getQueueId());
        await("game list published", () -> controller.getQueue().stream().anyMatch(item ->
            item.getDescription().getTitle().toString().toLowerCase(java.util.Locale.ROOT).contains("nolimit")));
        require(controller.getPlaybackState().getState() == PlaybackState.STATE_PLAYING,
            "opening games keeps the current track playing");
        controller.getTransportControls().skipToQueueItem(toggle.getQueueId());
        await("track queue restored", () -> controller.getPlaybackState().getActiveQueueItemId() == playingId
            && controller.getQueue().stream().noneMatch(item ->
                item.getDescription().getTitle().toString().toLowerCase(java.util.Locale.ROOT).contains("nolimit")));
    }

    private void verifyProgressDoesNotRepublishState() throws Exception {
        // The system can extrapolate position on reads, so count publication callbacks.
        AtomicInteger updates = new AtomicInteger();
        MediaController.Callback listener = new MediaController.Callback() {
            @Override public void onPlaybackStateChanged(PlaybackState state) { updates.incrementAndGet(); }
        };
        runOnMainSync(() -> controller.registerCallback(listener));
        try {
            SystemClock.sleep(200);
            int before = updates.get();
            js("window.__vgmNativeLibraryApp.sendNativeMediaState({force:true})");
            SystemClock.sleep(400);
            require(updates.get() == before, "routine progress does not republish the playback state");
        } finally {
            runOnMainSync(() -> controller.unregisterCallback(listener));
        }
    }

    private void verifyMissingRomRecovery() throws Exception {
        // Exercise the same bridge event used when the decoder refuses an OPL4 track.
        js("window.webkit.messageHandlers.nativeMediaState.postMessage({title:'OPL4 test',stopped:true,"
            + "errorMessage:'Playback requires yrw801.rom',requestToken:0})");
        await("short ROM warning reaches controller", () -> {
            CharSequence message = controller.getPlaybackState().getErrorMessage();
            return message != null && message.toString().contains("yrw801.rom");
        });
        PlaybackState warning = controller.getPlaybackState();
        require(warning.getState() == PlaybackState.STATE_STOPPED, "missing ROM does not put the session in an error screen");
        require((warning.getActions() & PlaybackState.ACTION_PLAY_FROM_MEDIA_ID) != 0, "selection remains available");
        await("ROM warning dismisses without phone input", () -> controller.getPlaybackState().getErrorMessage() == null);
    }

    private void exerciseTransientFocus(long selectedId, int sequence) throws Exception {
        AudioManager audio = getTargetContext().getSystemService(AudioManager.class);
        AudioFocusRequest interruption = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build())
            .setOnAudioFocusChangeListener(change -> {})
            .build();
        require(audio.requestAudioFocus(interruption) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED, "test acquires transient focus");
        double pausedAt;
        try {
            await("transient focus loss pauses VGMPlay", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_PAUSED);
            pausedAt = playbackSeconds();
            long sessionPausedAt = publishedPositionMs();
            SystemClock.sleep(400);
            require(Math.abs(playbackSeconds() - pausedAt) < 0.05, "engine position stays paused");
            require(publishedPositionMs() == sessionPausedAt, "session position stays paused");
        } finally {
            audio.abandonAudioFocusRequest(interruption);
        }
        awaitPlaying(selectedId);
        await("position advances after focus returns", () -> playbackSeconds() >= pausedAt + 0.5);
        require(playbackSequence() == sequence, "regaining focus resumes without loading the track");
    }

    private void verifyColdArchiveResume(String includedId) throws Exception {
        js("(async()=>{const a=window.__vgmNativeLibraryApp; const e=a.entries.find(e=>e.name==='ff7.7z');"
            + "await a.inspectArchive(e,{expand:true,keepArchiveFiles:true}); window.__psfIndexed=true;})()");
        await("miniPSF archive indexed", () -> "true".equals(js("!!window.__psfIndexed")));
        MediaBrowser.MediaItem archive = bundledFile(includedId, "ff7.7z");
        MediaBrowser.MediaItem psf = firstBrowsableTrack(archive.getMediaId(), "Prelude");
        require(psf != null, "Prelude found inside its browsable archive");
        controller.getTransportControls().playFromMediaId(psf.getMediaId(), null);
        await("miniPSF is playing", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_PLAYING
            && "true".equals(js("!!window.__vgmNativeLibraryApp.playingEntry?.archivePath?.includes('101 The Prelude')")));
        long targetMs = 8000;
        await("miniPSF supports seeking", () -> (controller.getPlaybackState().getActions() & PlaybackState.ACTION_SEEK_TO) != 0);
        controller.getTransportControls().seekTo(targetMs);
        await("seek reaches archive checkpoint", () -> playbackSeconds() >= targetMs / 1000.0);
        controller.getTransportControls().pause();
        await("archive checkpoint saved", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_PAUSED);
        long checkpointMs = controller.getPlaybackState().getPosition();
        WebView oldView = webView;
        runOnMainSync(() -> {
            browser.disconnect();
            activity.finish();
        });
        getTargetContext().stopService(new Intent(getTargetContext(), VGMPlayMediaBrowserService.class));
        await("old Activity is destroyed", () -> activity.isDestroyed());
        webView = null;
        openActivity();
        require(webView != oldView, "cold resume uses a fresh engine host");
        await("new catalog is ready", () -> "true".equals(js("!!(window.__vgmNativeLibraryApp && window.__vgmNativeLibraryApp.entries.length)")));
        js("(()=>{const p=window.__vgmNativeLibraryApp.player; const render=p.generateBuffer;"
            + "p.generateBuffer=function(...args){window.__firstRenderedSample=this.samplesGenerated;"
            + "window.__firstRenderRate=this.sampleRate;this.generateBuffer=render;return render.apply(this,args);};})()");
        connectBrowser();
        controller.getTransportControls().play();
        await("cold archive playback starts", () -> controller.getPlaybackState().getState() == PlaybackState.STATE_PLAYING
            && "true".equals(js("!!window.__firstRenderRate")));
        double firstRenderMs = Double.parseDouble(js("1000*window.__firstRenderedSample/window.__firstRenderRate"));
        require(Math.abs(firstRenderMs - checkpointMs) < 100, "first archive buffer starts at saved position");
        require(publishedPositionMs() >= checkpointMs - 100, "remote clock starts from the restored position");
    }

    private List<MediaBrowser.MediaItem> browse(String parentId) throws InterruptedException {
        CountDownLatch loaded = new CountDownLatch(1);
        AtomicReference<List<MediaBrowser.MediaItem>> children = new AtomicReference<>();
        MediaBrowser.SubscriptionCallback callback = new MediaBrowser.SubscriptionCallback() {
            @Override public void onChildrenLoaded(String id, List<MediaBrowser.MediaItem> items) {
                children.set(items);
                loaded.countDown();
            }
        };
        runOnMainSync(() -> browser.subscribe(parentId, callback));
        try {
            require(loaded.await(20, TimeUnit.SECONDS), "loads browse children for " + parentId);
            return children.get();
        } finally {
            runOnMainSync(() -> browser.unsubscribe(parentId, callback));
        }
    }

    private MediaBrowser.MediaItem bundledFile(String parentId, String fileName) throws InterruptedException {
        return browse(parentId).stream().filter(item -> Uri.decode(item.getMediaId()).startsWith("play:asset:dist/" + fileName + "\n"))
            .findFirst().orElseThrow(() -> new AssertionError("Bundled item missing: " + fileName));
    }

    private MediaBrowser.MediaItem firstBrowsableTrack(String parentId, String title) throws Exception {
        for (MediaBrowser.MediaItem child : browse(parentId)) {
            if (child.isPlayable() && child.getDescription().getTitle().toString().contains(title)) return child;
            if (child.isBrowsable()) {
                MediaBrowser.MediaItem match = firstBrowsableTrack(child.getMediaId(), title);
                if (match != null) return match;
            }
        }
        return null;
    }

    private void connectBrowser() throws InterruptedException {
        Bundle carHints = new Bundle();
        carHints.putInt("androidx.media.MediaBrowserCompat.Extras.KEY_ROOT_CHILDREN_LIMIT", 1);
        carHints.putInt("androidx.media.MediaBrowserCompat.Extras.KEY_ROOT_CHILDREN_SUPPORTED_FLAGS", MediaBrowser.MediaItem.FLAG_BROWSABLE);
        connectBrowser(carHints);
    }

    private void connectBrowser(Bundle rootHints) throws InterruptedException {
        CountDownLatch connected = new CountDownLatch(1);
        runOnMainSync(() -> {
            browser = new MediaBrowser(getTargetContext(), new ComponentName(getTargetContext(), VGMPlayMediaBrowserService.class), new MediaBrowser.ConnectionCallback() {
                @Override public void onConnected() {
                    controller = new MediaController(getTargetContext(), browser.getSessionToken());
                    connected.countDown();
                }
            }, rootHints);
            browser.connect();
        });
        require(connected.await(20, TimeUnit.SECONDS), "MediaBrowser connects");
    }

    private double playbackSeconds() throws Exception {
        return Double.parseDouble(js("window.__vgmNativeLibraryApp.currentPlaybackSeconds()"));
    }

    private int playbackSequence() throws Exception {
        return Integer.parseInt(js("window.__vgmNativeLibraryApp._playSequence"));
    }

    private long publishedPositionMs() {
        PlaybackState state = controller.getPlaybackState();
        long elapsed = Math.max(0, SystemClock.elapsedRealtime() - state.getLastPositionUpdateTime());
        return state.getPosition() + (long) (elapsed * state.getPlaybackSpeed());
    }

    private void gateArchivePreparation() throws Exception {
        // Delay a real archive request without a large proprietary test fixture.
        js("(()=>{const a=window.__vgmNativeLibraryApp; const original=a.inspectArchive;"
            + "window.__archivePrepareCalls=0;"
            + "const gate=new Promise(resolve=>window.__releaseArchivePreparation=resolve);"
            + "a.inspectArchive=async function(...args){window.__archivePrepareCalls++;"
            + "await gate;return original.apply(this,args);};"
            + "gate.then(()=>{a.inspectArchive=original;});})()");
    }

    private void runOnMainSync(Runnable action) { instrumentation.runOnMainSync(action); }
    private Activity startActivitySync(Intent intent) {
        // A SingleTop activity may be resumed via onNewIntent instead of created;
        // Web Audio also prevents Instrumentation.startActivitySync from seeing idle.
        getTargetContext().startActivity(intent);
        AtomicReference<Activity> resumed = new AtomicReference<>();
        long deadline = SystemClock.elapsedRealtime() + 20000;
        while (SystemClock.elapsedRealtime() < deadline) {
            runOnMainSync(() -> {
                for (Activity candidate : ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED)) {
                    if (candidate instanceof MainActivity && !candidate.isFinishing()) {
                        resumed.set(candidate);
                        break;
                    }
                }
            });
            if (resumed.get() != null) return resumed.get();
            SystemClock.sleep(100);
        }
        throw new AssertionError("Timed out waiting for MainActivity resume");
    }
    private android.content.Context getTargetContext() { return instrumentation.getTargetContext(); }
    private void openActivity() {
        activity = startActivitySync(new Intent(getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        runOnMainSync(() -> {});
        try { await("service view attached", () -> {
            runOnMainSync(() -> {
                ViewGroup content = activity.findViewById(android.R.id.content);
                if (content.getChildAt(0) instanceof WebView) webView = (WebView)content.getChildAt(0);
            });
            return webView != null && webView.getParent() != null;
        }); } catch (Exception e) { throw new RuntimeException(e); }
    }
    private String js(String expression) throws Exception {
        String[] value = new String[1];
        CountDownLatch done = new CountDownLatch(1);
        runOnMainSync(() -> webView.evaluateJavascript(expression, result -> { value[0] = result; done.countDown(); }));
        require(done.await(10, TimeUnit.SECONDS), "JavaScript completes");
        Object decoded = new JSONTokener(value[0]).nextValue();
        return String.valueOf(decoded);
    }
    private void awaitPlaying(long id) throws Exception {
        await("playing queue item " + id, () -> {
            PlaybackState state = controller.getPlaybackState();
            return state != null && state.getState() == PlaybackState.STATE_PLAYING && state.getActiveQueueItemId() == id;
        });
    }
    private void await(String message, Check check) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 90000;
        while (SystemClock.elapsedRealtime() < deadline) {
            if (check.ok()) return;
            SystemClock.sleep(200);
        }
        throw new AssertionError("Timed out: " + message + "; state=" + (controller == null ? "none" : controller.getPlaybackState()));
    }
    private void require(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }
}
