package com.vgmplay.nativeplayer;

import android.app.Activity;
import android.os.Binder;
import android.os.IBinder;
import android.webkit.WebView;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaDataSource;
import android.media.MediaDescription;
import android.media.MediaPlayer;
import android.media.MediaMetadata;
import android.media.browse.MediaBrowser;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.service.media.MediaBrowserService;
import android.util.Log;

import org.json.JSONObject;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class VGMPlayMediaBrowserService extends MediaBrowserService {
    private static final String TAG = "VGMPlayAutoService";
    private static final String MEDIA_CHANNEL_ID = "vgmplay_auto_playback";
    private static final int MEDIA_NOTIFICATION_ID = 5002;
    private static final String CAR_ROOT_ID = "car-root";
    private static final long QUEUE_VIEW_SWITCH_ID = Integer.MAX_VALUE;
    // Android for Cars MetadataExtras key, sent through the framework MediaSession.
    private static final String KEY_SUBTITLE_LINK_MEDIA_ID =
        "androidx.car.app.mediaextensions.KEY_SUBTITLE_LINK_MEDIA_ID";
    private static final String ROOT_CHILD_LIMIT = "androidx.media.MediaBrowserCompat.Extras.KEY_ROOT_CHILDREN_LIMIT";
    private static final String ROOT_CHILD_FLAGS = "androidx.media.MediaBrowserCompat.Extras.KEY_ROOT_CHILDREN_SUPPORTED_FLAGS";
    private static final String MISSING_OPL4_ROM = "yrw801.rom";
    private static final int ART_MAX_SIZE = 256;
    private static final AudioAttributes MEDIA_AUDIO = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build();

    private final PlaybackQueue playbackQueue = new PlaybackQueue();
    private Runnable openFolder;
    private Activity attachedActivity;
    private boolean currentCanSeek;
    private boolean resumeOnFocusGain;
    private AudioDeviceCallback audioDevices;
    private boolean inForeground;
    private boolean engineLoaded;
    private boolean resuming;
    private final Runnable startSilence = this::startExtractionSilence;
    private final Runnable refreshSilence = this::publishExtractionSilence;
    private MediaPlayer extractionSilence;
    private boolean silenceScheduled;
    private int silenceStartAttempts;
    private long silenceStartedAtMs;
    private final AudioManager.OnAudioFocusChangeListener focusListener = this::handleAudioFocusChange;
    public final class LocalBinder extends Binder {
        VGMPlayMediaBrowserService getService() { return VGMPlayMediaBrowserService.this; }
    }
    @Override public IBinder onBind(Intent intent) {
        if (intent != null && AndroidMediaContract.ACTION_LOCAL_BIND.equals(intent.getAction())) return new LocalBinder();
        return super.onBind(intent);
    }
    WebView attachPlayer(Activity activity, Runnable picker) {
        attachedActivity = activity;
        openFolder = picker;
        return playbackEngine.attach(activity);
    }
    void detachPlayer(Activity activity) {
        playbackEngine.detach(activity);
        if (attachedActivity == activity) { attachedActivity = null; openFolder = null; }
    }
    void refreshLibrary() { playbackEngine.refreshLibrary(); }
    void handlePlayerIntent(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        if (AndroidMediaContract.ACTION_PLAY_MEDIA_ID.equals(intent.getAction())) {
            String id = intent.getStringExtra(AndroidMediaContract.EXTRA_MEDIA_ID);
            if (id != null) playMediaId(id);
        } else startPlayerAction(intent.getAction());
    }
    private MediaSession mediaSession;
    private SharedPreferences prefs;
    private NotificationManager notificationManager;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private AndroidPlaybackEngineHost playbackEngine;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable startupTimeoutRunnable;
    private long playbackRequestToken;
    private String catalogSignature = "";
    private final Map<String, List<AndroidLibraryCatalog.Entry>> childrenCache = new HashMap<>();
    private final Map<String, AndroidLibraryCatalog.Entry> byId = new HashMap<>();
    private final Map<String, Bitmap> bitmapCache = new HashMap<>();
    private String currentTitle = "VGMPlay-JS";
    private String currentSource = "";
    private String currentNativePath = "";
    private String currentArtUri = "";
    private String currentArchivePath = "";
    private String currentArchiveTrackPathSuffix = "";
    private String currentMediaId = "";
    private boolean currentPlaying;
    private boolean currentUnderrun;
    private boolean showQueueGames;
    private boolean publishedQueueGames;
    private boolean currentPaused;
    private boolean currentPreparing;
    private String currentPrepareText = "";
    private long prepareStartedAtMs;
    private String preparedArchiveIdentity = "";
    private long currentDurationMs;
    private long currentPositionMs;
    private long positionUpdatedAtMs;
    private List<PlaybackQueue.Track> publishedQueue = Collections.emptyList();
    private List<Object> lastSessionStateKey;
    private PlaybackState lastPublishedState;
    private List<Object> lastNotificationKey;
    private int currentLoopMode;
    private int currentRandomMode;
    private String currentLoopLabel = "Loop: Off";
    private String currentRandomLabel = "Random: Off";
    private String currentErrorMessage = "";
    private final Runnable dismissRomError = this::dismissMissingRomError;
    private boolean romErrorScheduled;
    private String currentParentId = "";
    private long currentQueueItemId = -1;
    private String lastMetadataKey = "";
    private Bitmap fallbackArt;

    @Override
    public void onCreate() {
        super.onCreate();
        prefs = getSharedPreferences(AndroidLibraryCatalog.PREFS_NAME, Context.MODE_PRIVATE);
        AndroidLibraryCatalog.adoptGrantedDownloadFolder(this, prefs);
        notificationManager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        audioManager = (AudioManager) getSystemService(AUDIO_SERVICE);
        createNotificationChannel();
        BitmapFactory.Options logoOptions = new BitmapFactory.Options();
        logoOptions.inScaled = false;
        logoOptions.inSampleSize = 4;
        fallbackArt = BitmapFactory.decodeResource(getResources(), R.drawable.vgmp_logo, logoOptions);
        loadCurrentState();
        playbackEngine = new AndroidPlaybackEngineHost(this, prefs, new AndroidPlaybackEngineHost.Callback() {
            @Override
            public void onMediaState(JSONObject payload, long receivedAtMs) {
                boolean wasPlaying = currentPlaying;
                if (!applyMediaState(payload, receivedAtMs)) return;
                if (wasPlaying != currentPlaying) logMediaRoute("playing=" + currentPlaying);
                if (currentPlaying && !wasPlaying) {
                    if (!ensureForeground() || !requestPlaybackAudioFocus()) {
                        playbackEngine.sendAction("pause");
                    }
                } else if (!currentPlaying && !currentPaused && !currentPreparing) {
                    abandonPlaybackAudioFocus();
                    leaveForeground();
                }
            }

            @Override
            public void onPrepareState(JSONObject payload) {
                applyPrepareState(payload);
            }

            @Override
            public void onLog(String level, String message) {
                if ("error".equals(level)) Log.e(TAG, message == null ? "" : message);
                else if ("warn".equals(level)) Log.w(TAG, message == null ? "" : message);
                else Log.i(TAG, message == null ? "" : message);
            }

            @Override public void onPlaybackQueue(JSONObject payload) { updatePlaybackQueue(payload); }
            @Override public void onLibraryChanged() {
                childrenCache.clear(); byId.clear();
                notifyChildrenChanged(AndroidLibraryCatalog.ROOT_ID);
            }
            @Override public void onOpenFolder() { if (openFolder != null) openFolder.run(); }

            @Override
            public void onRequestAudioRouteRefresh() {
                if (currentPlaying && requestPlaybackAudioFocus() && playbackEngine != null) {
                    playbackEngine.refreshAudioRoute();
                }
            }
        });
        mediaSession = new MediaSession(this, "VGMPlay-JS Auto");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                logControllerRoute("play");
                playCurrentResolved();
            }

            @Override
            public void onPause() {
                logControllerRoute("pause");
                startPlayerAction(AndroidMediaContract.ACTION_MEDIA_PAUSE);
            }

            @Override
            public void onSkipToPrevious() {
                logControllerRoute("skipToPrevious");
                startPlayerAction(AndroidMediaContract.ACTION_MEDIA_PREVIOUS);
            }

            @Override
            public void onSkipToNext() {
                logControllerRoute("skipToNext");
                startPlayerAction(AndroidMediaContract.ACTION_MEDIA_NEXT);
            }

            @Override public void onSkipToQueueItem(long id) {
                logControllerRoute("skipToQueueItem");
                selectSessionQueueItem(id);
            }

            @Override
            public void onStop() {
                logControllerRoute("stop");
                startPlayerAction(AndroidMediaContract.ACTION_MEDIA_STOP);
            }

            @Override
            public void onPlayFromMediaId(String mediaId, Bundle extras) {
                logControllerRoute("playFromMediaId");
                playMediaId(mediaId);
            }

            @Override
            public void onSeekTo(long pos) {
                startSeekTo(pos);
            }

            @Override
            public void onRewind() {
                startPlayerAction(AndroidMediaContract.ACTION_MEDIA_REWIND_10);
            }

            @Override
            public void onFastForward() {
                startPlayerAction(AndroidMediaContract.ACTION_MEDIA_FORWARD_10);
            }

            @Override
            public void onCustomAction(String action, Bundle extras) {
                if (AndroidMediaContract.ACTION_MEDIA_NEXT_GAME.equals(action)) {
                    logControllerRoute("nextGame");
                    playQueueTrack(adjacentGameTrack(1));
                } else if (AndroidMediaContract.ACTION_MEDIA_PREVIOUS_GAME.equals(action)) {
                    logControllerRoute("previousGame");
                    playQueueTrack(adjacentGameTrack(-1));
                } else if (AndroidMediaContract.ACTION_MEDIA_TOGGLE_LOOP.equals(action)
                    || AndroidMediaContract.ACTION_MEDIA_TOGGLE_RANDOM.equals(action)) {
                    startPlayerAction(action);
                }
            }
        });
        Intent activityIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this,
            30,
            activityIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
        );
        mediaSession.setSessionActivity(pendingIntent);
        mediaSession.setPlaybackToLocal(MEDIA_AUDIO);
        mediaSession.setQueueTitle("Current tracks");
        audioDevices = new AudioDeviceCallback() {
            @Override public void onAudioDevicesAdded(AudioDeviceInfo[] devices) {
                logMediaRoute("outputs added=" + describeOutputs(devices));
                if (currentPlaying) playbackEngine.refreshAudioRoute();
            }
            @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] devices) {
                logMediaRoute("outputs removed=" + describeOutputs(devices));
                if (currentPlaying) playbackEngine.refreshAudioRoute();
            }
        };
        audioManager.registerAudioDeviceCallback(audioDevices, mainHandler);
        mediaSession.setActive(true);
        setSessionToken(mediaSession.getSessionToken());
        updateSessionState();
    }

    @Override
    public void onDestroy() {
        attachedActivity = null;
        openFolder = null;
        mainHandler.removeCallbacks(dismissRomError);
        clearPlaybackStartup();
        if (audioManager != null && audioDevices != null) audioManager.unregisterAudioDeviceCallback(audioDevices);
        if (playbackEngine != null) {
            playbackEngine.destroy();
            playbackEngine = null;
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        abandonPlaybackAudioFocus();
        super.onDestroy();
    }

    @Override
    public BrowserRoot onGetRoot(String clientPackageName, int clientUid, Bundle rootHints) {
        if (!isValidBrowserClient(clientPackageName, clientUid)) return null;
        Log.i(TAG, "Media browser connected: " + clientPackageName);
        boolean carBrowser = "com.google.android.projection.gearhead".equals(clientPackageName)
            || "com.android.car.media".equals(clientPackageName)
            || (rootHints != null && (rootHints.containsKey(ROOT_CHILD_LIMIT) || rootHints.containsKey(ROOT_CHILD_FLAGS)));
        return new BrowserRoot(carBrowser ? CAR_ROOT_ID : AndroidLibraryCatalog.ROOT_ID, null);
    }

    private boolean isValidBrowserClient(String clientPackageName, int clientUid) {
        if (clientPackageName == null || clientPackageName.isEmpty()) return false;
        String[] packages = getPackageManager().getPackagesForUid(clientUid);
        if (packages == null || packages.length == 0) return false;
        for (String packageName : packages) {
            if (clientPackageName.equals(packageName)) return true;
        }
        Log.w(TAG, "Rejecting MediaBrowser client with mismatched uid/package: " + clientPackageName);
        return false;
    }

    @Override
    public void onLoadChildren(String parentId, Result<List<MediaBrowser.MediaItem>> result) {
        if (CAR_ROOT_ID.equals(parentId)) {
            // Reserve a single browsable tab so every music folder remains reachable.
            result.sendResult(Collections.singletonList(libraryTab()));
            return;
        }
        long startedAt = SystemClock.elapsedRealtime();
        List<AndroidLibraryCatalog.Entry> children = childrenFor(parentId);
        List<MediaBrowser.MediaItem> items = new ArrayList<>();
        for (AndroidLibraryCatalog.Entry entry : children) {
            items.add(toMediaItem(entry));
        }
        result.sendResult(items);
        long elapsed = SystemClock.elapsedRealtime() - startedAt;
        if (elapsed > 250) Log.w(TAG, "Media browse took " + elapsed + " ms for " + items.size() + " items");
    }

    @Override
    public void onLoadItem(String mediaId, Result<MediaBrowser.MediaItem> result) {
        if (AndroidLibraryCatalog.ROOT_ID.equals(mediaId)) {
            result.sendResult(libraryTab());
            return;
        }
        ensureCatalogFresh();
        AndroidLibraryCatalog.Entry entry = entryFor(mediaId);
        result.sendResult(entry == null ? null : toMediaItem(entry));
    }

    private MediaBrowser.MediaItem libraryTab() {
        MediaDescription description = new MediaDescription.Builder()
            .setMediaId(AndroidLibraryCatalog.ROOT_ID)
            .setTitle(getString(R.string.car_library))
            .setIconUri(Uri.parse("android.resource://" + getPackageName() + "/drawable/ic_auto_library"))
            .build();
        return new MediaBrowser.MediaItem(description, MediaBrowser.MediaItem.FLAG_BROWSABLE);
    }

    private MediaBrowser.MediaItem toMediaItem(AndroidLibraryCatalog.Entry entry) {
        MediaDescription.Builder description = new MediaDescription.Builder()
            .setMediaId(entry.id)
            .setTitle(entry.title)
            .setSubtitle(entry.subtitle);
        if (entry.browsable) {
            Bitmap art = bitmapForEntry(entry);
            if (art != null) description.setIconBitmap(art);
        }
        int flags = 0;
        if (entry.browsable) flags |= MediaBrowser.MediaItem.FLAG_BROWSABLE;
        if (entry.playable) flags |= MediaBrowser.MediaItem.FLAG_PLAYABLE;
        if (flags == 0) flags = MediaBrowser.MediaItem.FLAG_BROWSABLE;
        return new MediaBrowser.MediaItem(description.build(), flags);
    }

    private AndroidLibraryCatalog.Entry firstPlayableChild(String parentId) {
        for (AndroidLibraryCatalog.Entry child : childrenFor(parentId)) {
            if (child.playable) return child;
        }
        for (AndroidLibraryCatalog.Entry child : childrenFor(parentId)) {
            AndroidLibraryCatalog.Entry nested = firstPlayableChild(child.id);
            if (nested != null) return nested;
        }
        return null;
    }

    private void playMediaId(String mediaId) {
        if (mediaId != null && mediaId.startsWith("queue:")) {
            try { selectSessionQueueItem(Long.parseLong(mediaId.substring(6))); }
            catch (NumberFormatException ignored) {}
            return;
        }
        ensureCatalogFresh();
        AndroidLibraryCatalog.Entry entry = entryFor(mediaId);
        if (entry == null) return;
        if (!entry.playable && entry.browsable) {
            AndroidLibraryCatalog.Entry first = firstPlayableChild(entry.id);
            if (first != null) {
                playMediaId(first.id);
            }
            return;
        }
        if (!entry.playable) return;
        playCatalogEntry(entry, 0);
    }

    private void playCatalogEntry(AndroidLibraryCatalog.Entry entry, long positionMs) {
        if (entry == null || !entry.playable) return;
        if (continueCurrentTrack(entry.nativePath, entry.archivePath, entry.archiveTrackPathSuffix)) return;
        if (!startPlaybackWithFocus()) return;
        currentTitle = entry.title;
        currentSource = entry.subtitle;
        currentNativePath = entry.nativePath;
        currentArtUri = entry.artUri;
        currentArchivePath = entry.archivePath;
        currentArchiveTrackPathSuffix = entry.archiveTrackPathSuffix;
        currentMediaId = entry.id;
        currentParentId = entry.parentId == null ? "" : entry.parentId;
        currentPositionMs = Math.max(0, positionMs);
        currentDurationMs = 0;
        playNativePath(entry.nativePath, entry.title, entry.archivePath, entry.archiveTrackPathSuffix, currentPositionMs);
    }

    private AndroidLibraryCatalog.Entry entryFor(String mediaId) {
        AndroidLibraryCatalog.Entry entry = byId.get(mediaId);
        if (entry != null || mediaId == null) return entry;
        int trackMarker = mediaId.lastIndexOf(":track:");
        int gameMarker = mediaId.lastIndexOf(":game:");
        if (trackMarker > 0) {
            childrenFor(mediaId.substring(0, trackMarker));
        } else if (gameMarker > 0) {
            childrenFor(mediaId.substring(0, gameMarker));
        } else {
            childrenFor(AndroidLibraryCatalog.parentFolderForPlayable(mediaId));
        }
        return byId.get(mediaId);
    }

    private List<AndroidLibraryCatalog.Entry> childrenFor(String parentId) {
        ensureCatalogFresh();
        String id = parentId == null ? AndroidLibraryCatalog.ROOT_ID : parentId;
        List<AndroidLibraryCatalog.Entry> children = childrenCache.get(id);
        if (children == null) {
            children = AndroidLibraryCatalog.childrenOf(this, id);
            childrenCache.put(id, children);
            for (AndroidLibraryCatalog.Entry entry : children) {
                byId.put(entry.id, entry);
            }
        }
        return children;
    }

    private void ensureCatalogFresh() {
        String nextSignature = AndroidLibraryCatalog.signature(this);
        if (!nextSignature.equals(catalogSignature)) {
            catalogSignature = nextSignature;
            childrenCache.clear();
            byId.clear();
            bitmapCache.clear();
        }
    }

    private void playNativePath(String nativePath, String title, String archivePath, String archiveTrackPathSuffix, long positionMs) {
        playNativePath(nativePath, title, archivePath, archiveTrackPathSuffix, positionMs, false);
    }

    private void playNativePath(String nativePath, String title, String archivePath, String archiveTrackPathSuffix, long positionMs, boolean unindexedArchive) {
        logMediaRoute("prepare playback");
        resumeOnFocusGain = false;
        engineLoaded = false;
        long token = beginPlaybackPrepare(nativePath, title, archivePath, archiveTrackPathSuffix, positionMs, prepareTextFor(nativePath, archivePath));
        if (playbackEngine != null) {
            playbackEngine.playNativePath(nativePath, title, archivePath, archiveTrackPathSuffix, positionMs, token, unindexedArchive);
        }
    }

    private void startPlayerAction(String action) {
        if (AndroidMediaContract.ACTION_MEDIA_PLAY.equals(action)) {
            playCurrentResolved();
        } else if (AndroidMediaContract.ACTION_MEDIA_PLAY_PAUSE.equals(action)) {
            if (currentPlaying || currentPreparing || resuming) {
                startPlayerAction(AndroidMediaContract.ACTION_MEDIA_PAUSE);
            } else playCurrentResolved();
        } else if (AndroidMediaContract.ACTION_MEDIA_PAUSE.equals(action)) {
            resumeOnFocusGain = false;
            pausePlayback();
        } else if (AndroidMediaContract.ACTION_MEDIA_PREVIOUS.equals(action)) {
            playAdjacent(-1);
        } else if (AndroidMediaContract.ACTION_MEDIA_NEXT.equals(action)) {
            playAdjacent(1);
        } else if (AndroidMediaContract.ACTION_MEDIA_STOP.equals(action)) {
            resumeOnFocusGain = false;
            resuming = false;
            if (currentPreparing) {
                cancelPreparation(false, "");
                return;
            }
            preparedArchiveIdentity = "";
            if (isMissingRomError()) dismissMissingRomError();
            if (playbackEngine != null) playbackEngine.sendAction("stop");
            // Wait for the engine's stopped state before demoting the service.
        } else if (AndroidMediaContract.ACTION_REFRESH_AUDIO_ROUTE.equals(action)) {
            if (currentPlaying && requestPlaybackAudioFocus() && playbackEngine != null) {
                playbackEngine.refreshAudioRoute();
            }
        } else if (AndroidMediaContract.ACTION_MEDIA_REWIND_10.equals(action)) {
            if (playbackEngine != null) playbackEngine.seekRelative(-10000);
        } else if (AndroidMediaContract.ACTION_MEDIA_FORWARD_10.equals(action)) {
            if (playbackEngine != null) playbackEngine.seekRelative(10000);
        } else if (AndroidMediaContract.ACTION_MEDIA_TOGGLE_LOOP.equals(action)) {
            if (playbackEngine != null) playbackEngine.sendAction("loop");
        } else if (AndroidMediaContract.ACTION_MEDIA_TOGGLE_RANDOM.equals(action)) {
            if (playbackEngine != null) playbackEngine.sendAction("random");
        }
    }

    private void pausePlayback() {
        resuming = false;
        if (currentPreparing) cancelPreparation(true, "");
        else if (playbackEngine != null) playbackEngine.sendAction("pause");
    }

    private boolean continueCurrentTrack(String nativePath, String archivePath, String suffix) {
        if (!currentNativePath.equals(nativePath) || !currentArchivePath.equals(archivePath)
            || !currentArchiveTrackPathSuffix.equals(suffix)) return false;
        if (currentPlaying || currentPreparing || resuming) return true;
        if (!currentPaused || !engineLoaded) return false;
        playCurrentResolved();
        return true;
    }

    private void playCurrentResolved() {
        if (currentPlaying || currentPreparing || resuming) return;
        if (currentPaused && engineLoaded && playbackEngine != null) {
            if (startPlaybackWithFocus()) {
                resuming = true;
                playbackEngine.sendAction("play");
            }
            return;
        }
        if (currentNativePath == null || currentNativePath.isEmpty()) {
            currentErrorMessage = "No track selected";
            currentPaused = false;
            currentPlaying = false;
            updateSessionState();
            return;
        }
        AndroidLibraryCatalog.Entry entry = resolveCurrentEntryForPlayback();
        if (entry != null) {
            Log.i(TAG, "Resolved remembered Auto track via catalog: " + entry.title + " [" + entry.id + "]");
            playCatalogEntry(entry, currentPositionMs);
            return;
        }
        Log.w(TAG, "Could not resolve remembered Auto track in catalog; using raw native path: " + currentNativePath);
        if (startPlaybackWithFocus()) {
            playNativePath(currentNativePath, currentTitle, currentArchivePath, currentArchiveTrackPathSuffix, currentPositionMs);
        }
    }

    private AndroidLibraryCatalog.Entry resolveCurrentEntryForPlayback() {
        ensureCatalogFresh();
        AndroidLibraryCatalog.Entry entry = findCurrentEntry();
        if (entry != null) return entry;

        if (currentParentId != null && !currentParentId.isEmpty()) {
            for (AndroidLibraryCatalog.Entry candidate : childrenFor(currentParentId)) {
                if (entryMatchesCurrent(candidate)) return candidate;
            }
        }

        java.util.ArrayDeque<String> pending = new java.util.ArrayDeque<>();
        java.util.HashSet<String> seen = new java.util.HashSet<>();
        pending.add(AndroidLibraryCatalog.ROOT_ID);
        int visited = 0;
        while (!pending.isEmpty() && visited < 160) {
            String parentId = pending.removeFirst();
            if (!seen.add(parentId)) continue;
            visited++;
            for (AndroidLibraryCatalog.Entry candidate : childrenFor(parentId)) {
                if (entryMatchesCurrent(candidate)) return candidate;
                if (candidate.browsable) pending.add(candidate.id);
            }
        }
        return null;
    }

    private void startSeekTo(long positionMs) {
        lastSessionStateKey = null;
        if (playbackEngine != null) playbackEngine.seekTo(Math.max(0, positionMs));
    }

    private long beginPlaybackPrepare(String nativePath, String title, String archivePath, String archiveTrackPathSuffix, long positionMs, String prepareText) {
        clearPlaybackStartup();
        playbackRequestToken++;
        currentPreparing = true;
        currentPrepareText = prepareText == null || prepareText.isEmpty() ? "Preparing..." : prepareText;
        currentPlaying = false;
        currentPaused = true;
        currentErrorMessage = "";
        prepareStartedAtMs = System.currentTimeMillis();
        if (title != null && !title.isEmpty()) currentTitle = title;
        if (nativePath != null) currentNativePath = nativePath;
        currentArchivePath = archivePath == null ? "" : archivePath;
        currentArchiveTrackPathSuffix = archiveTrackPathSuffix == null ? "" : archiveTrackPathSuffix;
        currentPositionMs = Math.max(0, positionMs);
        currentDurationMs = 0;
        syncCurrentQueue();
        updateSessionState();
        long token = playbackRequestToken;
        startupTimeoutRunnable = () -> {
            if (playbackRequestToken != token || !currentPreparing) return;
            cancelPreparation(false, "Playback preparation timed out");
        };
        mainHandler.postDelayed(startupTimeoutRunnable, 180000);
        return token;
    }

    private void cancelPreparation(boolean paused, String error) {
        playbackRequestToken++;
        clearPlaybackStartup();
        currentPlaying = false;
        engineLoaded = false;
        currentPaused = paused;
        currentCanSeek = false;
        currentErrorMessage = error;
        if (playbackEngine != null) playbackEngine.sendAction("cancel");
        if (!resumeOnFocusGain) {
            abandonPlaybackAudioFocus();
            leaveForeground();
        }
        updateSessionState();
    }

    private void clearPlaybackStartup() {
        stopExtractionSilence();
        silenceStartAttempts = 0;
        currentPreparing = false;
        currentPrepareText = "";
        if (startupTimeoutRunnable != null) {
            mainHandler.removeCallbacks(startupTimeoutRunnable);
            startupTimeoutRunnable = null;
        }
    }

    private boolean isMissingRomError() {
        return currentErrorMessage != null && currentErrorMessage.contains(MISSING_OPL4_ROM);
    }

    private void dismissMissingRomError() {
        mainHandler.removeCallbacks(dismissRomError);
        romErrorScheduled = false;
        if (!isMissingRomError()) return;
        currentErrorMessage = "";
        updateSessionState();
    }

    private void updateSessionState() {
        if (mediaSession == null) return;
        boolean hasError = currentErrorMessage != null && !currentErrorMessage.isEmpty();
        boolean missingRom = isMissingRomError();
        if (missingRom && !romErrorScheduled) {
            romErrorScheduled = true;
            mainHandler.postDelayed(dismissRomError, 4500);
        } else if (!missingRom && romErrorScheduled) {
            romErrorScheduled = false;
            mainHandler.removeCallbacks(dismissRomError);
        }
        boolean silent = silenceStartedAtMs != 0;
        boolean activePlayback = currentPlaying || silent;
        boolean seekable = !hasError && !currentPreparing && currentCanSeek && currentDurationMs > 0 && currentLoopMode != 1;
        int state;
        // A missing ROM blocks one track. Keep the car's playback controls usable.
        if (missingRom) state = PlaybackState.STATE_STOPPED;
        else if (hasError) state = PlaybackState.STATE_ERROR;
        else if (activePlayback) state = PlaybackState.STATE_PLAYING;
        else if (currentPreparing) state = PlaybackState.STATE_BUFFERING;
        else if (currentPaused) state = PlaybackState.STATE_PAUSED;
        else state = PlaybackState.STATE_STOPPED;
        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_STOP
            | PlaybackState.ACTION_PLAY_FROM_MEDIA_ID
            | PlaybackState.ACTION_SKIP_TO_QUEUE_ITEM;
        if (seekable) {
            actions |= PlaybackState.ACTION_SEEK_TO
                | PlaybackState.ACTION_REWIND
                | PlaybackState.ACTION_FAST_FORWARD;
        }
        long now = SystemClock.elapsedRealtime();
        long playbackPosition = silent ? now - silenceStartedAtMs : Math.max(0, currentPositionMs);
        long measuredAt = silent ? now : positionUpdatedAtMs;
        PlaybackState.Builder builder = new PlaybackState.Builder()
            .setActions(actions)
            .setState(state, playbackPosition, state == PlaybackState.STATE_PLAYING && (silent || !currentUnderrun) ? 1f : 0f, measuredAt)
            .setActiveQueueItemId(currentQueueItemId);
        boolean hasAdjacentGame = adjacentGameTrack(1) != null;
        if (hasAdjacentGame) {
            builder.addCustomAction(new PlaybackState.CustomAction.Builder(
                AndroidMediaContract.ACTION_MEDIA_PREVIOUS_GAME,
                getString(R.string.car_previous_game),
                R.drawable.ic_auto_previous_game
            ).build());
            builder.addCustomAction(new PlaybackState.CustomAction.Builder(
                AndroidMediaContract.ACTION_MEDIA_NEXT_GAME,
                getString(R.string.car_next_game),
                R.drawable.ic_auto_next_game
            ).build());
        }
        builder.addCustomAction(customAction(
                AndroidMediaContract.ACTION_MEDIA_TOGGLE_LOOP,
                currentLoopLabel == null || currentLoopLabel.isEmpty() ? "Loop" : currentLoopLabel,
                currentLoopMode != 0,
                loopActionIcon(currentLoopMode)
            ))
            .addCustomAction(customAction(
                AndroidMediaContract.ACTION_MEDIA_TOGGLE_RANDOM,
                currentRandomLabel == null || currentRandomLabel.isEmpty() ? "Random" : currentRandomLabel,
                currentRandomMode != 0,
                randomActionIcon(currentRandomMode)
            ));
        if (hasError) {
            builder.setErrorMessage(missingRom ? MISSING_OPL4_ROM + " missing. Choose another track." : currentErrorMessage);
        }
        // Android advances the displayed clock from the last timestamp. Routine polls
        // should not rebind a head unit's list while the user is scrolling.
        List<Object> stateKey = Arrays.asList(state, currentUnderrun, actions, currentQueueItemId, currentDurationMs,
            currentNativePath, currentArchivePath, currentArchiveTrackPathSuffix, currentErrorMessage,
            currentLoopMode, currentLoopLabel, currentRandomMode, currentRandomLabel, hasAdjacentGame);
        if (silent || !stateKey.equals(lastSessionStateKey)
            || positionNeedsPublication(playbackPosition, measuredAt)) {
            lastSessionStateKey = stateKey;
            lastPublishedState = builder.build();
            mediaSession.setPlaybackState(lastPublishedState);
        }
        updateForegroundNotification();
        String displaySource = displaySource();
        String metadataKey = String.valueOf(currentTitle) + "|" + String.valueOf(displaySource) + "|" + String.valueOf(currentArtUri) + "|" + currentDurationMs + "|" + currentMediaId;
        if (metadataKey.equals(lastMetadataKey)) return;
        lastMetadataKey = metadataKey;
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_MEDIA_ID, currentMediaId == null ? "" : currentMediaId)
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, displaySource)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, getString(R.string.car_library))
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_DESCRIPTION, displaySource)
            .putString(KEY_SUBTITLE_LINK_MEDIA_ID, AndroidLibraryCatalog.ROOT_ID)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "VGMPlay-JS");
        // The placeholder has its own synthetic clock. Publishing the real
        // track duration before that track exists makes some Auto controllers
        // reject or stall the otherwise valid PLAYING state.
        if (currentDurationMs > 0) {
            metadata.putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs);
        }
        Bitmap art = bitmapForUri(currentArtUri);
        if (art == null) art = fallbackArt;
        if (art != null) {
            metadata.putBitmap(MediaMetadata.METADATA_KEY_ART, art);
            metadata.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        }
        mediaSession.setMetadata(metadata.build());
    }

    private boolean positionNeedsPublication(long position, long measuredAt) {
        if (lastPublishedState == null) return true;
        long previous = lastPublishedState.getPosition();
        if (lastPublishedState.getPlaybackSpeed() == 0f) return position != previous;
        long extrapolated = previous + Math.max(0, measuredAt - lastPublishedState.getLastPositionUpdateTime());
        return Math.abs(position - extrapolated) > 750;
    }

    private boolean applyMediaState(JSONObject payload, long receivedAtMs) {
        long token = payload.optLong("requestToken", 0);
        if ((token == 0 && currentPreparing) || (token > 0 && token != playbackRequestToken)) return false;
        if (payload.optBoolean("userTransport", false)) resumeOnFocusGain = false;
        boolean playing = payload.optBoolean("playing", false);
        boolean paused = payload.optBoolean("paused", false);
        boolean stopped = payload.optBoolean("stopped", false);
        String error = payload.optString("errorMessage", "");
        if (currentPreparing && !playing && !paused && !stopped && error.isEmpty()) return false;
        if (currentPreparing && !error.isEmpty()) {
            cancelPreparation(false, error);
            return false;
        }
        if (currentPreparing && stopped) {
            playbackRequestToken++;
            if (playbackEngine != null) playbackEngine.invalidatePlaybackRequest();
        }
        if (playing || paused || stopped) clearPlaybackStartup();
        resuming = false;
        engineLoaded = playing || paused;
        currentTitle = payload.optString("title", "VGMPlay-JS");
        currentSource = payload.optString("source", "");
        currentNativePath = payload.optString("nativePath", "");
        currentArtUri = payload.optString("artUri", "");
        currentArchivePath = payload.optString("archivePath", "");
        currentArchiveTrackPathSuffix = payload.optString("archiveTrackPathSuffix", "");
        currentPlaying = playing;
        currentUnderrun = playing && payload.optBoolean("underrun", false);
        currentPaused = paused;
        currentDurationMs = payload.optLong("durationMs", 0);
        currentCanSeek = payload.optBoolean("canSeek", false);
        currentPositionMs = payload.optLong("positionMs", 0);
        positionUpdatedAtMs = receivedAtMs;
        currentLoopMode = payload.optInt("loopMode", 0);
        currentRandomMode = payload.optInt("randomMode", 0);
        currentLoopLabel = payload.optString("loopLabel", "Loop: Off");
        currentRandomLabel = payload.optString("randomLabel", "Random: Off");
        currentErrorMessage = error;
        if (currentPlaying) preparedArchiveIdentity = archiveIdentity(currentNativePath, currentArchivePath);
        syncCurrentQueue();
        if (engineLoaded) saveCurrentState();
        updateSessionState();
        return true;
    }

    private void applyPrepareState(JSONObject payload) {
        long token = payload.optLong("requestToken", 0);
        String stage = payload.optString("stage", "");
        if (token == 0 && "localSelection".equals(stage)) {
            resumeOnFocusGain = false;
            resuming = false;
            playbackRequestToken++;
            if (playbackEngine != null) playbackEngine.invalidatePlaybackRequest();
            clearPlaybackStartup();
            updateSessionState();
            return;
        }
        if (!currentPreparing || token != playbackRequestToken) return;
        String message = payload.optString("message", "");
        if ("failed".equals(stage)) {
            cancelPreparation(false, message.isEmpty() ? "Playback preparation failed" : message);
            return;
        }
        currentPrepareText = message.isEmpty() ? stageToMessage(stage) : message;
        if ("preparingArchive".equals(stage) && extractionSilence == null && !silenceScheduled) {
            scheduleExtractionSilence(3000);
        }
        updateSessionState();
    }

    private void scheduleExtractionSilence(long delayMs) {
        silenceScheduled = true;
        mainHandler.postDelayed(startSilence, delayMs);
    }

    private void startExtractionSilence() {
        silenceScheduled = false;
        if (!currentPreparing || extractionSilence != null || !inForeground) return;
        silenceStartAttempts++;
        try {
            MediaPlayer player = new MediaPlayer();
            extractionSilence = player;
            player.setAudioAttributes(MEDIA_AUDIO);
            player.setDataSource(new SilentWavDataSource());
            player.setLooping(true);
            player.setOnPreparedListener(prepared -> {
                if (prepared != extractionSilence) return;
                try {
                    prepared.start();
                    silenceStartedAtMs = SystemClock.elapsedRealtime();
                    Log.i(TAG, "Extraction silence started for request " + playbackRequestToken);
                    updateSessionState();
                    mainHandler.postDelayed(refreshSilence, 500);
                } catch (IllegalStateException e) {
                    Log.w(TAG, "Could not start extraction silence", e);
                    retryExtractionSilence();
                }
            });
            player.setOnErrorListener((failed, what, extra) -> {
                if (failed == extractionSilence) {
                    Log.w(TAG, "Extraction silence failed: " + what + "/" + extra);
                    retryExtractionSilence();
                }
                return true;
            });
            player.prepareAsync();
        } catch (RuntimeException e) {
            Log.w(TAG, "Could not prepare extraction silence", e);
            retryExtractionSilence();
        }
    }

    private void retryExtractionSilence() {
        stopExtractionSilence();
        if (currentPreparing && silenceStartAttempts < 3) scheduleExtractionSilence(750);
        updateSessionState();
    }

    private void publishExtractionSilence() {
        if (silenceStartedAtMs == 0 || extractionSilence == null) return;
        if (!extractionSilence.isPlaying()) {
            Log.w(TAG, "Silent extraction player stopped");
            retryExtractionSilence();
            return;
        }
        updateSessionState();
        mainHandler.postDelayed(refreshSilence, 500);
    }

    private void stopExtractionSilence() {
        silenceScheduled = false;
        mainHandler.removeCallbacks(startSilence);
        mainHandler.removeCallbacks(refreshSilence);
        silenceStartedAtMs = 0;
        MediaPlayer player = extractionSilence;
        extractionSilence = null;
        if (player != null) player.release();
    }

    private static final class SilentWavDataSource extends MediaDataSource {
        private static final int RATE = 48000;
        private static final int FRAME_BYTES = 4;
        private static final int PCM_BYTES = RATE * FRAME_BYTES;
        private final byte[] wav = new byte[44 + PCM_BYTES];

        SilentWavDataSource() {
            ByteBuffer header = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
            header.put(new byte[] { 'R', 'I', 'F', 'F' }).putInt(36 + PCM_BYTES);
            header.put(new byte[] { 'W', 'A', 'V', 'E', 'f', 'm', 't', ' ' }).putInt(16);
            header.putShort((short) 1).putShort((short) 2).putInt(RATE).putInt(RATE * FRAME_BYTES);
            header.putShort((short) FRAME_BYTES).putShort((short) 16);
            header.put(new byte[] { 'd', 'a', 't', 'a' }).putInt(PCM_BYTES);
        }

        @Override public int readAt(long position, byte[] buffer, int offset, int size) {
            if (position < 0 || position >= wav.length) return -1;
            int count = Math.min(size, wav.length - (int) position);
            System.arraycopy(wav, (int) position, buffer, offset, count);
            return count;
        }

        @Override public long getSize() { return wav.length; }
        @Override public void close() {}
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || notificationManager == null) return;
        NotificationChannel channel = new NotificationChannel(
            MEDIA_CHANNEL_ID,
            "VGMPlay playback",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Bluetooth and app playback controls");
        notificationManager.createNotificationChannel(channel);
    }

    private boolean startPlaybackWithFocus() {
        boolean alreadyForeground = inForeground;
        if (!ensureForeground()) return false;
        if (requestPlaybackAudioFocus()) return true;
        if (!alreadyForeground) leaveForeground();
        return false;
    }

    private boolean ensureForeground() {
        if (inForeground) return true;
        try {
            startForeground(MEDIA_NOTIFICATION_ID, buildForegroundNotification());
            inForeground = true;
            lastNotificationKey = null;
            return true;
        } catch (IllegalStateException e) {
            // Android may deny a background promotion after the client allowlist expires.
            Log.w(TAG, "Android denied foreground playback", e);
            return false;
        }
    }

    private void leaveForeground() {
        if (!inForeground) return;
        stopForeground(STOP_FOREGROUND_DETACH);
        inForeground = false;
        updateForegroundNotification();
    }

    private void logControllerRoute(String command) {
        String caller = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? mediaSession.getCurrentControllerInfo().getPackageName() : "unknown";
        logMediaRoute(command + " caller=" + caller);
    }

    private void logMediaRoute(String event) {
        if (audioManager == null) return;
        String policyOutput = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            ? describeOutputs(audioManager.getAudioDevicesForAttributes(MEDIA_AUDIO).toArray(new AudioDeviceInfo[0])).toString()
            : "unavailable";
        Log.i(TAG, event + " mediaPolicyOutput=" + policyOutput
            + " availableOutputs=" + describeOutputs(audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS))
            + " audioMode=" + audioManager.getMode());
    }

    private static List<String> describeOutputs(AudioDeviceInfo[] devices) {
        List<String> outputs = new ArrayList<>();
        for (AudioDeviceInfo device : devices) {
            if (device.isSink()) outputs.add(device.getId() + "/type=" + device.getType());
        }
        return outputs;
    }

    private void updateForegroundNotification() {
        if (notificationManager == null) return;
        boolean visible = currentPlaying || currentPaused || currentPreparing;
        List<Object> key = Arrays.asList(visible, inForeground, currentTitle, displaySource(), currentPlaying || currentPreparing);
        if (key.equals(lastNotificationKey)) return;
        lastNotificationKey = key;
        if (visible) notificationManager.notify(MEDIA_NOTIFICATION_ID, buildForegroundNotification());
        else notificationManager.cancel(MEDIA_NOTIFICATION_ID);
    }

    private Notification buildForegroundNotification() {
        Intent activityIntent = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag();
        PendingIntent contentIntent = PendingIntent.getActivity(this, 31, activityIntent, flags);
        PendingIntent previous = servicePendingIntent(AndroidMediaContract.ACTION_MEDIA_PREVIOUS, 41);
        boolean activePlayback = currentPlaying || currentPreparing;
        PendingIntent playPause = servicePendingIntent(activePlayback ? AndroidMediaContract.ACTION_MEDIA_PAUSE : AndroidMediaContract.ACTION_MEDIA_PLAY, 42);
        PendingIntent next = servicePendingIntent(AndroidMediaContract.ACTION_MEDIA_NEXT, 43);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, MEDIA_CHANNEL_ID)
            : new Notification.Builder(this);
        return builder
            .setSmallIcon(R.drawable.ic_stat_vgmplay)
            .setContentTitle(currentTitle == null || currentTitle.isEmpty() ? "VGMPlay-JS" : currentTitle)
            .setContentText(displaySource())
            .setContentIntent(contentIntent)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(activePlayback || currentPreparing)
            .setShowWhen(false)
            .addAction(android.R.drawable.ic_media_previous, "Previous", previous)
            .addAction(activePlayback ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play, activePlayback ? "Pause" : "Play", playPause)
            .addAction(android.R.drawable.ic_media_next, "Next", next)
            .setStyle(new Notification.MediaStyle().setMediaSession(mediaSession == null ? null : mediaSession.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
            .build();
    }

    private String displaySource() {
        if (currentPreparing) {
            return currentPrepareText == null || currentPrepareText.isEmpty() ? "Preparing..." : currentPrepareText;
        }
        return currentSource == null ? "" : currentSource;
    }

    private String prepareTextFor(String nativePath, String archivePath) {
        String next = archiveIdentity(nativePath, archivePath);
        if (!next.isEmpty() && next.equals(preparedArchiveIdentity)) return "Preparing audio...";
        return (archivePath != null && !archivePath.isEmpty()) ? "Preparing archive..." : "Preparing...";
    }

    private String archiveIdentity(String nativePath, String archivePath) {
        String base = nativePath == null ? "" : nativePath;
        if (base.isEmpty()) return "";
        return base;
    }

    private String stageToMessage(String stage) {
        if ("resolvingTrack".equals(stage)) return "Resolving track...";
        if ("preparingArchive".equals(stage)) return "Preparing archive...";
        if ("preparingAudio".equals(stage)) return "Preparing audio...";
        if ("startingAudio".equals(stage)) return "Starting playback...";
        if ("ready".equals(stage)) return "Ready - press Play";
        return "Preparing...";
    }

    private PendingIntent servicePendingIntent(String action, int requestCode) {
        Intent intent = new Intent(this, VGMPlayMediaBrowserService.class);
        intent.setAction(action);
        return PendingIntent.getService(this, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        handlePlayerIntent(intent);
        return START_STICKY;
    }

    private boolean requestPlaybackAudioFocus() {
        if (audioManager == null) return false;
        int result;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(MEDIA_AUDIO)
                    .setAcceptsDelayedFocusGain(false)
                    .setOnAudioFocusChangeListener(focusListener, mainHandler)
                    .build();
            }
            result = audioManager.requestAudioFocus(audioFocusRequest);
        } else {
            result = audioManager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
        logMediaRoute("audio focus request result=" + result);
        return result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    private void abandonPlaybackAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) audioManager.abandonAudioFocusRequest(audioFocusRequest);
        else audioManager.abandonAudioFocus(focusListener);
    }

    private PlaybackState.CustomAction customAction(String action, String label, boolean active, int icon) {
        Bundle extras = new Bundle();
        extras.putBoolean("active", active);
        extras.putInt("state", active ? 1 : 0);
        return new PlaybackState.CustomAction.Builder(
            action,
            label,
            icon
        ).setExtras(extras).build();
    }

    private int loopActionIcon(int mode) {
        if (mode == 1) return R.drawable.ic_auto_loop_one;
        if (mode == 2) return R.drawable.ic_auto_loop_all;
        return R.drawable.ic_auto_loop_off;
    }

    private int randomActionIcon(int mode) {
        return mode == 0 ? R.drawable.ic_auto_random_off : R.drawable.ic_auto_random_on;
    }

    private void updatePlaybackQueue(JSONObject payload) {
        org.json.JSONArray items = payload.optJSONArray("items");
        if (items == null) return;
        List<PlaybackQueue.Track> tracks = new ArrayList<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            tracks.add(new PlaybackQueue.Track(item.optString("nativePath"), item.optString("archivePath"),
                item.optString("suffix"), item.optString("group"), item.optString("title"), item.optString("source"), item.optString("artUri"), item.optBoolean("unindexedArchive")));
        }
        playbackQueue.replace(tracks);
        syncCurrentQueue();
        updateSessionState();
    }

    private void syncCurrentQueue() {
        if (mediaSession == null) return;
        PlaybackQueue.Track active = playbackQueue.current(currentNativePath, currentArchivePath, currentArchiveTrackPathSuffix);
        if (active != null && active.unindexedArchive) active = null;
        currentQueueItemId = active == null ? MediaSession.QueueItem.UNKNOWN_ID : active.id;
        currentMediaId = active == null ? "" : "queue:" + active.id;
        List<PlaybackQueue.Track> visible = showQueueGames
            ? playbackQueue.sessionGames(active) : playbackQueue.sessionItems(active);
        if (showQueueGames) {
            currentQueueItemId = MediaSession.QueueItem.UNKNOWN_ID;
            if (active != null) {
                for (PlaybackQueue.Track game : visible) {
                    if (game.group.equals(active.group)) {
                        currentQueueItemId = game.id;
                        break;
                    }
                }
            }
        }
        if (publishedQueueGames == showQueueGames && PlaybackQueue.sameSessionItems(publishedQueue, visible)) return;
        publishedQueue = visible;
        publishedQueueGames = showQueueGames;
        List<MediaSession.QueueItem> items = new ArrayList<>();
        if (!visible.isEmpty()) {
            MediaDescription switchView = new MediaDescription.Builder()
                .setMediaId("queue:" + QUEUE_VIEW_SWITCH_ID)
                .setTitle(getString(showQueueGames ? R.string.car_show_tracks : R.string.car_browse_games))
                .build();
            items.add(new MediaSession.QueueItem(switchView, QUEUE_VIEW_SWITCH_ID));
        }
        for (PlaybackQueue.Track track : visible) {
            String title = showQueueGames && !track.unindexedArchive && !track.source.isEmpty() ? track.source : track.title;
            MediaDescription.Builder description = new MediaDescription.Builder()
                .setMediaId("queue:" + track.id).setTitle(title).setSubtitle(showQueueGames ? track.title : track.source);
            items.add(new MediaSession.QueueItem(description.build(), track.id));
        }
        mediaSession.setQueueTitle(getString(showQueueGames ? R.string.car_browse_games : R.string.car_show_tracks));
        mediaSession.setQueue(items.isEmpty() ? null : items);
    }

    private void selectSessionQueueItem(long id) {
        if (id == QUEUE_VIEW_SWITCH_ID && !publishedQueue.isEmpty()) {
            showQueueGames = !showQueueGames;
            syncCurrentQueue();
            updateSessionState();
            return;
        }
        if (showQueueGames) {
            for (PlaybackQueue.Track game : publishedQueue) {
                if (game.id == id) {
                    showQueueGames = false;
                    syncCurrentQueue();
                    updateSessionState();
                    playQueueTrack(game);
                    return;
                }
            }
            return;
        }
        playQueueTrack(playbackQueue.find(id));
    }

    private void playQueueTrack(PlaybackQueue.Track track) {
        if (track == null) return; // Ignore stale IDs from a controller's old snapshot.
        if (continueCurrentTrack(track.nativePath, track.archivePath, track.suffix)) return;
        if (!startPlaybackWithFocus()) return;
        currentTitle = track.title;
        currentSource = track.source;
        currentArtUri = track.artUri;
        currentPositionMs = 0;
        currentDurationMs = 0;
        playNativePath(track.nativePath, track.title, track.archivePath, track.suffix, 0, track.unindexedArchive);
    }

    private PlaybackQueue.Track adjacentGameTrack(int direction) {
        PlaybackQueue.Track current = playbackQueue.current(currentNativePath, currentArchivePath, currentArchiveTrackPathSuffix);
        return playbackQueue.adjacentGroup(current, direction);
    }

    private void playAdjacent(int direction) {
        if (direction > 0 && currentRandomMode != 0) { playbackEngine.sendAction("next"); return; }
        PlaybackQueue.Track current = playbackQueue.current(currentNativePath, currentArchivePath, currentArchiveTrackPathSuffix);
        PlaybackQueue.Track next = playbackQueue.adjacent(current, direction);
        if (next != null) playQueueTrack(next);
    }

    private void handleAudioFocusChange(int change) {
        logMediaRoute("audio focus changed=" + change);
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT
            || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            resumeOnFocusGain = change != AudioManager.AUDIOFOCUS_LOSS && (currentPlaying || resuming || currentPreparing);
            pausePlayback();
        } else if (change == AudioManager.AUDIOFOCUS_GAIN && resumeOnFocusGain) {
            resumeOnFocusGain = false;
            if (engineLoaded && playbackEngine != null) {
                resuming = true;
                playbackEngine.sendAction("play");
            } else playCurrentResolved();
        }
    }

    private AndroidLibraryCatalog.Entry findCurrentEntry() {
        ensureCatalogFresh();
        for (AndroidLibraryCatalog.Entry entry : byId.values()) {
            if (entryMatchesCurrent(entry)) return entry;
        }
        return null;
    }

    private boolean entryMatchesCurrent(AndroidLibraryCatalog.Entry entry) {
        if (entry == null || !entry.playable) return false;
        if (!currentNativePath.equals(entry.nativePath)) return false;
        if (currentArchivePath != null && !currentArchivePath.isEmpty()) {
            return currentArchivePath.equals(entry.archivePath)
                && (currentArchiveTrackPathSuffix == null || currentArchiveTrackPathSuffix.isEmpty() || currentArchiveTrackPathSuffix.equals(entry.archiveTrackPathSuffix));
        }
        return currentArchiveTrackPathSuffix == null || currentArchiveTrackPathSuffix.isEmpty() || currentArchiveTrackPathSuffix.equals(entry.archiveTrackPathSuffix);
    }

    private Bitmap bitmapForEntry(AndroidLibraryCatalog.Entry entry) {
        Bitmap art = bitmapForUri(entry == null ? "" : entry.artUri);
        return art == null ? fallbackArt : art;
    }

    private Bitmap bitmapForUri(String artUri) {
        if (artUri == null || artUri.isEmpty()) return null;
        Uri uri = Uri.parse(artUri);
        if (!"vgmplay".equals(uri.getScheme())) return null;
        String imagePath = decodeVgmplayImagePath(uri);
        Bitmap cached = bitmapCache.get(imagePath);
        if (cached != null) return cached;
        File file = new File(getFilesDir(), "archive-images/" + sanitizeImageKey(imagePath));
        if (!file.isFile()) return null;
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(file.getAbsolutePath(), options);
        int largestSide = Math.max(options.outWidth, options.outHeight);
        if (largestSide <= 0) return null;
        options.inJustDecodeBounds = false;
        options.inSampleSize = 1;
        while (largestSide / options.inSampleSize > ART_MAX_SIZE) options.inSampleSize *= 2;
        Bitmap bitmap = BitmapFactory.decodeFile(file.getAbsolutePath(), options);
        if (bitmap != null) bitmapCache.put(imagePath, bitmap);
        return bitmap;
    }

    private String decodeVgmplayImagePath(Uri uri) {
        String imagePath = uri == null ? "" : uri.getSchemeSpecificPart();
        if (imagePath == null) imagePath = "";
        if (imagePath.startsWith("//")) imagePath = imagePath.substring(2);
        int query = imagePath.indexOf('?');
        if (query >= 0) imagePath = imagePath.substring(0, query);
        int fragment = imagePath.indexOf('#');
        if (fragment >= 0) imagePath = imagePath.substring(0, fragment);
        return Uri.decode(imagePath);
    }

    private String sanitizeImageKey(String value) {
        String key = value == null ? "image" : value.replaceAll("[^A-Za-z0-9._-]", "_");
        return key.length() > 180 ? key.substring(key.length() - 180) : key;
    }

    private void loadCurrentState() {
        if (prefs == null) return;
        currentTitle = prefs.getString("mediaTitle", currentTitle);
        currentSource = prefs.getString("mediaSource", currentSource);
        currentNativePath = prefs.getString("mediaNativePath", "");
        currentArtUri = prefs.getString("mediaArtUri", "");
        currentArchivePath = prefs.getString("mediaArchivePath", "");
        currentArchiveTrackPathSuffix = prefs.getString("mediaArchiveTrackPathSuffix", "");
        currentDurationMs = prefs.getLong("mediaDurationMs", 0);
        currentPositionMs = prefs.getLong("mediaPositionMs", 0);
        currentLoopMode = prefs.getInt("mediaLoopMode", 0);
        currentRandomMode = prefs.getInt("mediaRandomMode", 0);
        currentLoopLabel = prefs.getString("mediaLoopLabel", "Loop: Off");
        currentRandomLabel = prefs.getString("mediaRandomLabel", "Random: Off");
        currentParentId = prefs.getString("mediaParentId", "");
        currentPlaying = false;
        currentPaused = currentNativePath != null && !currentNativePath.isEmpty();
    }

    private void saveCurrentState() {
        if (prefs == null) return;
        prefs.edit()
            .putString("mediaTitle", currentTitle == null ? "VGMPlay-JS" : currentTitle)
            .putString("mediaSource", currentSource == null ? "" : currentSource)
            .putString("mediaNativePath", currentNativePath == null ? "" : currentNativePath)
            .putString("mediaArtUri", currentArtUri == null ? "" : currentArtUri)
            .putString("mediaArchivePath", currentArchivePath == null ? "" : currentArchivePath)
            .putString("mediaArchiveTrackPathSuffix", currentArchiveTrackPathSuffix == null ? "" : currentArchiveTrackPathSuffix)
            .putLong("mediaDurationMs", Math.max(0, currentDurationMs))
            .putLong("mediaPositionMs", Math.max(0, currentPositionMs))
            .putInt("mediaLoopMode", currentLoopMode)
            .putInt("mediaRandomMode", currentRandomMode)
            .putString("mediaLoopLabel", currentLoopLabel == null ? "Loop: Off" : currentLoopLabel)
            .putString("mediaRandomLabel", currentRandomLabel == null ? "Random: Off" : currentRandomLabel)
            .putString("mediaErrorMessage", currentErrorMessage == null ? "" : currentErrorMessage)
            .putString("mediaParentId", currentParentId == null ? "" : currentParentId)
            .putBoolean("mediaPlaying", currentPlaying)
            .putBoolean("mediaPaused", currentPaused)
            .apply();
    }

    private static int immutableFlag() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }
}
