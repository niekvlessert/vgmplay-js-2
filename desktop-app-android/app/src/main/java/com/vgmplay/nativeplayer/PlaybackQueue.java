package com.vgmplay.nativeplayer;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Session-owned queue. IDs survive reordering and never alias a removed track. */
final class PlaybackQueue {
    static final class Track {
        final String nativePath, archivePath, suffix, group, title, source, artUri;
        final boolean unindexedArchive;
        long id;
        Track(String nativePath, String archivePath, String suffix, String group, String title, String source, String artUri) {
            this(nativePath, archivePath, suffix, group, title, source, artUri, false);
        }
        Track(String nativePath, String archivePath, String suffix, String group, String title, String source, String artUri, boolean unindexedArchive) {
            this.unindexedArchive = unindexedArchive;
            this.nativePath = nativePath; this.archivePath = archivePath; this.suffix = suffix; this.group = group;
            this.title = title; this.source = source; this.artUri = artUri;
        }
        String key() { return key(nativePath, archivePath, suffix); }
        static String key(String path, String archive, String suffix) {
            return path.length() + ":" + path + archive.length() + ":" + archive + suffix.length() + ":" + suffix;
        }
    }
    private final Map<String, Long> ids = new HashMap<>();
    private final LinkedHashMap<String, Track> tracks = new LinkedHashMap<>();
    private final List<Track> groupStarts = new ArrayList<>();
    private final Map<String, Track> nextGroupTracks = new HashMap<>();
    private final Map<String, Track> previousGroupTracks = new HashMap<>();
    private long nextId = 1;
    void replace(List<Track> snapshot) {
        tracks.clear();
        Map<String, Track> firstTracks = new LinkedHashMap<>();
        for (Track track : snapshot) {
            if (track.nativePath.isEmpty() || tracks.containsKey(track.key())) continue;
            Long id = ids.get(track.key());
            if (id == null) { id = nextId++; ids.put(track.key(), id); }
            track.id = id;
            tracks.put(track.key(), track);
            firstTracks.putIfAbsent(track.group, track);
        }
        groupStarts.clear();
        groupStarts.addAll(firstTracks.values());
        nextGroupTracks.clear();
        previousGroupTracks.clear();
        if (firstTracks.size() > 1) {
            List<Track> groups = groupStarts;
            for (int i = 0; i < groups.size(); i++) {
                String group = groups.get(i).group;
                nextGroupTracks.put(group, groups.get((i + 1) % groups.size()));
                previousGroupTracks.put(group, groups.get(Math.floorMod(i - 1, groups.size())));
            }
        }
    }
    List<Track> items() {
        List<Track> items = new ArrayList<>();
        for (Track track : tracks.values()) if (!track.unindexedArchive) items.add(track);
        return items;
    }
    List<Track> sessionItems(Track active) {
        List<Track> items = new ArrayList<>();
        if (active == null || active.unindexedArchive) return items;
        for (Track track : tracks.values()) {
            if (active.group.equals(track.group)) items.add(track);
        }
        // Keep large groups within a reasonable MediaSession queue size.
        if (items.size() <= 100) return items;
        int start = Math.max(0, Math.min(items.indexOf(active) - 50, items.size() - 100));
        return new ArrayList<>(items.subList(start, start + 100));
    }

    List<Track> sessionGames(Track active) {
        if (groupStarts.size() <= 99) return new ArrayList<>(groupStarts);
        int selected = 0;
        if (active != null) {
            for (int i = 0; i < groupStarts.size(); i++) {
                if (groupStarts.get(i).group.equals(active.group)) {
                    selected = i;
                    break;
                }
            }
        }
        int start = Math.max(0, Math.min(selected - 49, groupStarts.size() - 99));
        return new ArrayList<>(groupStarts.subList(start, start + 99));
    }

    static boolean sameSessionItems(List<Track> left, List<Track> right) {
        if (left.size() != right.size()) return false;
        for (int i = 0; i < left.size(); i++) {
            Track a = left.get(i);
            Track b = right.get(i);
            if (a.id != b.id || !a.title.equals(b.title) || !a.source.equals(b.source)) return false;
        }
        return true;
    }

    Track find(long id) {
        for (Track track : tracks.values()) if (track.id == id && !track.unindexedArchive) return track;
        return null;
    }
    Track current(String path, String archive, String suffix) { return tracks.get(Track.key(path, archive, suffix)); }
    Track adjacentGroup(Track current, int direction) {
        Map<String, Track> destinations = direction < 0 ? previousGroupTracks : nextGroupTracks;
        return current == null ? null : destinations.get(current.group);
    }

    Track adjacent(Track current, int direction) {
        List<Track> list = items();
        if (list.isEmpty()) return null;
        int index = current == null ? -1 : list.indexOf(current);
        if (index < 0) return direction < 0 ? list.get(list.size() - 1) : list.get(0);
        return list.get((index + (direction < 0 ? -1 : 1) + list.size()) % list.size());
    }
}
