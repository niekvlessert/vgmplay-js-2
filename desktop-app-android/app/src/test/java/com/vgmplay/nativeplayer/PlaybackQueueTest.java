package com.vgmplay.nativeplayer;

import org.junit.Test;
import java.util.Arrays;
import java.util.Collections;
import static org.junit.Assert.*;

public class PlaybackQueueTest {
    private PlaybackQueue.Track track(String path, String archive, String suffix) {
        return new PlaybackQueue.Track(path, archive, suffix, "folder", path, "", "");
    }

    @Test public void controllerIdsSurviveReorderingAndMetadataRefresh() {
        PlaybackQueue q = new PlaybackQueue();
        PlaybackQueue.Track a = track("a", "", ""), b = track("b", "", "");
        q.replace(Arrays.asList(a, b));
        long id = a.id;
        PlaybackQueue.Track updated = track("a", "", "");
        q.replace(Arrays.asList(b, updated));
        assertSame(updated, q.find(id));
        assertSame(updated, q.adjacent(b, 1));
        assertSame(b, q.adjacent(updated, 1));
        assertSame(updated, q.adjacent(b, -1));
    }

    @Test public void archiveMembersAndSubtracksHaveDistinctSelectableIds() {
        PlaybackQueue q = new PlaybackQueue();
        PlaybackQueue.Track a = track("pack.zip", "game.nsf", "|track=1");
        PlaybackQueue.Track b = track("pack.zip", "game.nsf", "|track=2");
        PlaybackQueue.Track c = track("pack.zip", "other.nsf", "|track=1");
        q.replace(Arrays.asList(a, b, c, track("pack.zip", "game.nsf", "|track=1")));
        assertEquals(3, q.items().size());
        assertNotEquals(a.id, b.id);
        assertNotEquals(a.id, c.id);
        assertSame(b, q.current("pack.zip", "game.nsf", "|track=2"));
        assertSame(c, q.find(c.id));
    }

    @Test public void nowPlayingListStaysInItsFolderWhenAnArchiveIsIndexed() {
        PlaybackQueue q = new PlaybackQueue();
        PlaybackQueue.Track direct = track("2nd_reality.s3m", "", "");
        q.replace(Collections.singletonList(direct));
        java.util.List<PlaybackQueue.Track> initial = q.sessionItems(direct);
        PlaybackQueue.Track member = new PlaybackQueue.Track("game.zip", "track.vgm", "", "game", "Track", "Album", "");
        PlaybackQueue.Track refreshedDirect = track("2nd_reality.s3m", "", "");
        q.replace(Arrays.asList(refreshedDirect, member));
        assertTrue(PlaybackQueue.sameSessionItems(initial, q.sessionItems(refreshedDirect)));
        assertEquals(Collections.singletonList(member), q.sessionItems(member));
        assertSame(member, q.adjacent(refreshedDirect, 1));
    }

    @Test public void gameNavigationStartsFirstTrackOfAdjacentGroupAndWraps() {
        PlaybackQueue q = new PlaybackQueue();
        PlaybackQueue.Track intro = track("intro", "", "");
        PlaybackQueue.Track boss = track("boss", "", "");
        PlaybackQueue.Track a = new PlaybackQueue.Track("pack.zip", "a.vgm", "", "game-a", "A", "", "");
        PlaybackQueue.Track b = new PlaybackQueue.Track("pack.zip", "b.vgm", "", "game-b", "B", "", "");
        PlaybackQueue.Track finale = new PlaybackQueue.Track("pack.zip", "finale.vgm", "", "game-b", "Finale", "", "");
        q.replace(Arrays.asList(intro, boss, a, b, finale));
        assertSame(a, q.adjacentGroup(intro, 1));
        assertSame(a, q.adjacentGroup(boss, 1));
        assertSame(b, q.adjacentGroup(a, 1));
        assertSame(intro, q.adjacentGroup(finale, 1));
        assertSame(b, q.adjacentGroup(intro, -1));
        assertSame(b, q.adjacentGroup(boss, -1));
        assertSame(a, q.adjacentGroup(finale, -1));
        assertNull(q.adjacentGroup(null, 1));
        assertNull(q.adjacentGroup(null, -1));

        q.replace(Arrays.asList(intro, boss));
        assertNull(q.adjacentGroup(boss, 1));
        assertNull(q.adjacentGroup(boss, -1));
    }

    @Test public void unindexedArchiveIsOnlyReachableThroughGameNavigation() {
        PlaybackQueue q = new PlaybackQueue();
        PlaybackQueue.Track song = track("intro", "", "");
        PlaybackQueue.Track archive = new PlaybackQueue.Track("pack.zip", "", "", "pack", "Pack", "", "", true);
        q.replace(Arrays.asList(song, archive));

        assertSame(archive, q.adjacentGroup(song, 1));
        assertSame(archive, q.adjacentGroup(song, -1));
        assertSame(song, q.adjacent(song, 1));
        assertNull(q.find(archive.id));
        assertTrue(q.sessionItems(archive).isEmpty());

        PlaybackQueue.Track first = new PlaybackQueue.Track("pack.zip", "first.vgm", "", "pack", "First", "", "");
        q.replace(Arrays.asList(song, first));
        assertSame(first, q.adjacentGroup(song, 1));
        assertSame(first, q.find(first.id));
    }

    @Test public void staleControllerSelectionNeverPlaysAnotherTrack() {
        PlaybackQueue q = new PlaybackQueue();
        PlaybackQueue.Track a = track("a", "", "");
        q.replace(Collections.singletonList(a));
        long staleId = a.id;
        PlaybackQueue.Track b = track("b", "", "");
        q.replace(Collections.singletonList(b));
        assertNull(q.find(staleId));
        assertNotEquals(staleId, b.id);
        assertSame(b, q.adjacent(null, -1));
        q.replace(Collections.emptyList());
        assertNull(q.adjacent(null, 1));
        assertNull(q.find(b.id));
    }
}
