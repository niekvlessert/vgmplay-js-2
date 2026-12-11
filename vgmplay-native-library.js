(function () {
  'use strict';

  const PAGE_SIZE = 10;
  // KSS indexing changes do not alter the archive-cache schema. Keep the
  // existing cache version so native artwork and large-library indexes remain
  // usable after an update.
  const ARCHIVE_META_VERSION = 4;
  const ARCHIVE_META_COMPATIBLE_VERSIONS = new Set([4, 6]);
  const TRACK_META_VERSION = 2;
  const ARCHIVE_EXTS = new Set(['zip', '7z', 'rar', 'rsn', 'vgmz', 'vgmdz', 'vgmpack', 'vigamup']);
  const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp']);
  const DEFAULT_CONFIG = { showUnsupported: false, showFilenames: false, imageOverview: true, volume: 80, libraryWidth: 440, sortByTypeFirst: false, sortArchiveContents: false, mixNativeLibraries: false, noBadgeColors: false, lightTheme: false };
  const LIBRARY_MIN_WIDTH = 440;
  const BADGE_CLASS = {
    SPC: 'badge-spc',
    VGM: 'badge-vgm',
    VGZ: 'badge-vgz',
    SSF: 'badge-ssf',
    MINISSF: 'badge-ssf',
    DSF: 'badge-psf',
    MINIDSF: 'badge-psf',
    USF: 'badge-ssf',
    MINIUSF: 'badge-ssf',
    PSF: 'badge-psf',
    MINIPSF: 'badge-psf',
    NSF: 'badge-nsf',
    NSFE: 'badge-nsf',
    GBS: 'badge-gbs',
    HES: 'badge-hes',
    KSS: 'badge-kss',
    KSSX: 'badge-kss',
    KSCC: 'badge-kss',
    SID: 'badge-kss',
    PSID: 'badge-kss',
    RSID: 'badge-kss',
    HOOT: 'badge-kss',
    MIDI: 'badge-midi',
    MID: 'badge-midi',
    MOD: 'badge-mod',
    S3M: 'badge-s3m',
    XM: 'badge-xm',
    IT: 'badge-it',
    MPTM: 'badge-mptm',
    STM: 'badge-mod',
    MTM: 'badge-mod',
    '669': 'badge-mod',
    AMF: 'badge-mod',
    DMF: 'badge-mod',
    FAR: 'badge-mod',
    IMF: 'badge-mod',
    MED: 'badge-mod',
    OKT: 'badge-mod',
    PTM: 'badge-mod',
    ULT: 'badge-mod',
    UMX: 'badge-mod',
    AT9: 'badge-at9',
    AT3: 'badge-at9',
    ADX: 'badge-adx',
    HCA: 'badge-hca',
    WEM: 'badge-wem',
    BFSTM: 'badge-nintendo',
    BRSTM: 'badge-nintendo',
    BCSTM: 'badge-nintendo',
    RSN: 'badge-rsn',
    ZIP: 'badge-zip',
    '7Z': 'badge-zip',
    RAR: 'badge-zip',
    VGMPACK: 'badge-pack',
    VGMZ: 'badge-vgz',
    VGMDZ: 'badge-vgz',
    FLAC: 'badge-flac',
    APE: 'badge-ape',
    MBM: 'badge-mbm',
    MGS: 'badge-kss',
    MWM: 'badge-mbm',
    LMP: 'badge-pack',
    TXTP: 'badge-zip',
    MP4: 'badge-nintendo',
    VIGAMUP: 'badge-pack'
  };
  const FORMAT_INFO = {
    SPC: { content: 'SNES SPC dump', backend: 'SPC700' },
    NSF: { content: 'NES music container', backend: 'Game Music Emu', multiTrack: true },
    NSFE: { content: 'NES music container', backend: 'Game Music Emu', multiTrack: true },
    GBS: { content: 'Game Boy music container', backend: 'Game Music Emu', multiTrack: true },
    HES: { content: 'PC Engine music container', backend: 'Game Music Emu', multiTrack: true },
    KSS: { content: 'MSX/SMS music container', backend: 'KSS', multiTrack: true },
    KSSX: { content: 'MSX/SMS music container', backend: 'KSS', multiTrack: true },
    KSCC: { content: 'MSX/SMS music container', backend: 'KSS', multiTrack: true },
    SID: { content: 'Commodore 64 SID music', backend: 'libsidplayfp', multiTrack: true },
    PSID: { content: 'Commodore 64 SID music', backend: 'libsidplayfp', multiTrack: true },
    RSID: { content: 'Commodore 64 SID music', backend: 'libsidplayfp', multiTrack: true },
    HOOT: { content: 'Hoot replay pack', backend: 'libhoot', multiTrack: true },
    VGM: { content: 'VGM command stream', backend: 'libvgm' },
    VGZ: { content: 'Compressed VGM command stream', backend: 'libvgm' },
    PSF: { content: 'PlayStation sequenced music', backend: 'Highly Experimental' },
    SSF: { content: 'Saturn sequenced music', backend: 'ssfplay' },
    MINISSF: { content: 'Saturn sequenced music', backend: 'ssfplay' },
    DSF: { content: 'Dreamcast sequenced music', backend: 'Highly Theoretical' },
    MINIDSF: { content: 'Dreamcast sequenced music', backend: 'Highly Theoretical' },
    MIDI: { content: 'MIDI sequence', backend: 'MIDI synthesizer' },
    MBM: { content: 'MSX MoonBlaster module', backend: 'KSS' },
    MGS: { content: 'MSX music sequence', backend: 'KSS' },
    FLAC: { content: 'FLAC audio stream', backend: 'Native decoder' },
    APE: { content: 'Monkey audio stream', backend: 'Monkey audio decoder' },
    MOD: { content: 'Tracker module', backend: 'OpenMPT' },
    S3M: { content: 'Tracker module', backend: 'OpenMPT' },
    XM: { content: 'Tracker module', backend: 'OpenMPT' },
    IT: { content: 'Tracker module', backend: 'OpenMPT' },
    MPTM: { content: 'Tracker module', backend: 'OpenMPT' },
    STM: { content: 'Tracker module', backend: 'OpenMPT' },
    MTM: { content: 'Tracker module', backend: 'OpenMPT' },
    '669': { content: 'Tracker module', backend: 'OpenMPT' },
    AMF: { content: 'Tracker module', backend: 'OpenMPT' },
    DMF: { content: 'Tracker module', backend: 'OpenMPT' },
    FAR: { content: 'Tracker module', backend: 'OpenMPT' },
    IMF: { content: 'Tracker module', backend: 'OpenMPT' },
    MED: { content: 'Tracker module', backend: 'OpenMPT' },
    OKT: { content: 'Tracker module', backend: 'OpenMPT' },
    PTM: { content: 'Tracker module', backend: 'OpenMPT' },
    ULT: { content: 'Tracker module', backend: 'OpenMPT' },
    UMX: { content: 'Tracker module', backend: 'OpenMPT' },
    AT9: { content: 'Vita ATRAC9 stream', backend: 'vgmstream' },
    AT3: { content: 'ATRAC3 stream', backend: 'vgmstream' },
    ADX: { content: 'CRI ADX stream', backend: 'vgmstream' },
    HCA: { content: 'CRI HCA stream', backend: 'vgmstream' },
    WEM: { content: 'Wwise stream', backend: 'vgmstream' },
    BFSTM: { content: 'Nintendo streamed audio', backend: 'vgmstream' },
    BRSTM: { content: 'Nintendo streamed audio', backend: 'vgmstream' },
    BCSTM: { content: 'Nintendo streamed audio', backend: 'vgmstream' },
    MWM: { content: 'MSX Moonsound module', backend: 'MoonSound' },
    LMP: { content: 'Doom music', backend: 'MusDoom' },
    TXTP: { content: 'Text playlist', backend: 'Playlist' },
    MP4: { content: 'MPEG-4 audio', backend: 'Native decoder' },
    VIGAMUP: { content: 'VGM pack archive', backend: 'Archive reader' },
    ZIP: { content: 'Archive container', backend: 'Archive reader' },
    RSN: { content: 'SPC archive container', backend: 'Archive reader' },
    VGMPACK: { content: 'Sample pack archive', backend: 'Archive reader' }
  };
  const TRACKER_FORMATS = new Set(['MOD', 'S3M', 'XM', 'IT', 'MPTM', 'STM', 'MTM', '669', 'AMF', 'DMF', 'FAR', 'IMF', 'MED', 'OKT', 'PTM', 'ULT', 'UMX']);

  function extOf(name) {
    const clean = String(name || '').split('?')[0].split('#')[0];
    const dot = clean.lastIndexOf('.');
    return dot >= 0 ? clean.substring(dot + 1).toLowerCase() : '';
  }

  function baseName(name) {
    return String(name || '').split(/[\\/]/).pop() || name || '';
  }

  function formatOf(item) {
    const ext = extOf(item.relativePath || item.name || item.url);
    if (ext === 'mid' || ext === 'midi' || ext === 'rmi') return 'MIDI';
    if (ext === 'vgmpack') return 'VGMPACK';
    if (ext === 'vigamup') return 'VIGAMUP';
    return ext ? ext.toUpperCase() : '';
  }

  function isArchive(item) {
    return item.kind === 'archive' || ARCHIVE_EXTS.has(extOf(item.relativePath || item.name || item.url));
  }

  // The WASM build omits FFmpeg, so MP4 archive members cannot be played.
  function isUnsupportedArchiveMember(path) {
    return extOf(path) === 'mp4';
  }

  function isArchiveEntry(entry) {
    return entry && (entry.type === 'archive' || entry.type === 'pack');
  }

  function isUnsupported(item) {
    return item.kind === 'unsupported';
  }

  function isImage(item) {
    return item.kind === 'image' || IMAGE_EXTS.has(extOf(item.relativePath || item.name || item.url));
  }

  function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value == null ? '' : String(value);
    return div.innerHTML;
  }

  function dirname(path) {
    const normalized = String(path || '').replace(/[\\]+/g, '/').replace(/\/+$/g, '');
    const index = normalized.lastIndexOf('/');
    if (index < 0) return '';
    if (index === 0) return normalized.startsWith('/') ? '/' : '';
    return normalized.substring(0, index);
  }

  function parentPath(path) {
    const dir = dirname(path);
    return dir || 'root';
  }

  function makeId(path) {
    return 'entry:' + String(path || 'root').replace(/[^a-zA-Z0-9_-]+/g, ':');
  }

  function loadInitialConfig() {
    const fromNative = window.VGMPLAY_NATIVE_CONFIG;
    if (fromNative && typeof fromNative === 'object' && Object.keys(fromNative).length) return fromNative;
    try {
      const local = JSON.parse(localStorage.getItem('vgmplayNativeConfig') || 'null');
      if (local && typeof local === 'object') return local;
    } catch (e) {}
    return {};
  }

  function loadInitialLastTrack() {
    const fromNative = window.VGMPLAY_NATIVE_LAST_TRACK;
    if (fromNative && typeof fromNative === 'object' && Object.keys(fromNative).length) return fromNative;
    try {
      const local = JSON.parse(localStorage.getItem('vgmplayNativeLastTrack') || 'null');
      if (local && typeof local === 'object') return local;
    } catch (e) {}
    return {};
  }

  class NativeLibraryApp {
    constructor(player) {
      this.player = player;
      this.entries = [];
      this.byId = new Map();
      this.children = new Map();
      this.pageOffsets = {};
      this.selectedId = null;
      this.hoverTimer = null;
      this.searchQuery = '';
      this.matchedIds = null;
      this.playingEntry = null;
      this.progressTimer = null;
      this.fakeProgress = 0;
      this.rootName = 'Music Library';
      this.rootUrl = '';
      this.config = { ...DEFAULT_CONFIG, ...loadInitialConfig() };
      this.lastTrackState = loadInitialLastTrack();
      this.lastTrackRestored = false;
      this.archiveMetaCache = this.loadArchiveMetaCache();
      this.trackMetaCache = this.loadTrackMetaCache();
      this.firstRunAutoScanPending = !!window.VGMPLAY_NATIVE_FIRST_RUN && !this.config.firstRunIncludedArchiveScanDone;
      this.infoMode = 'help';
      this.activeMobileTab = 'library';
      this.homeRomsLoaded = false;
      this._loadingTrack = false;
      this._playSequence = 0;
      this._nativeCatalogSequence = 0;
      this.maxResidentArchives = 2;
      this.residentArchiveIds = [];
      this.nativeStepTimeoutMs = 15000;
      this.mount();
    }

    mount() {
      document.body.classList.add('vgmplayNativeMode');
      this.root = document.createElement('div');
      this.root.className = 'native-app';
      this.root.innerHTML = `
        <div class="native-topbar">
          <div class="native-brand">VGMPlay-JS</div>
          <div class="native-path" data-role="path">No folder selected</div>
          <div class="native-spacer"></div>
          <button class="native-topbar-btn" data-role="open-folder" title="Add a folder without replacing your existing folders" hidden>+ Add music folder</button>
          <button class="native-topbar-btn" data-role="scan-archives" title="Scan unindexed archives" disabled>Scan Archives</button>
          <button class="native-settings-btn" data-role="settings" title="Settings">Settings</button>
          <div class="native-settings-popover" data-role="settings-popover" hidden>
            <button class="native-settings-close" data-role="settings-close" type="button" title="Close settings">x</button>
            <label><input type="checkbox" data-role="show-unsupported" /> Show unsupported files</label>
            <label><input type="checkbox" data-role="show-filenames" /> Show real filenames</label>
            <label><input type="checkbox" data-role="image-overview" /> Show image overview</label>
            <label><input type="checkbox" data-role="mix-native-libraries" /> Mix library folders</label>
            <label><input type="checkbox" data-role="sort-by-type" /> Sort by type first</label>
            <label><input type="checkbox" data-role="sort-archive-contents" /> Sort archive contents alphabetically</label>
            <label><input type="checkbox" data-role="no-badge-colors" /> Disable type colors</label>
            <label><input type="checkbox" data-role="light-theme" /> Light theme</label>
            <button class="native-settings-action" data-role="force-audio-focus" type="button" hidden>Force Android audio focus</button>
            <div class="native-settings-section native-build-info" data-role="build-info" hidden></div>
            <div class="native-settings-section" data-role="native-library-settings" hidden>
              <div class="native-settings-section-title">Music folders</div>
              <label><input type="checkbox" data-role="show-included-music" /> Show included music</label>
              <button class="native-settings-danger" data-role="delete-included-music" type="button">Remove included music from library</button>
              <div class="native-settings-note" data-role="included-music-note"></div>
              <div class="native-settings-dir-list" data-role="native-dir-list"></div>
            </div>
          </div>
          <input class="native-search" data-role="search" placeholder="Filter tracks, formats, chips..." />
        </div>
        <div class="native-mobile-tabs" data-role="mobile-tabs">
          <button data-mobile-tab="library" type="button">Library</button>
          <button data-mobile-tab="info" type="button">Info</button>
          <button data-mobile-tab="player" type="button">Player</button>
        </div>
        <div class="native-main">
          <div class="native-library">
            <div class="native-panel-title">Library</div>
            <div class="native-tree" data-role="tree"></div>
          </div>
          <div class="native-resizer" data-role="library-resizer" title="Resize library"></div>
          <div class="native-info" data-role="info"></div>
          <div class="native-mobile-player-panel" data-role="mobile-player-panel">
            <div class="native-mobile-player-card">
              <div class="native-section-title">Now Playing</div>
              <div class="native-mobile-now-title" data-role="mobile-now-title">No track selected</div>
              <div class="native-mobile-now-source" data-role="mobile-now-source"></div>
              <div class="native-mobile-now-status" data-role="mobile-now-status">Idle</div>
              <div class="native-mobile-player-actions">
                <button data-role="mobile-bass" type="button">Bass</button>
                <button data-role="mobile-reverb" type="button">Reverb</button>
                <button data-role="mobile-random" type="button">Random</button>
                <button data-role="mobile-loop" type="button">Loop</button>
              </div>
              <label class="native-mobile-volume-row">Volume <input data-role="mobile-volume" type="range" min="0" max="100" value="80" /></label>
            </div>
          </div>
        </div>
        <div class="native-player">
          <button data-role="prev" title="Previous">|<</button>
          <button data-role="play" title="Play/Pause">▶</button>
          <button data-role="stop" title="Stop">■</button>
          <button data-role="next" title="Next">>|</button>
          <span class="native-player-sep"></span>
          <button data-role="bass" title="Bass Boost (B)">B</button>
          <button data-role="reverb" title="Reverb (V)">V</button>
          <button data-role="random" title="Random (R)">R</button>
          <button data-role="loop" title="Loop (L)">L</button>
          <div class="native-now">
            <div class="native-now-title" data-role="now-title">No track selected</div>
            <div class="native-now-source" data-role="now-source"></div>
          </div>
          <span class="native-time" data-role="time-current">0:00</span>
          <div class="native-progress"><div class="native-progress-fill" data-role="progress"></div></div>
          <span class="native-time" data-role="time-total">0:00</span>
          <input class="native-volume" data-role="volume" type="range" min="0" max="100" value="80" />
          <span class="native-time" data-role="status">Idle</span>
        </div>`;
      document.body.appendChild(this.root);
      this.root.addEventListener('contextmenu', (e) => e.preventDefault());
      this.root.addEventListener('pointerdown', () => this.primeAudioEngine(), { capture: true });
      this.treeEl = this.root.querySelector('[data-role="tree"]');
      this.infoEl = this.root.querySelector('[data-role="info"]');
      this.libraryEl = this.root.querySelector('.native-library');
      this.libraryResizerEl = this.root.querySelector('[data-role="library-resizer"]');
      this.pathEl = this.root.querySelector('[data-role="path"]');
      this.searchEl = this.root.querySelector('[data-role="search"]');
      this.nowTitleEl = this.root.querySelector('[data-role="now-title"]');
      this.nowSourceEl = this.root.querySelector('[data-role="now-source"]');
      this.statusEl = this.root.querySelector('[data-role="status"]');
      this.playBtn = this.root.querySelector('[data-role="play"]');
      this.stopBtn = this.root.querySelector('[data-role="stop"]');
      this.timeCurrentEl = this.root.querySelector('[data-role="time-current"]');
      this.timeTotalEl = this.root.querySelector('[data-role="time-total"]');
      this.progressEl = this.root.querySelector('[data-role="progress"]');
      this.progressTrackEl = this.root.querySelector('.native-progress');
      this.volumeEl = this.root.querySelector('[data-role="volume"]');
      this.prevBtn = this.root.querySelector('[data-role="prev"]');
      this.nextBtn = this.root.querySelector('[data-role="next"]');
      this.bassBtn = this.root.querySelector('[data-role="bass"]');
      this.reverbBtn = this.root.querySelector('[data-role="reverb"]');
      this.randomBtn = this.root.querySelector('[data-role="random"]');
      this.loopBtn = this.root.querySelector('[data-role="loop"]');
      this.openFolderBtn = this.root.querySelector('[data-role="open-folder"]');
      this.scanArchivesBtn = this.root.querySelector('[data-role="scan-archives"]');
      this.settingsBtn = this.root.querySelector('[data-role="settings"]');
      this.settingsPopover = this.root.querySelector('[data-role="settings-popover"]');
      this.settingsCloseBtn = this.root.querySelector('[data-role="settings-close"]');
      this.forceAudioFocusBtn = this.root.querySelector('[data-role="force-audio-focus"]');
      this.buildInfoEl = this.root.querySelector('[data-role="build-info"]');
      this.mobileTabsEl = this.root.querySelector('[data-role="mobile-tabs"]');
      this.mobileTabButtons = Array.from(this.root.querySelectorAll('[data-mobile-tab]'));
      this.mobileNowTitleEl = this.root.querySelector('[data-role="mobile-now-title"]');
      this.mobileNowSourceEl = this.root.querySelector('[data-role="mobile-now-source"]');
      this.mobileNowStatusEl = this.root.querySelector('[data-role="mobile-now-status"]');
      this.mobileBassBtn = this.root.querySelector('[data-role="mobile-bass"]');
      this.mobileReverbBtn = this.root.querySelector('[data-role="mobile-reverb"]');
      this.mobileRandomBtn = this.root.querySelector('[data-role="mobile-random"]');
      this.mobileLoopBtn = this.root.querySelector('[data-role="mobile-loop"]');
      this.mobileVolumeEl = this.root.querySelector('[data-role="mobile-volume"]');
      this.nativeLibrarySettingsEl = this.root.querySelector('[data-role="native-library-settings"]');
      this.showIncludedMusicEl = this.root.querySelector('[data-role="show-included-music"]');
      this.deleteIncludedMusicBtn = this.root.querySelector('[data-role="delete-included-music"]');
      this.includedMusicNoteEl = this.root.querySelector('[data-role="included-music-note"]');
      this.nativeDirListEl = this.root.querySelector('[data-role="native-dir-list"]');
      this.showUnsupportedEl = this.root.querySelector('[data-role="show-unsupported"]');
      this.showFilenamesEl = this.root.querySelector('[data-role="show-filenames"]');
      this.imageOverviewEl = this.root.querySelector('[data-role="image-overview"]');
      this.mixNativeLibrariesEl = this.root.querySelector('[data-role="mix-native-libraries"]');
      this.sortByTypeEl = this.root.querySelector('[data-role="sort-by-type"]');
      this.sortArchiveContentsEl = this.root.querySelector('[data-role="sort-archive-contents"]');
      this.noBadgeColorsEl = this.root.querySelector('[data-role="no-badge-colors"]');
      this.lightThemeEl = this.root.querySelector('[data-role="light-theme"]');
      this.config = { ...DEFAULT_CONFIG, ...loadInitialConfig() };
      this.nativeLibrarySettings = window.VGMPLAY_NATIVE_LIBRARY_SETTINGS || null;
      this.buildInfo = window.VGMPLAY_NATIVE_BUILD_INFO || null;
      this.showUnsupportedEl.checked = !!this.config.showUnsupported;
      this.showFilenamesEl.checked = !!this.config.showFilenames;
      this.imageOverviewEl.checked = this.config.imageOverview !== false;
      this.mixNativeLibrariesEl.checked = !!this.config.mixNativeLibraries;
      this.sortByTypeEl.checked = !!this.config.sortByTypeFirst;
      this.sortArchiveContentsEl.checked = !!this.config.sortArchiveContents;
      this.noBadgeColorsEl.checked = !!this.config.noBadgeColors;
      this.lightThemeEl.checked = !!this.config.lightTheme;
      this.setMobileTab(this.activeMobileTab);
      this.renderBuildInfo();
      this.renderNativeLibrarySettings();
      if (this.config.noBadgeColors) {
        document.body.classList.add('no-badge-colors');
      }
      if (this.config.lightTheme) {
        document.body.classList.add('light-theme');
      }
      this.applyLibraryWidth(this.config.libraryWidth);
      this.setupLibraryResizer();
      this.searchEl.addEventListener('input', () => this.setSearch(this.searchEl.value));
      this.treeEl.addEventListener('mouseleave', () => {
        clearTimeout(this.hoverTimer);
        setTimeout(() => this.restorePlayingInfo(), 80);
      });
      this.settingsBtn.addEventListener('click', () => {
        this.settingsPopover.hidden = !this.settingsPopover.hidden;
      });
      if (this.settingsCloseBtn) {
        this.settingsCloseBtn.addEventListener('click', () => {
          this.settingsPopover.hidden = true;
        });
      }
      if (this.openFolderBtn) {
        const canOpenFolder = !!(window.VGMPLAY_ANDROID_PLAYER && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeOpenFolder);
        this.openFolderBtn.hidden = !canOpenFolder;
        this.openFolderBtn.addEventListener('click', () => {
          if (!canOpenFolder) return;
          window.webkit.messageHandlers.nativeOpenFolder.postMessage({});
        });
      }
      if (this.forceAudioFocusBtn) {
        const canForceAudioFocus = !!(window.VGMPLAY_ANDROID_PLAYER && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeForceAudioFocus);
        this.forceAudioFocusBtn.hidden = !canForceAudioFocus;
        this.forceAudioFocusBtn.addEventListener('click', () => {
          if (!canForceAudioFocus) return;
          this.statusEl.textContent = 'Refreshing audio route';
          window.webkit.messageHandlers.nativeForceAudioFocus.postMessage({});
          this.ensureAndroidAudioOutput();
        });
      }
      if (this.scanArchivesBtn) {
        this.scanArchivesBtn.addEventListener('click', () => {
          if (this._scanningArchives) {
            this.cancelScanAllArchives();
          } else {
            this.scanAllArchives();
          }
        });
      }
      this.showUnsupportedEl.addEventListener('change', () => {
        this.config.showUnsupported = !!this.showUnsupportedEl.checked;
        this.saveConfig();
        this.renderTree();
      });
      this.showFilenamesEl.addEventListener('change', () => {
        this.config.showFilenames = !!this.showFilenamesEl.checked;
        this.saveConfig();
        this.renderTree();
      });
      this.imageOverviewEl.addEventListener('change', () => {
        this.config.imageOverview = !!this.imageOverviewEl.checked;
        this.saveConfig();
        if (this.config.imageOverview) this.showImageOverview();
        else this.restorePlayingInfo();
      });
      this.mixNativeLibrariesEl.addEventListener('change', () => {
        this.config.mixNativeLibraries = !!this.mixNativeLibrariesEl.checked;
        this.saveConfig();
        this.rebuildCurrentIndex();
      });
      this.sortByTypeEl.addEventListener('change', () => {
        this.config.sortByTypeFirst = !!this.sortByTypeEl.checked;
        this.saveConfig();
        this.renderTree();
      });
      this.sortArchiveContentsEl.addEventListener('change', () => {
        this.config.sortArchiveContents = !!this.sortArchiveContentsEl.checked;
        this.saveConfig();
        this.renderTree();
      });
      this.noBadgeColorsEl.addEventListener('change', () => {
        this.config.noBadgeColors = !!this.noBadgeColorsEl.checked;
        this.saveConfig();
        document.body.classList.toggle('no-badge-colors', this.config.noBadgeColors);
      });
      this.lightThemeEl.addEventListener('change', () => {
        this.config.lightTheme = !!this.lightThemeEl.checked;
        this.saveConfig();
        document.body.classList.toggle('light-theme', this.config.lightTheme);
      });
      this.playBtn.addEventListener('click', () => this.togglePlay());
      this.stopBtn.addEventListener('click', () => this.stop());
      if (this.prevBtn) this.prevBtn.addEventListener('click', () => this.prevTrack());
      if (this.nextBtn) this.nextBtn.addEventListener('click', () => this.nextTrack());
      if (this.bassBtn) this.bassBtn.addEventListener('click', () => this.toggleBass());
      if (this.reverbBtn) this.reverbBtn.addEventListener('click', () => this.toggleReverb());
      if (this.randomBtn) this.randomBtn.addEventListener('click', () => this.toggleRandom());
      if (this.loopBtn) this.loopBtn.addEventListener('click', () => this.toggleLoop());
      if (this.volumeEl) {
        this.volumeEl.value = this.config.volume != null ? this.config.volume : 80;
        this.volumeEl.addEventListener('input', () => {
          const vol = Number(this.volumeEl.value) || 0;
          this.config.volume = vol;
          if (this.mobileVolumeEl) this.mobileVolumeEl.value = String(vol);
          this.applyVolume();
          this.saveConfig();
        });
        this.applyVolume();
      }
      if (this.mobileVolumeEl) {
        this.mobileVolumeEl.value = this.config.volume != null ? this.config.volume : 80;
        this.mobileVolumeEl.addEventListener('input', () => {
          const vol = Number(this.mobileVolumeEl.value) || 0;
          this.config.volume = vol;
          if (this.volumeEl) this.volumeEl.value = String(vol);
          this.applyVolume();
          this.saveConfig();
        });
      }
      this.mobileTabButtons.forEach((button) => {
        button.addEventListener('click', () => this.setMobileTab(button.dataset.mobileTab || 'library'));
      });
      if (this.mobileBassBtn) this.mobileBassBtn.addEventListener('click', () => this.toggleBass());
      if (this.mobileReverbBtn) this.mobileReverbBtn.addEventListener('click', () => this.toggleReverb());
      if (this.mobileRandomBtn) this.mobileRandomBtn.addEventListener('click', () => this.toggleRandom());
      if (this.mobileLoopBtn) this.mobileLoopBtn.addEventListener('click', () => this.toggleLoop());
      if (this.showIncludedMusicEl) {
        this.showIncludedMusicEl.addEventListener('change', () => {
          this.sendNativeLibraryCommand({
            command: 'setIncludedVisible',
            visible: !!this.showIncludedMusicEl.checked
          });
        });
      }
      if (this.deleteIncludedMusicBtn) {
        this.deleteIncludedMusicBtn.addEventListener('click', () => {
          if (!window.confirm('Remove the included music from VGMPlay-JS and clear its cached metadata? The bundled files are not deleted from disk.')) return;
          this.sendNativeLibraryCommand({ command: 'deleteIncludedMusic' });
        });
      }
      if (this.progressTrackEl) {
        this.progressTrackEl.addEventListener('click', (e) => {
          if (!this.player || !this.player.canSeek || !this.player.canSeek()) return;
          const rect = this.progressTrackEl.getBoundingClientRect();
          if (rect.width <= 0) return;
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const targetSec = ratio * this.player.getSeekDuration();
          this.seekTo(targetSec);
        });
      }
      document.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (this.settingsPopover && !this.settingsPopover.hidden) {
            this.settingsPopover.hidden = true;
            return;
          }
          if (this.config.imageOverview !== false && this.infoMode !== 'overview') {
            this.showImageOverview();
          } else {
            this.collapseAll();
            this.selectedId = null;
            this.renderTree();
            this.treeEl.scrollTop = 0;
            if (this.config.imageOverview !== false) this.showImageOverview();
            else this.showHelp();
          }
          return;
        }
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.togglePlay();
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.prevTrack();
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'n' || e.key === 'N') {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.nextTrack();
          return;
        }
      }, true);
      this._syncPlayStateInterval = setInterval(() => this.syncPlayState(), 500);
      this._persistCurrentTrackOnUnload = () => {
        const entry = this.playingEntry || (this.selectedId && this.byId.get(this.selectedId));
        if (entry && entry.playable) this.saveLastTrackState(entry);
      };
      window.addEventListener('pagehide', this._persistCurrentTrackOnUnload);
      window.addEventListener('beforeunload', this._persistCurrentTrackOnUnload);
      if (this.config.imageOverview !== false) this.showImageOverview();
      else this.showHelp();
    }

    loadIndex(items, options = {}) {
      this.rootName = options.rootName || 'Music Library';
      this.rootUrl = options.rootUrl || options.rootPath || '';
      this.rawNativeItems = Array.isArray(items) ? items : [];
      this.rawNativeOptions = { ...options };
      if (options.librarySettings) this.updateNativeLibrarySettings(options.librarySettings);
      if (!window.VGMPLAY_ANDROID_PLAYER) this.pathEl.textContent = this.rootUrl || this.rootName;
      this.pageOffsets = {};
      this.selectedId = null;
      this.clearResidentArchiveCache();
      this.buildEntries(this.rawNativeItems);
      this.pruneArchiveMetaCache();
      this.renderTree();
      if (!this.restoreLastTrackSelection()) {
        if (this.config.imageOverview !== false) this.showImageOverview();
        else this.showHelp();
      }
      this.maybeRunFirstStartupIncludedArchiveScan();
    }

    rebuildCurrentIndex() {
      const items = Array.isArray(this.rawNativeItems) ? this.rawNativeItems : [];
      this.pageOffsets = {};
      this.selectedId = null;
      this.clearResidentArchiveCache();
      this.buildEntries(items);
      this.pruneArchiveMetaCache();
      this.renderTree();
      if (!this.restoreLastTrackSelection()) {
        if (this.config.imageOverview !== false) this.showImageOverview();
        else this.showHelp();
      }
      this.maybeRunFirstStartupIncludedArchiveScan();
    }

    maybeRunFirstStartupIncludedArchiveScan() {
      if (!this.firstRunAutoScanPending || this._firstRunAutoScanStarted) return;
      const includedArchives = this.pendingArchiveScans().filter(entry => this.isIncludedMusicEntry(entry));
      if (!includedArchives.length) return;
      this._firstRunAutoScanStarted = true;
      const android = !!window.VGMPLAY_ANDROID_PLAYER;
      // The service may receive a MediaController play request immediately after
      // library publication. Do not lock out that request with a first-run scan.
      setTimeout(() => {
        if (android && (this._nativeAutoRequestToken || this._loadingTrack || (this.player && this.player.isVGMPlaying))) {
          this._firstRunAutoScanStarted = false;
          return; // Keep the pending scan for a later idle startup.
        }
        this.firstRunAutoScanPending = false;
        this.config.firstRunIncludedArchiveScanDone = true;
        this.saveConfig();
        this.scanAllArchives({
          force: true,
          archives: includedArchives,
          workerCount: android ? 1 : undefined,
          reason: 'firstRunIncluded'
        });
      }, android ? 15000 : 250);
    }

    isIncludedMusicEntry(entry) {
      const path = String((entry && (entry.treePath || entry.path)) || '');
      return path === 'Included Music' || path.startsWith('Included Music/');
    }

    treePathForItem(item) {
      const rel = item && (item.relativePath || item.name || baseName(item.url));
      const clean = String(rel || '').replace(/^[\\/]+|[\\/]+$/g, '');
      if (!this.config.mixNativeLibraries || this.rootUrl !== 'native://libraries') return clean;
      const slash = clean.search(/[\\/]/);
      return slash >= 0 ? clean.substring(slash + 1) : clean;
    }

    pruneArchiveMetaCache() {
      const cache = this.archiveMetaCache;
      if (!cache || !cache.quick || !cache.packsBySha) return;
      const root = this.rootUrl || this.rootName || '';
      const currentKeys = new Set();
      for (const entry of this.entries) {
        if (isArchiveEntry(entry)) currentKeys.add(this.archiveQuickKey(entry));
      }
      let changed = false;
      for (const key of Object.keys(cache.quick)) {
        if (root && key.startsWith(root + '|') && !currentKeys.has(key)) {
          delete cache.quick[key];
          changed = true;
        }
      }
      const referenced = new Set(Object.values(cache.quick).filter(Boolean));
      for (const sha of Object.keys(cache.packsBySha)) {
        if (!referenced.has(sha)) {
          delete cache.packsBySha[sha];
          changed = true;
        }
      }
      if (changed) this.saveArchiveMetaCache({ immediate: true });
    }

    buildEntries(items) {
      const entries = [{
        id: 'root',
        parentId: null,
        type: 'folder',
        name: this.rootName,
        expanded: true,
        metadata: { status: 'Indexed', items: items.length }
      }];
      const folderIds = new Map([['', 'root']]);
      const sidecarImages = new Map();

      for (const item of items) {
        if (!item || !item.url || !isImage(item)) continue;
        const rel = this.treePathForItem(item);
        const key = this.sidecarKey(rel || item.relativePath || item.name || baseName(item.url));
        if (!sidecarImages.has(key)) sidecarImages.set(key, item);
      }

      const ensureFolder = (folderPath) => {
        const clean = String(folderPath || '').replace(/^[\\/]+|[\\/]+$/g, '');
        if (!clean) return 'root';
        if (folderIds.has(clean)) return folderIds.get(clean);
        const parts = clean.split(/[\\/]+/);
        const name = parts[parts.length - 1];
        const parent = ensureFolder(parts.slice(0, -1).join('/'));
        const id = makeId('folder:' + clean);
        folderIds.set(clean, id);
        entries.push({
          id,
          parentId: parent,
          type: 'folder',
          name,
          expanded: false,
          metadata: { status: 'Indexed' },
          path: clean
        });
        return id;
      };

      for (const item of items) {
        if (!item || !item.url || (isImage(item) && !isUnsupported(item))) continue;
        const rel = this.treePathForItem(item);
        const identityRel = item.relativePath || rel || item.name || baseName(item.url);
        const format = formatOf(item);
        const archive = isArchive(item);
        const unsupported = isUnsupported(item);
        const type = unsupported ? 'unsupported' : (archive ? (format === 'VGMPACK' ? 'pack' : 'archive') : 'track');
        const parent = ensureFolder(parentPath(rel) === 'root' ? '' : parentPath(rel));
        const sizeBytes = item.sizeBytes || 0;
        const sidecar = archive ? this.findSidecarImage(sidecarImages, rel) : null;
        const metadata = {
          title: baseName(rel).replace(/\.[^.]+$/, ''),
          format,
          status: unsupported ? 'Unsupported, opens with default app' : (archive ? 'Indexed, not extracted' : 'Playable'),
          content: (FORMAT_INFO[format] && FORMAT_INFO[format].content) || (unsupported ? 'Unsupported file' : 'Playable audio file'),
          backend: (FORMAT_INFO[format] && FORMAT_INFO[format].backend) || '',
          coverUrl: (item.coverUrl || (sidecar && sidecar.url) || ''),
          compressedSize: archive && sizeBytes ? this.formatSize(sizeBytes) : '',
          container: archive ? '' : dirname(rel),
          estimatedMemory: sizeBytes ? this.formatSize(sizeBytes) : ''
        };
        entries.push({
          id: makeId(`${identityRel}|${item.url || ''}`),
          parentId: parent,
          type,
          name: item.name || baseName(rel),
          format: unsupported ? '' : format,
          playable: !archive && !unsupported,
          inspectable: !unsupported,
          pendingExpandable: !archive && !unsupported && !!(FORMAT_INFO[format] && FORMAT_INFO[format].multiTrack),
          expanded: false,
          metadata,
          warnings: this.warningsFor(item, format),
          item,
          path: identityRel,
          treePath: rel
        });
      }

      this.entries = entries;
      this.byId = new Map(entries.map((entry) => [entry.id, entry]));
      this.children = new Map();
      for (const entry of entries) {
        if (!entry.parentId) continue;
        if (!this.children.has(entry.parentId)) this.children.set(entry.parentId, []);
        this.children.get(entry.parentId).push(entry);
      }
      for (const list of this.children.values()) {
        list.sort((a, b) => {
          const rank = { folder: 0, archive: 1, pack: 1, archiveGame: 2, archiveTrack: 3, trackPart: 3, track: 4, unsupported: 5 };
          return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) || (rank[a.type] - rank[b.type]);
        });
      }
      for (const entry of Array.from(entries)) {
        if (isArchiveEntry(entry)) this.applyCachedArchivePreview(entry);
        else if (entry.playable) this.applyCachedTrackPreview(entry);
      }
      this.recomputeAggregateDurations();
    }

    warningsFor(item, format) {
      const warnings = [];
      const size = item.sizeBytes || 0;
      if ((format === 'VGM' || format === 'VGZ') && size > 1024 * 1024) {
        warnings.push('Large VGM may exceed original target memory.');
      }
      if (isArchive(item) && size > 1024 * 1024 * 1024) {
        warnings.push('Large archive over 1 GB. Extraction should be confirmed.');
      }
      return warnings;
    }

    setSearch(query) {
      this.searchQuery = String(query || '').toLowerCase().trim();
      if (!this.searchQuery) {
        this.matchedIds = null;
      } else {
        this.matchedIds = new Set();
        for (const entry of this.entries) {
          if (this.matches(entry, this.searchQuery)) {
            let cur = entry;
            while (cur) {
              this.matchedIds.add(cur.id);
              cur = cur.parentId ? this.byId.get(cur.parentId) : null;
            }
          }
        }
      }
      this.renderTree();
    }

    matches(entry, query) {
      const m = entry.metadata || {};
      const hay = [entry.name, entry.format, entry.type, m.title, m.format, m.status, m.content, m.backend, m.container, m.game, m.chip, m.estimatedMemory, ...(entry.warnings || [])]
        .filter(Boolean).join(' ').toLowerCase();
      return hay.includes(query);
    }

    renderTree() {
      this.updateArchiveScanButton();
      this.sendAndroidPlaybackQueue();
      this.treeEl.innerHTML = '';
      this.renderChildren('root', 0, this.treeEl);
      if (!this.treeEl.children.length) {
        const empty = document.createElement('div');
        empty.className = 'native-help';
        empty.textContent = this.entries.length ? 'No matching entries.' : window.VGMPLAY_ANDROID_PLAYER ? 'Tap Add music folder and select the folder containing your music.' : 'Choose File > Open Folder to load a local library.';
        this.treeEl.appendChild(empty);
      }
    }

    setMobileTab(tab) {
      const next = ['library', 'info', 'player'].includes(tab) ? tab : 'library';
      this.activeMobileTab = next;
      if (this.root) this.root.dataset.mobileTab = next;
      if (this.mobileTabButtons) {
        this.mobileTabButtons.forEach((button) => {
          const active = button.dataset.mobileTab === next;
          button.classList.toggle('active', active);
          button.setAttribute('aria-selected', active ? 'true' : 'false');
        });
      }
      this.syncMobilePlayerPanel();
    }

    isPhoneLayout() {
      return !!(window.matchMedia && window.matchMedia('(max-width: 720px)').matches);
    }

    maybeShowInfoTab(entry) {
      if (!this.isPhoneLayout() || !entry) return;
      if (!entry.playable && !this.hasChildren(entry)) this.setMobileTab('info');
    }

    syncMobilePlayerPanel() {
      if (this.mobileNowTitleEl && this.nowTitleEl) this.mobileNowTitleEl.textContent = this.nowTitleEl.textContent || 'No track selected';
      if (this.mobileNowSourceEl && this.nowSourceEl) this.mobileNowSourceEl.textContent = this.nowSourceEl.textContent || '';
      if (this.mobileNowStatusEl && this.statusEl) this.mobileNowStatusEl.textContent = this.statusEl.textContent || 'Idle';
    }

    androidPlaybackQueueItems() {
      return this.playableEntries({ includeSearch: false, includeUnindexedArchives: true }).filter(entry => entry.item && entry.item.nativePath).map(entry => ({
        nativePath: entry.item.nativePath,
        archivePath: entry.archivePath || '',
        suffix: entry.archiveTrackPathSuffix || this.trackPathSuffixFor(entry) || '',
        group: entry.playable ? (entry.parentId || 'root') : entry.id,
        unindexedArchive: !entry.playable,
        title: this.displayNameFor(entry),
        source: this.mediaSourceFor(entry),
        artUri: entry.metadata && entry.metadata.coverUrl || ''
      }));
    }

    sendAndroidPlaybackQueue() {
      const bridge = window.VGMPLAY_ANDROID_PLAYER && window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativePlaybackQueue;
      if (!bridge) return;
      const items = this.androidPlaybackQueueItems();
      const key = JSON.stringify(items);
      if (key === this._lastAndroidPlaybackQueue) return;
      this._lastAndroidPlaybackQueue = key;
      bridge.postMessage({ items });
    }

    sendNativeMediaState({ force = false, stopped = false, requestToken = 0, userTransport = false } = {}) {
      if (!window.VGMPLAY_ANDROID_PLAYER || !window.webkit || !window.webkit.messageHandlers || !window.webkit.messageHandlers.nativeMediaState) return;
      const p = this.player;
      const entry = this.playingEntry;
      if (!entry && !force) return;
      const title = entry ? this.displayNameFor(entry) : 'VGMPlay-JS';
      const source = entry ? this.mediaSourceFor(entry) : '';
      const probablyAudible = this.isNativeAudioProbablyActive();
      const playing = probablyAudible;
      const paused = !!(entry && p && !this._manualStopRequested && p.isVGMPlaying && p.isPlaybackPaused);
      const reallyStopped = !!stopped || !entry || this._manualStopRequested;
      if (!playing && !paused && !reallyStopped && !force) return;
      const positionSeconds = entry ? this.currentPlaybackSeconds() : 0;
      const payload = {
        title,
        source,
        nativePath: entry && entry.item ? (entry.item.nativePath || '') : '',
        archivePath: entry ? (entry.archivePath || '') : '',
        archiveTrackPathSuffix: entry ? (entry.archiveTrackPathSuffix || this.trackPathSuffixFor(entry) || '') : '',
        artUri: entry && entry.metadata ? (entry.metadata.coverUrl || '') : '',
        playing,
        underrun: playing && !!p?.outputUnderrun,
        paused,
        stopped: reallyStopped && !playing && !paused,
        durationMs: p && p.trackLengthSeconds ? Math.round(p.trackLengthSeconds * 1000) : 0,
        positionMs: Math.round(positionSeconds * 1000),
        canSeek: !!(p && p.canSeek && p.canSeek()),
        loopMode: p ? (Number(p.loopMode) || 0) : 0,
        randomMode: p ? (Number(p.randomMode) || 0) : 0,
        loopLabel: p && Number(p.loopMode) === 1 ? 'Loop ON: Track' : (p && Number(p.loopMode) === 2 ? 'Loop ON: All' : 'Loop: Off'),
        randomLabel: p && Number(p.randomMode) === 2 ? 'Random ON: All' : (p && Number(p.randomMode) === 1 ? 'Random ON: Game' : 'Random: Off'),
        errorMessage: this._nativeMediaErrorMessage || '',
        requestToken: Number(requestToken || this._nativePlayingRequestToken || 0),
        userTransport
      };
      this.sendAndroidPlaybackQueue();
      const key = JSON.stringify(payload);
      if (!force && key === this._lastNativeMediaStateKey) return;
      this._lastNativeMediaStateKey = key;
      window.webkit.messageHandlers.nativeMediaState.postMessage(payload);
    }

    sendNativePrepareState(stage, message = '', requestToken = 0, entry = null) {
      if (!window.VGMPLAY_ANDROID_PLAYER || !window.webkit || !window.webkit.messageHandlers || !window.webkit.messageHandlers.nativeMediaPrepareState) return;
      const token = Number(requestToken || 0);
      if (!token && stage !== 'localSelection') return;
      const target = entry || this.playingEntry || (this.selectedId && this.byId.get(this.selectedId)) || null;
      window.webkit.messageHandlers.nativeMediaPrepareState.postMessage({
        stage: stage || 'preparing',
        message: message || '',
        title: target ? this.displayNameFor(target) : 'VGMPlay-JS',
        source: target ? this.mediaSourceFor(target) : '',
        nativePath: target && target.item ? (target.item.nativePath || '') : '',
        archivePath: target ? (target.archivePath || '') : '',
        archiveTrackPathSuffix: target ? (target.archiveTrackPathSuffix || this.trackPathSuffixFor(target) || '') : '',
        artUri: target && target.metadata ? (target.metadata.coverUrl || '') : '',
        requestToken: token
      });
    }

    scheduleNativePrepareState(stage, message = '', requestToken = 0, entry = null, sequence = 0, delayMs = 1200) {
      if (!requestToken) return;
      if (this._nativePrepareTimer) clearTimeout(this._nativePrepareTimer);
      this._nativePrepareTimer = setTimeout(() => {
        this._nativePrepareTimer = null;
        if (sequence && this._playSequence !== sequence) return;
        this.sendNativePrepareState(stage, message, requestToken, entry);
      }, Math.max(0, delayMs || 0));
    }

    clearScheduledNativePrepareState() {
      if (!this._nativePrepareTimer) return;
      clearTimeout(this._nativePrepareTimer);
      this._nativePrepareTimer = null;
    }

    nativePlaybackStepTimeout(entry, requestToken) {
      if (requestToken && entry && entry.archiveParentId) return 150000;
      if (requestToken && isArchiveEntry(entry)) return 150000;
      return this.nativeStepTimeoutMs;
    }

    isNativeAudioProbablyActive() {
      const p = this.player;
      if (!this.playingEntry || !p || this._manualStopRequested || this._loadingTrack || p.isPlaybackPaused) return false;
      if (p.isVGMPlaying) return true;
      const contextRunning = !!(p.context && p.context.state === 'running');
      const workletActive = !!p.generatingAudio;
      return contextRunning && workletActive;
    }

    currentPlaybackSeconds() {
      const p = this.player;
      if (!p) return 0;
      if (p.getPlaybackSample && p.sampleRate) return p.getPlaybackSample() / p.sampleRate;
      if (p.context && p.isVGMPlaying && !p.isPlaybackPaused && Number.isFinite(p.playbackStartTime)) {
        const elapsed = p.context.currentTime - p.playbackStartTime;
        return Math.max(0, (p.startSample && p.sampleRate ? p.startSample / p.sampleRate : 0) + elapsed);
      }
      if (p.sampleRate && Number.isFinite(p.visualSamplePosition)) return Math.max(0, p.visualSamplePosition / p.sampleRate);
      return Math.max(0, this.fakeProgress || 0);
    }

    mediaSourceFor(entry) {
      if (!entry) return '';
      const m = entry.metadata || {};
      if (m.game && !this.isFormatLabel(m.game)) return m.game;
      if (entry.archiveParentId && this.byId.has(entry.archiveParentId)) {
        return this.displayNameFor(this.byId.get(entry.archiveParentId));
      }
      const parent = entry.parentId ? this.byId.get(entry.parentId) : null;
      if (parent && parent.parentId !== 'root') return this.displayNameFor(parent);
      return '';
    }

    updateNativeLibrarySettings(settings) {
      this.nativeLibrarySettings = settings || null;
      if (window.VGMPLAY_ANDROID_PLAYER && this.pathEl) {
        const enabled = (settings?.dirs || []).filter(dir => dir.enabled && dir.readable);
        const names = enabled.map(dir => dir.name || 'Music');
        this.pathEl.textContent = names.length ? 'Music folders: ' + names.join(', ') : 'No personal music folders added';
        this.pathEl.title = this.pathEl.textContent;
      }
      this.renderNativeLibrarySettings();
    }

    renderBuildInfo() {
      if (!this.buildInfoEl) return;
      const info = this.buildInfo;
      this.buildInfoEl.hidden = !info;
      if (!info) return;
      const versionParts = [];
      if (info.versionName) versionParts.push(info.versionName);
      if (info.versionCode) versionParts.push('(' + info.versionCode + ')');
      const platform = info.platform || 'Native';
      const version = versionParts.join(' ') || 'unknown version';
      const buildTime = info.buildTime || 'unknown time';
      this.buildInfoEl.innerHTML = `
        <div class="native-settings-section-title">Build</div>
        <div class="native-settings-note">${escapeHtml(platform)} ${escapeHtml(version)}</div>
        <div class="native-settings-note">Built ${escapeHtml(buildTime)}</div>
      `;
    }

    renderNativeLibrarySettings() {
      const settings = this.nativeLibrarySettings;
      if (!this.nativeLibrarySettingsEl) return;
      const hasSettings = !!settings;
      this.nativeLibrarySettingsEl.hidden = !hasSettings;
      if (!hasSettings) return;

      const controlsEnabled = !!settings.includedControlsEnabled && !settings.includedDeleted && !!settings.includedAvailable;
      if (this.showIncludedMusicEl) {
        this.showIncludedMusicEl.checked = !!settings.includedVisible && !settings.includedDeleted;
        this.showIncludedMusicEl.disabled = !controlsEnabled;
      }
      if (this.deleteIncludedMusicBtn) this.deleteIncludedMusicBtn.disabled = !controlsEnabled;
      if (this.includedMusicNoteEl) {
        if (!settings.hasPersonalMusic) {
          this.includedMusicNoteEl.textContent = 'Select a readable personal folder with music before changing included music.';
        } else if (settings.includedDeleted) {
          this.includedMusicNoteEl.textContent = 'Included music has been removed from the library.';
        } else {
          this.includedMusicNoteEl.textContent = '';
        }
      }
      this.renderNativeDirectoryList(settings.dirs || []);
    }

    renderNativeDirectoryList(dirs) {
      if (!this.nativeDirListEl) return;
      if (!dirs.length) {
        this.nativeDirListEl.innerHTML = '<div class="native-settings-note">No personal folders added. Tap Add music folder above to add one or more.</div>';
        return;
      }
      this.nativeDirListEl.innerHTML = dirs.map((dir, index) => {
        const disabled = dir.readable ? '' : ' disabled';
        const count = Number(dir.musicCount) || 0;
        const note = !dir.readable ? 'Access unavailable' : (dir.enabled ? 'In library' : 'Hidden') + ' · ' + count + (count === 1 ? ' music file' : ' music files');
        return `
          <div class="native-settings-dir-row" data-index="${index}">
            <label><input type="checkbox" data-role="native-dir-visible" ${dir.enabled ? 'checked' : ''}${disabled} /> <span>${escapeHtml(dir.name || 'Music')}</span></label>
            <button class="native-settings-danger" data-role="native-dir-delete" type="button">Remove from VGMPlay-JS</button>
            ${dir.location ? `<div class="native-settings-note native-folder-location">${escapeHtml(dir.location)}</div>` : ''}
            <div class="native-settings-note">${escapeHtml(note)}</div>
          </div>`;
      }).join('');
      this.nativeDirListEl.querySelectorAll('.native-settings-dir-row').forEach((row) => {
        const dir = dirs[Number(row.dataset.index) || 0];
        const visible = row.querySelector('[data-role="native-dir-visible"]');
        const remove = row.querySelector('[data-role="native-dir-delete"]');
        if (visible) {
          visible.addEventListener('change', () => {
            this.sendNativeLibraryCommand({
              command: 'setFolderVisible',
              uri: dir.uri || '',
              visible: !!visible.checked
            });
          });
        }
        if (remove) {
          remove.addEventListener('click', () => {
            if (!window.confirm(`Remove "${dir.name || 'Music'}" from VGMPlay-JS and clear its cached metadata? Files in that folder will not be deleted.`)) return;
            this.sendNativeLibraryCommand({
              command: 'deleteFolder',
              uri: dir.uri || '',
              prefix: dir.prefix || dir.name || ''
            });
          });
        }
      });
    }

    sendNativeLibraryCommand(payload) {
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeLibraryCommand) {
        window.webkit.messageHandlers.nativeLibraryCommand.postMessage(payload || {});
      } else if (window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage({ type: 'nativeLibraryCommand', payload: payload || {} });
      }
    }

    renderChildren(parentId, depth, container) {
      const list = this.visibleChildren(parentId);
      for (const entry of list) this.renderRow(entry, depth, container);
    }

    visibleChildren(parentId, { includeSearch = true } = {}) {
      let list = this.children.get(parentId) || [];
      list = list.filter((entry) => !entry.hidden);
      if (!this.config.showUnsupported) {
        list = list.filter((entry) => entry.type !== 'unsupported' && !this.isUnsupportedOnlyArchive(entry));
      }
      if (includeSearch && this.matchedIds) list = list.filter((entry) => this.matchedIds.has(entry.id));

      list = Array.from(list);
      if (this.shouldPreserveChildOrder(parentId)) return list;
      const rank = { folder: 0, archive: 1, pack: 1, archiveGame: 2, archiveTrack: 3, trackPart: 3, track: 4, unsupported: 5 };
      const sortByTypeFirst = !!this.config.sortByTypeFirst;
      list.sort((a, b) => {
        if (sortByTypeFirst) {
          const formatA = a.innerFormat || a.innerFormats?.[0] || a.format || '';
          const formatB = b.innerFormat || b.innerFormats?.[0] || b.format || '';
          if (formatA !== formatB) {
            return formatA.localeCompare(formatB, undefined, { numeric: true, sensitivity: 'base' });
          }
        }
        const nameA = this.displayNameFor(a);
        const nameB = this.displayNameFor(b);
        return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' }) || (rank[a.type] - rank[b.type]);
      });
      return list;
    }

    shouldPreserveChildOrder(parentId) {
      if (this.config.sortArchiveContents) return false;
      const parent = this.byId.get(parentId);
      if (!parent) return false;
      if (isArchiveEntry(parent) || parent.type === 'archiveGame') return true;
      const children = this.children.get(parentId) || [];
      return children.some((child) => child.type === 'trackPart');
    }

    isUnsupportedOnlyArchive(entry) {
      if (!isArchiveEntry(entry) || !entry.archiveInspected) return false;
      const metadata = entry.metadata || {};
      const playableTrackCount = Number(metadata.trackCount) || 0;
      const unsupportedCount = Number(metadata.unsupportedCount) || 0;
      return playableTrackCount <= 0 && unsupportedCount > 0;
    }

    renderRow(entry, depth, container) {
      const row = document.createElement('div');
      const isMultiTrack = entry.format && FORMAT_INFO[entry.format] && FORMAT_INFO[entry.format].multiTrack;
      const displayType = isMultiTrack ? 'archive' : entry.type;
      const isInspecting = this.isAncestorInspecting(entry);
      const isRowLoading = this.isEntryLoading(entry);
      row.className = `native-row ${displayType}${entry.id === this.selectedId ? ' selected' : ''}${entry.warnings && entry.warnings.length ? ' warn' : ''}${isInspecting ? ' disabled-inspecting' : ''}`;
      const displayName = this.displayNameFor(entry);
      const duration = this.durationForRow(entry);
      row.innerHTML = `
        <span class="native-indent" style="width:${depth * 16}px"></span>
        <span class="native-expander">${this.hasChildren(entry) ? (entry.expanded ? '&#9662;' : '&#9656;') : ''}</span>
        <span class="native-name">${escapeHtml(displayName)}</span>
        <span class="native-row-spinner-slot">${isRowLoading ? '<span class="native-row-spinner" title="Working"></span>' : ''}</span>
        ${duration ? `<span class="native-duration">${escapeHtml(duration)}</span>` : ''}
        ${this.renderFormatBadges(entry)}
        ${entry.warnings && entry.warnings.length ? '<span class="native-warning-mark">!</span>' : ''}`;
      row.dataset.entryId = entry.id;
      row.addEventListener('mouseenter', () => this.hover(entry));
      row.addEventListener('mouseleave', () => clearTimeout(this.hoverTimer));
      row.addEventListener('click', () => this.activateRow(entry));
      row.addEventListener('dblclick', () => {
        if (!entry.playable) this.open(entry);
      });
      container.appendChild(row);
      if (entry.expanded) this.renderChildren(entry.id, depth + 1, container);
    }

    isEntryLoading(entry) {
      if (!entry) return false;
      if (entry.archiveInspecting || entry.inspecting) return true;
      if (entry.type !== 'folder') return false;
      return this.hasLoadingDescendant(entry.id);
    }

    hasLoadingDescendant(parentId, seen = new Set()) {
      if (!parentId || seen.has(parentId)) return false;
      seen.add(parentId);
      const children = this.children.get(parentId) || [];
      for (const child of children) {
        if (!child || child.hidden) continue;
        if (child.archiveInspecting || child.inspecting) return true;
        if (this.hasLoadingDescendant(child.id, seen)) return true;
      }
      return false;
    }

    renderPager(parentId, depth, total, offset, container) {
      const row = document.createElement('div');
      row.className = 'native-pager';
      const start = offset + 1;
      const end = Math.min(offset + PAGE_SIZE, total);
      row.innerHTML = `<span class="native-indent" style="width:${depth * 16}px"></span><span>${start}-${end} of ${total}</span>`;
      const prev = document.createElement('button');
      prev.textContent = '< Prev';
      prev.disabled = offset <= 0;
      prev.addEventListener('click', () => { this.pageOffsets[parentId] = Math.max(0, offset - PAGE_SIZE); this.renderTree(); });
      row.appendChild(prev);
      const next = document.createElement('button');
      next.textContent = 'Next >';
      next.disabled = offset + PAGE_SIZE >= total;
      next.addEventListener('click', () => { this.pageOffsets[parentId] = offset + PAGE_SIZE; this.renderTree(); });
      row.appendChild(next);
      container.appendChild(row);
    }

    hasChildren(entry) {
      return (this.children.get(entry.id) || []).length > 0 || !!entry.pendingExpandable;
    }

    renderFormatBadges(entry) {
      const values = [];
      if (entry.innerFormats && entry.innerFormats.length) {
        for (const format of entry.innerFormats) values.push(format);
      } else if (entry.innerFormat) {
        values.push(entry.innerFormat);
      }
      if (entry.format) values.push(entry.format);
      const unique = [];
      for (const value of values) {
        if (value && !unique.includes(value)) unique.push(value);
      }
      return unique.slice(0, 4).map((format) => `<span class="native-badge ${BADGE_CLASS[format] || ''}">${escapeHtml(format)}</span>`).join('');
    }

    durationForRow(entry) {
      if (!entry || !entry.metadata) return '';
      const isMultiTrack = entry.format && FORMAT_INFO[entry.format] && FORMAT_INFO[entry.format].multiTrack;
      if ((entry.pendingExpandable || isMultiTrack) && !this.hasChildren(entry)) return '';
      return entry.metadata.duration || '';
    }

    hover(entry) {
      clearTimeout(this.hoverTimer);
      this._lastHoveredEntry = entry;
      this.hoverTimer = setTimeout(() => {
        if (this.infoMode === 'overview') return;
        this.showInfo(entry);
        if (isArchiveEntry(entry)) {
          return;
        } else if (entry.inspectable && (entry.item.sizeBytes || 0) < 100 * 1024 * 1024) {
          this.inspectEntry(entry, { expand: false });
        }
      }, 140);
    }

    restorePlayingInfo() {
      this._lastHoveredEntry = null;
      if (this.playingEntry) this.showInfo(this.playingEntry);
      else if (this.config.imageOverview !== false) this.showImageOverview();
      else this.showHelp();
    }

    select(entry) {
      if (this.isAncestorInspecting(entry)) return;
      this.selectedId = entry.id;
      this.showInfo(entry);
      this.maybeShowInfoTab(entry);
      if (entry.playable && this.hasChildren(entry)) {
        const children = this.children.get(entry.id) || [];
        if (entry.pendingExpandable && !children.length) {
          this.inspectEntry(entry, { expand: true });
        } else {
          entry.expanded = !entry.expanded;
          if (entry.expanded && !(entry.id in this.pageOffsets)) this.pageOffsets[entry.id] = 0;
        }
      } else if (isArchiveEntry(entry)) {
        this.inspectArchive(entry, { expand: !this.hasChildren(entry) });
      } else if (entry.inspectable) {
        this.inspectEntry(entry, { expand: true });
      }
      if (!entry.playable && this.hasChildren(entry)) {
        entry.expanded = !entry.expanded;
        if (entry.expanded && !(entry.id in this.pageOffsets)) this.pageOffsets[entry.id] = 0;
      }
      this.renderTree();
    }

    activateRow(entry) {
      if (this.isAncestorInspecting(entry)) return;
      const playableLeaf = entry && entry.playable && !this.hasChildren(entry);
      if (playableLeaf) {
        this.selectedId = entry.id;
        this.showInfo(entry);
        this.renderTree();
        this.playEntry(entry);
        return;
      }
      this.select(entry);
    }

    open(entry) {
      if (this.isAncestorInspecting(entry)) return;
      if (entry.playable) {
        this.playEntry(entry);
        return;
      }
      if (entry.type === 'unsupported') {
        this.openExternal(entry);
        return;
      }
      if (isArchiveEntry(entry)) {
        this.inspectArchive(entry, { expand: true });
        return;
      }
      if (this.hasChildren(entry)) {
        entry.expanded = !entry.expanded;
        if (entry.expanded && !(entry.id in this.pageOffsets)) this.pageOffsets[entry.id] = 0;
        this.renderTree();
      }
    }

    showHelp() {
      this.infoMode = 'help';
      this.infoEl.innerHTML = '<div class="native-help"><strong>Welcome to VGMPlay-JS</strong><br>Open a local folder, hover entries to inspect metadata, tap playable tracks to load and play, and use search to filter by path or format.<br><br>Keyboard: Space = play/pause, Arrow keys = prev/next, Escape = back.</div>';
    }

    showQuickScanPopup(workerCount) {
      const existing = document.querySelector('.native-popup-overlay[data-popup="quick-scan"]');
      if (existing) existing.remove();
      const popupHtml = `
        <div class="native-popup-overlay" data-popup="quick-scan">
          <div class="native-popup">
            <div class="native-popup-title">Quick Archive Scan Running</div>
            <div class="native-popup-message">Playback has been stopped. VGMPlay is scanning archives with ${workerCount} workers, so the app may feel slower until scanning is complete.</div>
            <button class="native-popup-ok" data-role="popup-ok">OK</button>
          </div>
        </div>`;
      const overlay = document.createElement('div');
      overlay.innerHTML = popupHtml;
      const popup = overlay.firstElementChild;
      document.body.appendChild(popup);
      popup.querySelector('[data-role="popup-ok"]').addEventListener('click', () => {
        popup.remove();
      });
    }

    quickScanWorkerCount(totalArchives) {
      const cores = Number(navigator.hardwareConcurrency) || 4;
      return Math.max(1, Math.min(totalArchives, Math.max(2, Math.min(4, cores - 1))));
    }
    
    showImageOverview() {
      this.infoMode = 'overview';
      const entries = this.entries.filter((entry) => {
        if (!entry || entry.id === 'root' || entry.type === 'folder') return false;
        if (entry.type === 'archiveTrack' || entry.type === 'trackPart') return false;
        if (entry.parentId !== 'root' && entry.type !== 'archiveGame') return false;
        const m = entry.metadata || {};
        return !!(m.coverDataUrl || m.coverUrl);
      });
      if (!entries.length) {
        this.infoEl.innerHTML = '<div class="native-help"><strong>No pack images indexed yet</strong><br>Images from sidecar files and cached archive metadata will appear here.</div>';
        return;
      }
      this.infoEl.innerHTML = `
        <div class="native-overview">
          <div class="native-section-title">Indexed Images</div>
          <div class="native-overview-grid">
            ${entries.map((entry) => {
              const m = entry.metadata || {};
              const src = m.coverDataUrl || m.coverUrl || '';
              const title = m.gameTitle || m.game || m.title || entry.name;
              const subtitle = entry.innerFormat ? `${entry.innerFormat} / ${entry.format || ''}` : (entry.format || entry.type);
              return `<button class="native-cover-tile" data-entry-id="${escapeHtml(entry.id)}"><img src="${escapeHtml(src)}" alt=""><div class="native-cover-title">${escapeHtml(title)}</div><div class="native-cover-subtitle">${escapeHtml(subtitle)}</div></button>`;
            }).join('')}
          </div>
        </div>`;
      this.infoEl.querySelectorAll('.native-cover-tile').forEach((tile) => {
        tile.addEventListener('click', () => {
          const entry = this.byId.get(tile.dataset.entryId);
          if (entry) this.openFromOverview(entry);
        });
      });
    }

    showInfo(entry) {
      this.infoMode = 'detail';
      const m = entry.metadata || {};
      const statusClass = (entry.warnings && entry.warnings.length) ? 'warning' : (m.status && m.status.indexOf('Playable') >= 0 ? 'playable' : '');
      const title = m.trackTitle || m.title || entry.name;
      const coverSrc = m.coverDataUrl || m.coverUrl || '';
      this.infoEl.innerHTML = `
        ${coverSrc ? `<div class="native-cover-wrap"><img class="native-cover" src="${escapeHtml(coverSrc)}" alt=""></div>` : ''}
        <div class="native-section">
          <div class="native-section-title">Header</div>
          <div class="native-title">${escapeHtml(title)} ${entry.format ? `<span class="native-badge ${BADGE_CLASS[entry.format] || ''}">${escapeHtml(entry.format)}</span>` : ''}</div>
          <div class="native-status ${statusClass}">${escapeHtml(m.status || '')}</div>
        </div>
        <div class="native-section">
          <div class="native-section-title">Source</div>
          ${this.infoRow('Type', entry.type)}
          ${entry.format ? this.infoRow('Format', entry.format) : ''}
          ${this.infoRow('Content', m.content || '')}
          ${this.infoRow('Backend', m.backend || '')}
          ${this.infoRow('Tracks', m.trackCount ? String(m.trackCount) : '')}
          ${this.infoRow('SHA-256', m.sha256 ? String(m.sha256).substring(0, 16) + '...' : '')}
          ${m.compressedSize ? this.infoRow('Compressed size', m.compressedSize) : ''}
          ${m.container ? this.infoRow('Container', m.container) : ''}
          <div class="native-info-path">${escapeHtml(this.pathFor(entry))}</div>
        </div>
        <div class="native-section">
          <div class="native-section-title">Audio Metadata</div>
          ${this.infoRow('Format', m.format || entry.format || '')}
          ${this.infoRow('Game', m.game || '')}
          ${this.infoRow('Title', m.trackTitle || '')}
          ${this.infoRow('System', m.system || '')}
          ${this.infoRow('Author', m.author || '')}
          ${this.infoRow('Date', m.date || '')}
          ${this.infoRow('VGM Creator', m.creator || '')}
          ${this.infoRow('Chip / engine', m.chip || '')}
          ${this.audioCapabilityRows(entry)}
          ${this.infoRow('Estimated memory', m.estimatedMemory || '')}
        </div>
        ${m.comments ? `<div class="native-section"><div class="native-section-title">Comments</div><div class="native-comments">${escapeHtml(m.comments)}</div></div>` : ''}
        ${this.renderWarnings(entry)}`;
    }

    audioCapabilityRows(entry) {
      if (!entry.playable) return '';
      const m = entry.metadata || {};
      const p = this.player;
      const active = entry === this.playingEntry && p && p.isVGMPlaying && !this._loadingTrack;
      const duration = active ? p.getSeekDuration() : (entry.audioCapabilities?.duration ?? Number(m.lengthSec));
      const checked = active || !!entry.audioCapabilities;
      const loop = active ? p.currentTrackSupportsLoop : entry.audioCapabilities?.loop;
      const seek = active ? p.canSeek() : entry.audioCapabilities?.seek;
      const known = Number.isFinite(duration) && duration > 0;
      const missing = checked ? 'Unavailable' : 'Check by playing';
      return [
        this.infoRow('Duration', known ? this.formatTime(Math.round(duration)) : missing),
        this.infoRow('Automatic track loop', checked ? (loop ? 'Supported' : 'Unavailable') : missing),
        this.infoRow('End fade-out', known
          ? (duration > 2 ? '2 seconds when track loop is off' : 'Unavailable for tracks of 2 seconds or less')
          : missing),
        this.infoRow('Seeking', checked ? (seek ? 'Available' : 'Unavailable with current playback settings') : missing),
        this.infoRow('Loop mode', active ? this.loopStatusLabel() : '')
      ].join('');
    }

    infoRow(key, value) {
      if (!value) return '';
      return `<div class="native-info-row"><span class="native-info-key">${escapeHtml(key)}</span><span class="native-info-value">${escapeHtml(value)}</span></div>`;
    }

    renderWarnings(entry) {
      if (!entry.warnings || !entry.warnings.length) return '';
      return `<div class="native-section"><div class="native-section-title">Warnings</div>${entry.warnings.map((w) => `<div class="native-alert"><span>!</span><span>${escapeHtml(w)}</span></div>`).join('')}</div>`;
    }

    pathFor(entry) {
      const names = [];
      let cur = entry;
      while (cur) {
        names.unshift(cur.name);
        cur = cur.parentId ? this.byId.get(cur.parentId) : null;
      }
      return names.join(' / ');
    }

    expandAncestors(entry) {
      let child = entry;
      let cur = entry && entry.parentId ? this.byId.get(entry.parentId) : null;
      while (cur) {
        cur.expanded = true;
        if (cur.id !== 'root') {
          const list = this.visibleChildren(cur.id);
          const childIndex = list.findIndex((e) => e.id === child.id);
          if (childIndex >= 0) {
            const offset = Math.floor(childIndex / PAGE_SIZE) * PAGE_SIZE;
            this.pageOffsets[cur.id] = offset;
          }
        }
        child = cur;
        cur = cur.parentId ? this.byId.get(cur.parentId) : null;
      }
    }

    collapseAll() {
      for (const entry of this.entries) {
        if (entry.id !== 'root') entry.expanded = false;
      }
      this.pageOffsets = {};
    }

    scrollEntryIntoView(entry) {
      if (!entry) return;
      requestAnimationFrame(() => {
        const selector = `[data-entry-id="${CSS.escape(entry.id)}"]`;
        const node = this.treeEl.querySelector(selector);
        if (node) node.scrollIntoView({ block: 'center' });
      });
    }

    async openFromOverview(entry) {
      this.selectedId = entry.id;
      this.expandAncestors(entry);
      if (isArchiveEntry(entry)) {
        this.resetPageOffsetsForSubtree(entry.id);
        console.log('[VGM Native] open archive overview', entry.name, entry.item && entry.item.nativePath ? entry.item.nativePath : '');
        await this.inspectArchive(entry, { expand: true });
        const first = this.firstPlayableInSubtree(entry.id);
        console.log('[VGM Native] archive overview first playable', first ? first.name : '(none)');
        if (first) {
          this.resetPageOffsetsForSubtree(entry.id);
          this.expandAncestors(first);
        }
        this.renderTree();
        this.scrollEntryIntoView(first || entry);
        if (first) await this.playEntry(first);
        else {
          console.warn('[VGM Native] archive has no playable entry after inspection', entry.name);
          this.showInfo(entry);
        }
        return;
      }
      if (this.hasChildren(entry)) entry.expanded = true;
      this.renderTree();
      this.scrollEntryIntoView(entry);
      if (entry.playable) await this.playEntry(entry);
      else this.showInfo(entry);
    }

    async playNativeCatalogItem(nativePath, title = '', options = {}) {
      const wantedPath = String(nativePath || '');
      const wantedTitle = String(title || '').toLowerCase();
      const wantedArchivePath = String((options && options.archivePath) || '');
      const wantedArchiveTrackSuffix = String((options && options.archiveTrackPathSuffix) || '');
      const forceFullIndex = !!(options && options.forceFullIndex);
      const autoPlayback = !!(options && options.autoPlayback);
      const requestToken = Number((options && options.requestToken) || 0);
      this.cancelPendingPlayback();
      const catalogSequence = this._nativeCatalogSequence;
      const isCurrent = () => this._nativeCatalogSequence === catalogSequence;
      const positionSeconds = Math.max(0, Number(options && options.positionMs) || 0) / 1000;
      const playbackOptions = { requestToken, positionSeconds, catalogSequence };
      this._nativeAutoRequestToken = requestToken;
      try {
        this.sendNativePrepareState('resolvingTrack', 'Resolving track...', requestToken);
        console.log('[VGM Native] auto catalog request', wantedPath || '(no path)', title || '(no title)', wantedArchivePath || '(no archive path)', wantedArchiveTrackSuffix || '(no suffix)', forceFullIndex ? 'full-index' : 'default-index');
        if (!wantedPath && !wantedTitle) return false;
        let entry = null;
        for (const candidate of this.entries || []) {
          const item = candidate && candidate.item;
          if (!item) continue;
          if (wantedPath && item.nativePath === wantedPath) {
            entry = candidate;
            break;
          }
        }
        if (!entry && wantedTitle) {
          entry = (this.entries || []).find((candidate) => candidate && candidate.item && String(candidate.name || '').toLowerCase() === wantedTitle) || null;
        }
        if (!entry) {
          console.warn('[VGM Native] auto catalog item unavailable', wantedPath || '(no path)', title || '(no title)');
          this.statusEl.textContent = 'Auto item unavailable';
          return false;
        }
        console.log('[VGM Native] auto catalog matched', entry.name, entry.item && entry.item.nativePath ? entry.item.nativePath : '', isArchiveEntry(entry) ? 'archive' : entry.type);
        if (wantedArchivePath && isArchiveEntry(entry)) {
          this.suspendPlaybackForNativePrepare();
          this.selectedId = entry.id;
          this.expandAncestors(entry);
          this.sendNativePrepareState('preparingArchive', 'Preparing archive...', requestToken, entry);
          await this.prepareNativeArchive(entry, forceFullIndex, isCurrent);
          if (!isCurrent()) return false;
          const target = (this.entries || []).find((candidate) => (
            candidate
            && candidate.archiveParentId === entry.id
            && candidate.archivePath === wantedArchivePath
            && (!wantedArchiveTrackSuffix || candidate.archiveTrackPathSuffix === wantedArchiveTrackSuffix)
          )) || null;
          if (!target) {
            console.warn('[VGM Native] auto archive target unavailable', entry.name, wantedArchivePath, wantedArchiveTrackSuffix || '(no suffix)');
            this.statusEl.textContent = 'Auto track unavailable';
            this.renderTree();
            return false;
          }
          console.log('[VGM Native] auto archive target matched', target.name, target.archivePath || '', target.archiveTrackPathSuffix || '');
          this.expandAncestors(target);
          this.selectedId = target.id;
          this.renderTree();
          this.scrollEntryIntoView(target);
          return await this.playEntry(target, playbackOptions);
        } else if (wantedArchiveTrackSuffix && !wantedArchivePath && entry.inspectable) {
          this.selectedId = entry.id;
          this.expandAncestors(entry);
          this.sendNativePrepareState('resolvingTrack', 'Resolving track...', requestToken, entry);
          await this.inspectEntry(entry, { expand: true, force: true });
          if (!isCurrent()) return false;
          const target = (this.entries || []).find((candidate) => (
            candidate
            && candidate.parentId === entry.id
            && candidate.trackPath
            && candidate.trackPath.endsWith(wantedArchiveTrackSuffix)
          )) || null;
          if (!target) {
            console.warn('[VGM Native] auto inspectable target unavailable', entry.name, wantedArchiveTrackSuffix);
            this.statusEl.textContent = 'Auto track unavailable';
            this.renderTree();
            return false;
          }
          console.log('[VGM Native] auto inspectable target matched', target.name, target.trackPath || '', target.archiveTrackPathSuffix || '');
          this.expandAncestors(target);
          this.selectedId = target.id;
          this.renderTree();
          this.scrollEntryIntoView(target);
          return await this.playEntry(target, playbackOptions);
        } else {
          if (autoPlayback && isArchiveEntry(entry) && forceFullIndex) {
            this.suspendPlaybackForNativePrepare();
            this.selectedId = entry.id;
            this.expandAncestors(entry);
            this.sendNativePrepareState('preparingArchive', 'Preparing archive...', requestToken, entry);
            await this.prepareNativeArchive(entry, true, isCurrent);
            if (!isCurrent()) return false;
            const first = this.firstPlayableInSubtree(entry.id, { includeSearch: false });
            console.log('[VGM Native] auto archive first playable', first ? first.name : '(none)');
            if (!first) {
              this.statusEl.textContent = 'Auto track unavailable';
              this.renderTree();
              return false;
            }
            this.expandAncestors(first);
            this.selectedId = first.id;
            this.renderTree();
            this.scrollEntryIntoView(first);
            return await this.playEntry(first, playbackOptions);
          } else {
            if (entry.playable) {
              return await this.playEntry(entry, playbackOptions);
            }
            else await this.openFromOverview(entry);
          }
        }
        return true;
      } finally {
        if (isCurrent()) this._nativeAutoRequestToken = 0;
      }
    }

    async prepareNativeArchive(entry, fullIndex, isCurrent) {
      if (this._scanningArchives) this.cancelScanAllArchives();
      while (isCurrent() && (entry.archiveInspecting || this._scanningArchives)) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (isCurrent()) {
        await this.inspectArchive(entry, { expand: true, force: fullIndex, fullIndex, keepArchiveFiles: true });
      }
    }

    suspendPlaybackForNativePrepare() {
      if (!window.VGMPLAY_ANDROID_PLAYER || !this.player) return;
      try {
        if (this.player.isVGMPlaying && this.player.stop) this.player.stop();
      } catch (e) {
        console.warn('[VGM Native] Could not suspend playback before Auto prepare', e);
      }
      clearInterval(this.progressTimer);
      this.playBtn.textContent = '▶';
      this.playBtn.classList.remove('active');
    }

    async playLastTrackState() {
      const state = this.lastTrackState || {};
      const wantedNativePath = String(state.nativePath || '');
      const wantedPath = String(state.path || '');
      const wantedArchivePath = String(state.archivePath || '');
      const wantedArchiveTrackSuffix = String(state.archiveTrackPathSuffix || '');
      if (!wantedNativePath && !wantedPath) return false;

      let entry = (this.entries || []).find((candidate) => this.entryMatchesLastTrack(candidate, state)) || null;
      if (entry && entry.playable) {
        this.selectedId = entry.id;
        this.expandAncestors(entry);
        this.renderTree();
        this.scrollEntryIntoView(entry);
        this.playEntry(entry);
        return true;
      }

      const archive = (this.entries || []).find((candidate) => {
        if (!candidate || !candidate.item || !isArchiveEntry(candidate)) return false;
        return (wantedNativePath && candidate.item.nativePath === wantedNativePath)
          || (wantedPath && candidate.path === wantedPath);
      }) || null;
      if (!archive) return false;

      if (!wantedArchivePath) {
        await this.openFromOverview(archive);
        return true;
      }

      this.statusEl.textContent = 'Opening saved track';
      this.selectedId = archive.id;
      this.expandAncestors(archive);
      await this.inspectArchive(archive, { expand: true, force: true, fullIndex: true, keepArchiveFiles: true });
      const target = (this.entries || []).find((candidate) => (
        candidate
        && candidate.archiveParentId === archive.id
        && candidate.archivePath === wantedArchivePath
        && (!wantedArchiveTrackSuffix || candidate.archiveTrackPathSuffix === wantedArchiveTrackSuffix)
      )) || null;
      if (!target) {
        this.statusEl.textContent = 'Saved track unavailable';
        this.renderTree();
        return false;
      }
      this.expandAncestors(target);
      this.selectedId = target.id;
      this.renderTree();
      this.scrollEntryIntoView(target);
      this.playEntry(target);
      return true;
    }

    restoreLastTrackSelection() {
      if (this.lastTrackRestored) return false;
      const state = this.lastTrackState || {};
      const wantedNativePath = String(state.nativePath || '');
      const wantedPath = String(state.path || '');
      const wantedArchivePath = String(state.archivePath || '');
      if (!wantedNativePath && !wantedPath && !wantedArchivePath) return false;
      let entry = (this.entries || []).find((candidate) => this.entryMatchesLastTrack(candidate, state)) || null;
      if (!entry && wantedArchivePath && wantedNativePath) {
        const archive = (this.entries || []).find((candidate) => {
          const item = candidate && candidate.item;
          return item && item.nativePath === wantedNativePath && isArchiveEntry(candidate);
        });
        if (archive) {
          this.applyCachedArchivePreview(archive);
          entry = (this.entries || []).find((candidate) => this.entryMatchesLastTrack(candidate, state)) || archive;
        }
      }
      if (!entry) return false;
      this.lastTrackRestored = true;
      this.selectedId = entry.id;
      this.expandAncestors(entry);
      this.renderTree();
      this.scrollEntryIntoView(entry);
      this.showInfo(entry);
      this.showRestoredTrackInPlayer(entry);
      return true;
    }

    showRestoredTrackInPlayer(entry) {
      if (!entry) return;
      this.nowTitleEl.textContent = this.displayNameFor(entry) || entry.name || 'No track selected';
      this.nowSourceEl.textContent = this.pathFor(entry);
      this.statusEl.textContent = 'Ready';
      this.playBtn.textContent = '▶';
      this.playBtn.classList.remove('active');
      this.syncMobilePlayerPanel();
    }

    entryMatchesLastTrack(entry, state) {
      if (!entry) return false;
      const item = entry.item || {};
      const wantedNativePath = String(state.nativePath || '');
      const wantedPath = String(state.path || '');
      const wantedArchivePath = String(state.archivePath || '');
      const wantedArchiveTrackSuffix = String(state.archiveTrackPathSuffix || '');
      if (wantedArchivePath) {
        return item.nativePath === wantedNativePath
          && entry.archivePath === wantedArchivePath
          && (!wantedArchiveTrackSuffix || entry.archiveTrackPathSuffix === wantedArchiveTrackSuffix);
      }
      if (wantedNativePath && item.nativePath === wantedNativePath) {
        if (wantedArchiveTrackSuffix) {
          return entry.archiveTrackPathSuffix === wantedArchiveTrackSuffix
            || this.trackPathSuffixFor(entry) === wantedArchiveTrackSuffix;
        }
        return true;
      }
      return !!wantedPath && entry.path === wantedPath;
    }

    saveLastTrackState(entry) {
      if (!entry) return;
      const item = entry.item || {};
      const state = {
        version: 1,
        savedAt: new Date().toISOString(),
        rootUrl: this.rootUrl || '',
        rootName: this.rootName || '',
        nativePath: item.nativePath || '',
        path: entry.path || '',
        archivePath: entry.archivePath || '',
        archiveTrackPathSuffix: entry.archiveTrackPathSuffix || this.trackPathSuffixFor(entry) || '',
        title: this.displayNameFor(entry),
        source: this.mediaSourceFor(entry)
      };
      this.lastTrackState = state;
      try { localStorage.setItem('vgmplayNativeLastTrack', JSON.stringify(state)); } catch (e) {}
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeSaveLastTrack) {
        window.webkit.messageHandlers.nativeSaveLastTrack.postMessage(state);
      } else if (window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage({ type: 'nativeSaveLastTrack', state });
      } else {
        /* localStorage already handled above. */
      }
    }

    trackPathSuffixFor(entry) {
      const trackPath = entry && entry.trackPath ? String(entry.trackPath) : '';
      const marker = trackPath.indexOf('|track=');
      return marker >= 0 ? trackPath.substring(marker) : '';
    }

    resetPageOffsetsForSubtree(parentId) {
      delete this.pageOffsets[parentId];
      const children = this.children.get(parentId) || [];
      for (const child of children) {
        delete this.pageOffsets[child.id];
        if (this.hasChildren(child)) this.resetPageOffsetsForSubtree(child.id);
      }
    }

    firstPlayableInSubtree(parentId, options) {
      for (const entry of this.visibleChildren(parentId, options)) {
        if (entry.playable) {
          const archiveParent = entry.archiveParentId ? this.byId.get(entry.archiveParentId) : null;
          if (!archiveParent || !archiveParent.archiveInspecting) {
            return entry;
          }
        }
        if (this.hasChildren(entry)) {
          const nested = this.firstPlayableInSubtree(entry.id, options);
          if (nested) return nested;
        }
      }
      return null;
    }

    sidecarKey(path) {
      const dir = dirname(path);
      const name = baseName(path).replace(/\.[^.]+$/, '').toLowerCase();
      return (dir ? dir + '/' : '') + name;
    }

    sidecarKeysForArchive(path) {
      const dir = dirname(path);
      const prefix = dir ? dir + '/' : '';
      const keys = [];
      let name = baseName(path).toLowerCase();
      while (name.includes('.')) {
        name = name.replace(/\.[^.]+$/, '');
        keys.push(prefix + name);
        const tail = extOf(name);
        if (!ARCHIVE_EXTS.has(tail)) break;
      }
      return keys;
    }

    findSidecarImage(sidecarImages, archivePath) {
      for (const key of this.sidecarKeysForArchive(archivePath)) {
        if (sidecarImages.has(key)) return sidecarImages.get(key);
      }
      return null;
    }

    async playEntry(entry, options = {}) {
      if (!entry) return this.playSingleEntry(entry, options);
      const skipRom = !!window.VGMPLAY_ANDROID_PLAYER;
      if (!entry.archiveParentId && !skipRom) return this.playSingleEntry(entry, options);
      const entries = entry.archiveParentId
        ? this.flattenPlayableTree(entry.archiveParentId, { includeSearch: false })
        : [entry];
      const index = entries.findIndex(candidate => candidate.id === entry.id);
      let candidates = index < 0 ? [entry] : entries.slice(index);
      const groupsMissingRom = new Set();
      let missingRom = false;
      const attempted = new Set();
      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i];
        if (attempted.has(candidate.id)) continue;
        attempted.add(candidate.id);
        if (missingRom && isArchiveEntry(candidate) && !candidate.playable) {
          const sequence = this._playSequence;
          const isCurrent = () => sequence === this._playSequence;
          this.sendNativePrepareState('preparingArchive', 'Preparing archive...', options.requestToken, candidate);
          await this.prepareNativeArchive(candidate, false, isCurrent);
          if (!isCurrent()) return false;
          const tracks = this.flattenPlayableTree(candidate.id, { includeSearch: false });
          candidates = candidates.slice(0, i + 1).concat(tracks, candidates.slice(i + 1));
          continue;
        }
        if (groupsMissingRom.has(candidate.parentId) && candidate.metadata?.requiresOpl4Rom) continue;
        const attempt = this.playSingleEntry(candidate, {
          ...options, skipMissingOpl4Rom: skipRom,
          ...(i > 0 ? { positionSeconds: 0 } : {})
        });
        const sequence = this._playSequence;
        const result = await attempt;
        if (sequence !== this._playSequence) return false;
        if (result === 'missing-opl4-rom') {
          groupsMissingRom.add(candidate.parentId);
          this.rememberOpl4Requirement(candidate);
          if (!missingRom) {
            missingRom = true;
            const library = this.playableEntries({ includeSearch: false, includeUnindexedArchives: true });
            const group = library.filter(track => track.playable !== false && track.parentId === candidate.parentId);
            const groupIndex = group.findIndex(track => track.id === candidate.id);
            const libraryIndex = library.findIndex(track => track.id === candidate.id);
            const nextGroups = library.slice(libraryIndex + 1).concat(library.slice(0, libraryIndex));
            const remainingGroup = groupIndex < 0 ? group : group.slice(groupIndex + 1).concat(group.slice(0, groupIndex));
            candidates = candidates.slice(0, i + 1).concat(remainingGroup,
              nextGroups.filter(track => track.parentId !== candidate.parentId || isArchiveEntry(track)));
          }
          continue;
        }
        if (result !== 'decoder-rejected') return result;
        candidate.playable = false;
        const indexed = this.byId.get(candidate.id);
        if (indexed) indexed.playable = false;
        this.renderTree();
      }

      const message = missingRom ? 'yrw801.rom missing. No other playable tracks found.'
        : 'No playable tracks remaining in this archive';
      this._manualStopRequested = true;
      this._nativeMediaErrorMessage = message;
      this.statusEl.textContent = message;
      this.playBtn.textContent = '▶';
      this.playBtn.classList.remove('active');
      this.sendNativePrepareState('failed', message, options.requestToken, entry);
      this.sendNativeMediaState({ force: true, requestToken: options.requestToken });
      return false;
    }

    rememberOpl4Requirement(entry) {
      entry.metadata = { ...entry.metadata, requiresOpl4Rom: true };
      const parent = entry.archiveParentId && this.byId?.get(entry.archiveParentId);
      const pack = this.archiveMetaCache?.packsBySha?.[parent?.archiveSha];
      if (!pack) {
        if (!entry.archiveParentId && this.trackMetaCache) this.saveTrackMetadata(entry);
        return;
      }
      let changed = false;
      const tracks = (pack.tracks || []).concat((pack.games || []).flatMap(game => game.tracks || []));
      for (const track of tracks) {
        if (track.path !== entry.archivePath || (track.trackPathSuffix || '') !== (entry.archiveTrackPathSuffix || '')) continue;
        if (track.metadata?.requiresOpl4Rom) continue;
        track.metadata = { ...track.metadata, requiresOpl4Rom: true };
        changed = true;
      }
      if (changed) this.saveArchiveMetaCache();
    }

    async playSingleEntry(entry, options = {}) {
      if (!entry || !entry.item || !entry.item.url) return;
      const nativeRequestToken = Number((options && options.requestToken) || 0);
      if (options.catalogSequence != null && options.catalogSequence !== this._nativeCatalogSequence) return false;
      if (options.catalogSequence == null) {
        if (window.VGMPLAY_ANDROID_PLAYER) window.__vgmPlaybackRequest = 0;
        this.cancelPendingPlayback();
        this.sendNativePrepareState('localSelection');
      }
      const seq = ++this._playSequence;
      this._nativePlayingRequestToken = nativeRequestToken;
      
      if (this._scanningArchives) {
        // Manual and automatic scans must yield to playback (including Auto).
        this.cancelScanAllArchives();
        const deadline = Date.now() + 30000;
        while (this._playSequence === seq && this._scanningArchives && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        if (this._playSequence !== seq) return false;
        if (this._scanningArchives) {
          const message = 'Archive scan is still busy; retry playback';
          this.statusEl.textContent = message;
          this.sendNativePrepareState('failed', message, nativeRequestToken, entry);
          return false;
        }
      }
      
      const playerReady = await this.waitForNativePlayerApi(12000);
      if (this._playSequence !== seq) return false;
      if (!playerReady) {
        const message = 'Player not ready - try again';
        this.statusEl.textContent = message;
        this._nativeMediaErrorMessage = message;
        this.sendNativePrepareState('failed', message, nativeRequestToken, entry);
        return false;
      }
      
      if (entry.archiveParentId) {
        const parent = this.byId.get(entry.archiveParentId);
        if (parent && parent.archiveInspecting) {
          this.statusEl.textContent = 'Waiting for extraction...';
          this.selectedId = entry.id;
          this.renderTree();
          while (parent && parent.archiveInspecting && this._playSequence === seq) {
            await this.yieldToUI();
          }
          if (this._playSequence !== seq) return;
          this.statusEl.textContent = 'Loading';
        }
      }
      
      this._manualStopRequested = false;
      this._nativeMediaErrorMessage = '';
      this.selectedId = entry.id;
      this.playingEntry = entry;
      this.expandAncestors(entry);
      this.statusEl.textContent = 'Loading';
      const m = entry.metadata || {};
      const showGameNames = !this.config.showFilenames;
      let nowTitle = entry.name;
      if (showGameNames) {
        if (m.trackTitle) nowTitle = m.trackTitle;
        else if (m.game) nowTitle = m.game;
      }
      this.nowTitleEl.textContent = nowTitle;
      this.nowSourceEl.textContent = this.pathFor(entry);
      this.syncMobilePlayerPanel();
      this.renderTree();

      this._loadingTrack = true;
      const stepTimeoutMs = this.nativePlaybackStepTimeout(entry, nativeRequestToken);

      try {
        const loadingArchive = !!entry.archiveParentId;
        this.scheduleNativePrepareState(loadingArchive ? 'preparingArchive' : 'preparingAudio',
          loadingArchive ? 'Preparing archive...' : 'Preparing audio...', nativeRequestToken, entry, seq, nativeRequestToken ? 1200 : 1500);
        console.log('[VGM Native] play entry', entry.name, entry.item.url);
        const initialReady = await this.withTimeout(this.primeAudioEngine(), stepTimeoutMs, 'Timed out starting audio engine');
        console.log('[VGM Native] audio engine ready', !!initialReady);
        if (!initialReady) throw new Error('Audio engine failed to initialize');
        if (entry.type === 'archiveTrack') {
          await this.cushionCurrentPlayback();
          if (this._playSequence !== seq) return;
          if (this.player && this.player.isVGMPlaying && this.player.stop) {
            this.player.stop();
          }
        }
        console.log('[VGM Native] ensure entry in FS start', entry.name);
        const path = await this.withTimeout(this.ensureEntryInFs(entry), stepTimeoutMs, 'Timed out loading file');
        console.log('[VGM Native] ensure entry in FS done', path);
        if (this._playSequence !== seq) return;
        console.log('[VGM Native] support files start', entry.name);
        const gameFiles = entry.archiveGameFiles || await this.withTimeout(this.ensureLocalPlaybackSupportFiles(entry, path), stepTimeoutMs, 'Timed out loading support files');
        console.log('[VGM Native] support files done', gameFiles ? gameFiles.length : 0);
        if (this._playSequence !== seq) return;
        const playPath = entry.trackPath || path;
        console.log('[VGM Native] player ready check start');
        const ready = await this.withTimeout(this.player.checkEverythingReady(), stepTimeoutMs, 'Timed out starting audio engine');
        console.log('[VGM Native] player ready check done', !!ready);
        if (!ready) throw new Error('Audio engine failed to initialize');
        if (this._playSequence !== seq) return;
        console.log('[VGM Native] preload ROMs start');
        await this.withTimeout(this.preloadNativeHomeRoms(), stepTimeoutMs, 'Timed out loading ROM files');
        console.log('[VGM Native] preload ROMs done');
        if (this._playSequence !== seq) return;
        this.player._nativeLibraryApp = this;
        const noticeStart = Array.isArray(this.player.noPlayableNotices) ? this.player.noPlayableNotices.length : 0;
        const game = {
          files: gameFiles,
          path: dirname(path),
          name: dirname(entry.path) || this.rootName,
          nativeCoverUrl: entry.metadata && (entry.metadata.coverDataUrl || entry.metadata.coverUrl || ''),
          playableList: [{ filepath: playPath, title: entry.name, lengthSec: entry.metadata && entry.metadata.lengthSec }]
        };
        this.player.games = [game];
        this.player.activeGame = game;
        this.applyVolume();
        this.clearScheduledNativePrepareState();
        if (nativeRequestToken) this.sendNativePrepareState('startingAudio', 'Starting playback...', nativeRequestToken, entry);
        console.log('[VGM Native] playFileFromFS start', playPath);
        const result = await this.withTimeout(this.player.playFileFromFS(false, playPath, 1, 0, {
          reportDecoderRejection: !!entry.archiveParentId,
          skipMissingOpl4Rom: !!options.skipMissingOpl4Rom,
          positionSeconds: options.positionSeconds,
          isCurrent: () => this._playSequence === seq
        }), stepTimeoutMs, 'Timed out starting playback');
        console.log('[VGM Native] playFileFromFS done', 'isVGMPlaying=' + !!this.player.isVGMPlaying, 'paused=' + !!this.player.isPlaybackPaused, 'length=' + (this.player.trackLengthSeconds || 0));
        if (this._playSequence !== seq) return;
        if (result === 'decoder-rejected' || result === 'missing-opl4-rom') {
          console.warn('[VGM Native] Skipping track', result, playPath);
          return result;
        }
        await this.ensureAndroidAudioOutput();
        if (this._playSequence !== seq) return;
        const notice = this.latestPlaybackNotice(noticeStart);
        if (notice) throw new Error(notice);
        if (!this.player.isVGMPlaying) {
          throw new Error(this.playbackFailureHint() || 'Playback did not start');
        }
        this._nativeMediaErrorMessage = '';
        this._lastPlaybackResourceError = '';
        this._nativeEndedKey = '';
        this.stabilizeNativeVolume(900);
        entry.audioCapabilities = {
          duration: this.player.getSeekDuration(),
          loop: !!this.player.currentTrackSupportsLoop,
          seek: this.player.canSeek()
        };
        this._loadingTrack = false;
        this.showInfo(entry);
        this.statusEl.textContent = 'Playing';
        this.playBtn.textContent = 'II';
        this.playBtn.classList.add('active');
        this.startFakeProgress();
        this.saveLastTrackState(entry);
        this.sendNativeMediaState({ force: true, requestToken: nativeRequestToken });
        return true;
      } catch (e) {
        if (this._playSequence !== seq) return;
        // A timed-out load may still be waiting for the shared engine lock.
        this.cancelPendingPlayback();
        console.error('[VGM Native] Failed to play local entry', e);
        this._manualStopRequested = true;
        if (this.player && this.player.stop) this.player.stop();
        const message = this.nativePlaybackErrorMessage(e && e.message ? e.message : 'Playback failed');
        this._nativeMediaErrorMessage = message;
        this.statusEl.textContent = 'Failed';
        this.playBtn.textContent = '▶';
        this.playBtn.classList.remove('active');
        entry.metadata = { ...(entry.metadata || {}), status: message };
        entry.warnings = Array.from(new Set([...(entry.warnings || []), message]));
        this.showInfo(entry);
        this.sendNativePrepareState('failed', message, nativeRequestToken, entry);
        this.sendNativeMediaState({ force: true, requestToken: nativeRequestToken });
        return false;
      } finally {
        if (this._playSequence === seq) {
          this._loadingTrack = false;
          this.renderTree();
        }
      }
    }

    async waitForNativePlayerApi(timeoutMs = 12000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (this.player && this.player.StopVGM && this.player.playFileFromFS) return true;
        await this.yieldToUI();
      }
      return !!(this.player && this.player.StopVGM && this.player.playFileFromFS);
    }

    withTimeout(promise, timeoutMs, message) {
      let timer = null;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message || 'Operation timed out')), timeoutMs || 15000);
      });
      return Promise.race([Promise.resolve(promise), timeout]).finally(() => {
        if (timer) clearTimeout(timer);
      });
    }

    primeAudioEngine() {
      if (!this.player || !this.player.checkEverythingReady) return Promise.resolve(false);
      if (!this._primeAudioPromise) {
        console.log('[VGM Native] prime audio engine');
        this._primeAudioPromise = this.player.checkEverythingReady().then((ready) => {
          if (ready && this.player.context && this.player.context.state === 'suspended') {
            return this.player.context.resume().then(() => ready).catch(() => ready);
          }
          return ready;
        }).catch((err) => {
          this._primeAudioPromise = null;
          throw err;
        });
      }
      return this._primeAudioPromise;
    }

    async ensureAndroidAudioOutput() {
      const p = this.player;
      if (!window.VGMPLAY_ANDROID_PLAYER || !p || !p.isVGMPlaying || p.isPlaybackPaused) return;
      try {
        if (p.context && p.context.state === 'suspended') await p.context.resume();
      } catch (e) {
        console.warn('[VGM Native] Android AudioContext resume failed', e);
      }
    }

    nativePlaybackErrorMessage(message) {
      const text = String(message || '');
      if (/yrw801\.rom|YMF278B|OPL4/i.test(text)) {
        this._lastPlaybackResourceError = 'opl4';
        return 'YMF278B (OPL4) playback requires the ROM file yrw801.rom.\n\nPut yrw801.rom in the root of the current directory or in your home folder, then restart or reopen the folder.';
      }
      if (/waves\.dat|MoonSound/i.test(text)) {
        this._lastPlaybackResourceError = 'waves';
        return 'MoonSound playback requires the file waves.dat.\n\nPut waves.dat in the root of the current directory or in your home folder, then restart or reopen the folder.';
      }
      return text;
    }

    playbackFailureHint() {
      const p = this.player;
      if (!p) return '';
      try {
        if (p.GetLastLoadErrorCode) {
          const code = p.GetLastLoadErrorCode();
          if (code === 1) return this.nativePlaybackErrorMessage('yrw801.rom missing');
          if (code === 2) return this.nativePlaybackErrorMessage('waves.dat missing');
        }
      } catch (e) {}
      try {
        if (this._lastPlaybackResourceError === 'opl4' && p._hasOpl4RomLoaded && !p._hasOpl4RomLoaded()) {
          return this.nativePlaybackErrorMessage('yrw801.rom missing');
        }
        if (this._lastPlaybackResourceError === 'waves' && p._hasWavesDatLoaded && !p._hasWavesDatLoaded()) {
          return this.nativePlaybackErrorMessage('waves.dat missing');
        }
      } catch (e) {}
      try {
        if (p._trackUsesOpl4 && p._trackUsesOpl4() && p._hasOpl4RomLoaded && !p._hasOpl4RomLoaded()) {
          return this.nativePlaybackErrorMessage('yrw801.rom missing');
        }
      } catch (e) {}
      return '';
    }

    async cushionCurrentPlayback(buffers = 12) {
      const p = this.player;
      if (!p || !p.workletNode || !p.generateBuffer || !p.isVGMPlaying || p.isPlaybackPaused || p._isLoadingFile) return;
      try {
        if (p._checkTrackEnd) p._checkTrackEnd();
        if (p.VGMEnded && p.VGMEnded()) return;
      } catch (e) {
        return;
      }
      for (let i = 0; i < buffers; i++) {
        try {
          if (!p.isVGMPlaying || p.isPlaybackPaused || (p.VGMEnded && p.VGMEnded())) break;
          if ((p._submittedFrames || 0) >= p._spcOutputLimit()) break;
          p._queueAudioBuffer(p.generateBuffer());
        } catch (e) {
          break;
        }
        if (i % 4 === 3) await this.yieldToUI();
      }
    }

    async preloadNativeHomeRoms() {
      if (this.homeRomsLoaded) return;
      this.homeRomsLoaded = true;
      const roms = Array.isArray(window.VGMPLAY_NATIVE_HOME_ROMS) ? window.VGMPLAY_NATIVE_HOME_ROMS : [];
      if (!roms.length || !this.player || !this.player.saveRomFile) return;
      await this.player.checkEverythingReady();
      for (const rom of roms) {
        try {
          const bytes = await this.fetchBytes(rom.url);
          const romType = this.player._getRomType ? this.player._getRomType(rom.name) : null;
          if (romType) this.player.saveRomFile(bytes, rom.name, romType);
        } catch (e) {
          console.warn('[VGM Native] Failed to preload ROM', rom && rom.name, e);
        }
      }
    }

    latestPlaybackNotice(startIndex = 0) {
      const notices = this.player && this.player.noPlayableNotices;
      if (!Array.isArray(notices) || !notices.length) return '';
      const fresh = notices.slice(Math.max(0, startIndex));
      for (let i = fresh.length - 1; i >= 0; i--) {
        const msg = String(fresh[i] || '');
        if (/yrw801\.rom|waves\.dat|MT32_/i.test(msg)) {
          const normalized = this.nativePlaybackErrorMessage(msg);
          this._lastPlaybackResourceError = /waves\.dat|MoonSound/i.test(msg) ? 'waves' : 'opl4';
          const originalIndex = Math.max(0, startIndex) + i;
          if (normalized !== msg) notices[originalIndex] = normalized;
          return normalized;
        }
      }
      return '';
    }

    async inspectEntry(entry, options = {}) {
      if (!entry || !entry.inspectable || entry.inspecting || entry.type === 'trackPart') return;
      if (entry.inspected && !options.force) {
        if (options.expand && this.hasChildren(entry)) {
          entry.expanded = true;
          this.renderTree();
        }
        this.showInfo(entry);
        return;
      }
      entry.inspecting = true;
      entry.metadata = { ...(entry.metadata || {}), status: 'Inspecting...' };
      this.showInfo(entry);
      this.renderTree();
      try {
        const path = await this.ensureEntryInFs(entry);
        await this.player.checkEverythingReady();
        const metadata = { ...(entry.metadata || {}), status: 'Playable' };
        const title = this.readTag(path, 0);
        const game = this.readTag(path, 2);
        const system = this.readTag(path, 4);
        const author = this.readTag(path, 6);
        const date = this.readTag(path, 8);
        const creator = this.readTag(path, 9);
        const comments = this.readTag(path, 10);
        const length = this.readLength(path);
        if (title) metadata.trackTitle = title;
        if (this.shouldUseGameTag(entry.format, game, title)) metadata.game = game;
        if (system) metadata.system = system;
        if (author) metadata.author = author;
        if (date) metadata.date = date;
        if (creator) metadata.creator = creator;
        if (comments) metadata.comments = comments;
        if (length) {
          metadata.lengthSec = length;
          metadata.duration = this.formatTime(length);
        }
        metadata.chip = metadata.chip || this.chipLabel(entry.format);

        const tracks = this.inspectMultiTrack(entry, path);
        entry.pendingExpandable = false;
        if (tracks.length) {
          metadata.trackCount = tracks.length;
          entry.expanded = !!options.expand;
          this.replaceChildren(entry.id, tracks);
        } else {
          metadata.trackCount = metadata.trackCount || '';
        }
        entry.metadata = metadata;
        entry.inspected = true;
        this.saveTrackMetadata(entry);
        this.recomputeAggregateDurations();
      } catch (e) {
        console.error('[VGM Native] Failed to inspect local entry', e);
        entry.metadata = { ...(entry.metadata || {}), status: 'Metadata unavailable' };
      } finally {
        entry.inspecting = false;
        this.showInfo(entry);
        this.renderTree();
      }
    }

    async inspectArchive(entry, options = {}) {
      if (!isArchiveEntry(entry) || entry.archiveInspecting) return;
      if (entry.archiveVerified && entry.archiveInspected && !options.force) {
        if (options.expand) entry.expanded = true;
        this.renderTree();
        this.showInfo(entry);
        return;
      }

      let archiveSha = '';
      const keepArchiveFiles = !!options.keepArchiveFiles;
      entry.archiveInspecting = true;
      this.statusEl.classList.add('native-status-loading');
      entry.metadata = { ...(entry.metadata || {}), status: 'Hashing archive...' };
      this.statusEl.textContent = 'Hashing archive';
      this.showInfo(entry);
      this.renderTree();
      try {
        if (this._scanCancelled) return;
        await this.cushionCurrentPlayback(20);
        if (this._scanCancelled) return;
        const originalBytes = await this.fetchBytes(entry.item.url);
        if (this._scanCancelled) return;
        archiveSha = await this.sha256Hex(originalBytes);
        const cached = this.archiveMetaCache.packsBySha[archiveSha];
        if (cached && !options.force && (!options.fullIndex || !cached.lightIndex)) {
          this.applyArchiveMetadata(entry, cached, { expand: !!options.expand, verified: true });
          this.rememberArchiveQuickKey(entry, archiveSha);
          this.saveArchiveMetaCache();
          this.statusEl.textContent = 'Archive ready';
          return;
        }

        let isHootArchive = false;
        try {
          isHootArchive = !!(this.player.IsHootArchiveName && this.player.IsHootArchiveName(entry.path || entry.name));
        } catch (e) { }

        entry.metadata = { ...(entry.metadata || {}), status: 'Indexing archive in background...', sha256: archiveSha };
        this.statusEl.textContent = 'Indexing archive';
        this.showInfo(entry);
        const entrySize = entry.item?.sizeBytes || 0;
        const isVeryLarge = entrySize > 100 * 1024 * 1024;
        let lightIndex = (this.shouldUseLightArchiveIndex() || isVeryLarge) && !options.force && !options.fullIndex && formatOf(entry) !== 'VIGAMUP';
        if (this._scanCancelled) return;
        let metadata;
        if (isHootArchive) {
          lightIndex = false;
          metadata = await this.buildHootArchiveMetadata(entry, archiveSha);
        } else {
          let result = await this.extractArchive(entry, originalBytes, { metadataOnly: lightIndex });
          if (this._scanCancelled) return;
          if (result.metadataOnly && this.isVigamupArchiveShape(entry, result.entries || [])) {
            lightIndex = false;
            result = await this.extractArchive(entry, originalBytes, { metadataOnly: false });
          }
          entry.archiveFiles = result.metadataOnly ? null : result.fileDataByPath;
          metadata = await this.buildArchiveMetadata(entry, result, archiveSha, { lightIndex });
        }
        this.archiveMetaCache.packsBySha[archiveSha] = metadata;
        this.rememberArchiveQuickKey(entry, archiveSha);
        this.saveArchiveMetaCache();
        this.applyArchiveMetadata(entry, metadata, { expand: !!options.expand, verified: true });
        this.statusEl.textContent = 'Archive ready';
      } catch (e) {
        console.error('[VGM Native] Failed to inspect archive', e);
        entry.metadata = { ...(entry.metadata || {}), status: 'Archive metadata unavailable' };
        this.statusEl.textContent = 'Archive failed';
      } finally {
        if (!keepArchiveFiles) this.releaseArchiveInspectionMemory(entry, archiveSha);
        entry.archiveInspecting = false;
        this.statusEl.classList.remove('native-status-loading');
        this.showInfo(entry);
        this.renderTree();
      }
    }

    archiveNeedsBulkScan(entry) {
      return isArchiveEntry(entry) && !entry.hidden && !entry.archiveInspecting && !entry.archiveInspected
        && (entry.item?.sizeBytes || 0) <= 200 * 1024 * 1024;
    }

    pendingArchiveScans(entries = this.entries) {
      return entries.filter(entry => this.archiveNeedsBulkScan(entry));
    }

    updateArchiveScanButton() {
      if (!this.scanArchivesBtn) return;
      const count = this.pendingArchiveScans().length;
      this.scanArchivesBtn.disabled = !this._scanningArchives && count === 0;
      this.scanArchivesBtn.textContent = this._scanningArchives ? 'Cancel scan' : 'Scan Archives';
      this.scanArchivesBtn.title = this._scanningArchives ? 'Cancel archive scan'
        : count ? `Scan ${count} unindexed archive(s)` : 'No unindexed archives for bulk scan. Open archives above 200 MB individually.';
    }

    async scanAllArchives(options = {}) {
      if (this._scanningArchives) return;
      const archives = this.pendingArchiveScans(options.archives);
      if (!archives.length) {
        this.statusEl.textContent = 'No unindexed archives eligible for bulk scanning';
        return;
      }
      
      const workerCount = options.workerCount || this.quickScanWorkerCount(archives.length);
      
      this._scanningArchives = true;
      this._scanCancelled = false;
      
      const hadPlayback = this.player && this.player.isVGMPlaying;
      if (hadPlayback) {
        this.stop();
      }
      this.showQuickScanPopup(workerCount);
      
      this.updateArchiveScanButton();

      let scanned = 0;
      let nextIndex = 0;
      let completed = 0;

      const updateStatus = (current, total, msg) => {
        this.statusEl.textContent = msg || `Scanning ${current}/${total}`;
      };
      
      try {
        const scanWorker = async (workerIndex) => {
          while (!this._scanCancelled) {
            const i = nextIndex++;
            if (i >= archives.length) break;
            const entry = archives[i];
            const entrySize = entry.item?.sizeBytes || 0;
            if (!this.archiveNeedsBulkScan(entry)) continue;

            entry.metadata = { ...(entry.metadata || {}), status: `Quick scanning archive ${i + 1} of ${archives.length}` };
            updateStatus(completed + 1, archives.length, `Quick scanning ${completed + 1}/${archives.length} (${workerCount} workers)`);
            if (!this.selectedId || this.selectedId === entry.id) {
              this.selectedId = entry.id;
              this.showInfo(entry);
            }
            this.renderTree();

            try {
              const isVeryLarge = entrySize > 100 * 1024 * 1024;
              await this.inspectArchive(entry, { expand: false, force: false, fullIndex: !isVeryLarge });
              if (entry.archiveInspected) scanned++;
            } catch (e) {
              console.warn('[VGM Native] Scan all archives skipped failed archive', entry && entry.name, e);
            } finally {
              completed++;
              await this.yieldToUI();
              await this.freeArchiveFilesMemory();
              updateStatus(completed, archives.length, `Quick scanning ${completed}/${archives.length} (${workerCount} workers)`);
            }
          }
        };

        await Promise.all(Array.from({ length: workerCount }, (_, index) => scanWorker(index)));
        
        this.statusEl.textContent = this._scanCancelled
          ? `Scan cancelled - scanned ${scanned}`
          : `Scanned ${scanned} of ${archives.length} archives`;
      } finally {
        this.flushArchiveMetaCache();
        this._scanningArchives = false;
        this._scanCancelled = false;
        this.renderTree();
      }
    }
    
    cancelScanAllArchives() {
      if (this._scanningArchives) {
        this._scanCancelled = true;
        this.statusEl.textContent = 'Cancelling scan...';
      }
    }
    
    async freeArchiveFilesMemory() {
      for (const entry of this.entries) {
        entry.archiveFiles = null;
        entry.archiveFsFiles = null;
      }
      this.purgeNativeArchiveFs();
    }

    releaseArchiveInspectionMemory(entry, sha) {
      if (entry) {
        entry.archiveFiles = null;
        entry.archiveFsFiles = null;
        this.forgetResidentArchive(entry);
      }
      if (sha) this.purgeNativeArchiveFsRoot(sha);
    }

    purgeNativeArchiveFsRoot(sha) {
      if (!sha || !this.player || !this.player._rmRecursive) return;
      const root = `/native-archives/${sha}`;
      try {
        if (FS.analyzePath(root).exists) this.player._rmRecursive(root);
      } catch (e) {
        if (this.player.debugMode) console.warn('[VGM Native] Failed to purge archive MEMFS root', root, e);
      }
    }

    purgeNativeArchiveFs() {
      if (!this.player || !this.player._rmRecursive) return;
      try {
        if (FS.analyzePath('/native-archives').exists) this.player._rmRecursive('/native-archives');
      } catch (e) {
        if (this.player.debugMode) console.warn('[VGM Native] Failed to purge native archive MEMFS', e);
      }
    }

    clearResidentArchiveCache() {
      for (const entry of this.entries || []) {
        if (entry) {
          entry.archiveFiles = null;
          entry.archiveFsFiles = null;
        }
      }
      this.residentArchiveIds = [];
      this.purgeNativeArchiveFs();
    }

    forgetResidentArchive(entry) {
      if (!entry || !this.residentArchiveIds) return;
      this.residentArchiveIds = this.residentArchiveIds.filter((id) => id !== entry.id);
    }

    rememberResidentArchive(entry) {
      if (!entry || !entry.id) return;
      if (!Array.isArray(this.residentArchiveIds)) this.residentArchiveIds = [];
      this.residentArchiveIds = this.residentArchiveIds.filter((id) => id !== entry.id);
      this.residentArchiveIds.push(entry.id);
      this.evictResidentArchives(entry.id);
    }

    evictResidentArchives(activeId = '') {
      const limit = Math.max(1, Number(this.maxResidentArchives) || 2);
      while (this.residentArchiveIds.length > limit) {
        let evictId = this.residentArchiveIds[0];
        const protectedIds = new Set([activeId, this.currentPlayingArchiveId()].filter(Boolean));
        if (protectedIds.has(evictId) && this.residentArchiveIds.length > 1) {
          this.residentArchiveIds.push(this.residentArchiveIds.shift());
          evictId = this.residentArchiveIds[0];
        }
        if (protectedIds.has(evictId)) break;
        this.residentArchiveIds.shift();
        const entry = this.byId.get(evictId);
        if (!entry) continue;
        const sha = entry.archiveSha || (entry.metadata && entry.metadata.sha256);
        entry.archiveFiles = null;
        entry.archiveFsFiles = null;
        this.clearArchiveChildFsState(entry);
        if (sha) this.purgeNativeArchiveFsRoot(sha);
      }
    }

    currentPlayingArchiveId() {
      if (!this.playingEntry || !this.player || !this.player.isVGMPlaying) return '';
      return this.playingEntry.archiveParentId || '';
    }

    clearArchiveChildFsState(parent) {
      if (!parent) return;
      const stack = [...(this.children.get(parent.id) || [])];
      while (stack.length) {
        const child = stack.pop();
        if (!child) continue;
        child.fsPath = '';
        child.trackPath = '';
        child.archiveGameFiles = null;
        const nested = this.children.get(child.id) || [];
        for (const nestedChild of nested) stack.push(nestedChild);
      }
    }

    archiveFsRoot(entry) {
      const sha = entry && (entry.archiveSha || (entry.metadata && entry.metadata.sha256));
      return sha ? `/native-archives/${sha}` : '';
    }

    archiveFsPath(entry, relPath) {
      const root = this.archiveFsRoot(entry);
      return root ? `${root}/${relPath}`.replace(/[\\]+/g, '/') : '';
    }

    isArchiveResident(entry, relPath = '') {
      const root = this.archiveFsRoot(entry);
      if (!root) return false;
      const probe = relPath ? this.archiveFsPath(entry, relPath) : root;
      try {
        return FS.analyzePath(probe).exists;
      } catch (e) {
        return false;
      }
    }

    async writeFullArchiveToFs(entry) {
      if (!entry || !entry.archiveFiles) return false;
      const root = this.archiveFsRoot(entry);
      if (!root) return false;
      this.purgeNativeArchiveFsRoot(entry.archiveSha || (entry.metadata && entry.metadata.sha256));
      entry.archiveFsFiles = [];
      let count = 0;
      for (const [relPath, bytes] of entry.archiveFiles.entries()) {
        if (!relPath || !bytes) continue;
        const fullPath = this.archiveFsPath(entry, relPath);
        this.writeBytesToFs(fullPath, bytes);
        entry.archiveFsFiles.push({ filepath: fullPath });
        count++;
        if (count % 25 === 0) await this.yieldToUI();
      }
      entry.archiveFiles = null;
      this.rememberResidentArchive(entry);
      return count > 0;
    }

    async extractArchive(entry, bytes, options = {}) {
      await this.player.checkEverythingReady();
      if (!this.player._extractArchiveWithWorker) throw new Error('Archive worker unavailable');
      const ext = extOf(entry.path || entry.name);
      const kind = ext === 'rar' ? 'rar' : (ext === '7z' ? '7z' : 'zip');
      return this.player._extractArchiveWithWorker(new Uint8Array(bytes), kind, entry.name || entry.path || 'archive', options);
    }

    async buildHootArchiveMetadata(entry, sha) {
      await this.player.checkEverythingReady();
      const archivePath = entry.path || entry.name || 'hoot.zip';
      let count = 0;
      let title = baseName(archivePath).replace(/\.zip$/i, '');
      try { count = Number(this.player.GetHootTrackCountDirect(archivePath)) || 0; } catch (e) { }
      try { title = this.player.GetHootGameTitleDirect(archivePath) || title; } catch (e) { }
      const tracks = [];
      for (let i = 0; i < count; i++) {
        let trackTitle = '';
        try { trackTitle = this.player.GetHootTrackNameDirect(archivePath, i) || ''; } catch (e) { }
        trackTitle = trackTitle || `Track ${i + 1}`;
        tracks.push({
          path: baseName(archivePath),
          trackPathSuffix: `|track=${i}`,
          name: trackTitle,
          format: 'HOOT',
          metadata: {
            title: trackTitle,
            trackTitle,
            game: title,
            status: 'Playable',
            content: 'Hoot replay track',
            backend: 'libhoot',
            chip: 'Hoot',
            trackNumber: i + 1
          }
        });
      }
      return {
        version: ARCHIVE_META_VERSION,
        sha256: sha,
        title,
        archiveName: entry.name,
        innerFormat: 'HOOT',
        innerFormats: ['HOOT'],
        sizeBytes: entry.item?.sizeBytes || 0,
        mtime: entry.item?.mtime || 0,
        trackCount: tracks.length,
        lightIndex: false,
        support: [],
        tracks,
        games: [],
        unsupported: []
      };
    }

    async buildArchiveMetadata(entry, result, sha, options = {}) {
      const entries = result.entries || [];
      const fileDataByPath = result.fileDataByPath || new Map();
      const metadataOnly = !!result.metadataOnly;
      const tracks = [];
      const games = [];
      const unsupported = [];
      const support = [];
      let cover = null;
      const archiveTitle = baseName(entry.path).replace(/\.[^.]+$/, '');
      const archiveBase = archiveTitle.toLowerCase();
      const root = `/native-archives/${sha}`;
      await this.player.checkEverythingReady();
      const lightIndex = !!options.lightIndex || metadataOnly;

      const imageCandidates = [];
      const addUnsupported = (rel, data) => {
        if (!rel || this.isPlayablePath(rel) || this.isImagePath(rel) || this.isArchiveSupportPath(rel)) return;
        unsupported.push({
          path: rel,
          name: baseName(rel),
          format: formatOf({ name: rel }),
          metadata: {
            title: baseName(rel),
            status: 'Unsupported inside archive',
            content: 'Unsupported file',
            container: dirname(rel),
            estimatedMemory: data && data.length ? this.formatSize(data.length) : ''
          }
        });
      };
      for (const archiveEntry of entries) {
        const rel = archiveEntry && archiveEntry.filepath ? archiveEntry.filepath : '';
        const lower = rel.toLowerCase();
        const data = fileDataByPath.get(rel);
        if (!rel) continue;
        if (this.isImagePath(lower) && data) imageCandidates.push({ rel, lower, data });
        if (lower.endsWith('.txt') || lower.endsWith('.trackinfo') || lower.includes('gameinfo') || lower.endsWith('.m3u')) {
          support.push({ path: rel, sizeBytes: data ? data.length : 0 });
        }
        if (data || metadataOnly) addUnsupported(rel, data);
      }
      cover = await this.pickArchiveCover(imageCandidates, archiveBase);
      const coverUrl = this.persistArchiveCover(entry, sha, cover, 'cover');

      if (!metadataOnly) {
        const vigamupMeta = await this.buildVigamupMetadata(entry, entries, fileDataByPath, root, archiveTitle, archiveBase, sha);
        if (vigamupMeta) return { ...vigamupMeta, unsupported };
      }

      let index = 0;
      for (const archiveEntry of entries) {
        const rel = archiveEntry && archiveEntry.filepath ? archiveEntry.filepath : '';
        const data = fileDataByPath.get(rel);
        if (!rel || (!data && !lightIndex)) continue;
        if (!this.isPlayablePath(rel)) {
          continue;
        }
        if (lightIndex) {
          const format = formatOf({ name: rel });
          const info = FORMAT_INFO[format] || {};
          const name = baseName(rel);
          if (this.isKssFormat(format)) {
            const gameTitle = name.replace(/\.[^.]+$/, '');
            const kssTracks = this.kssArchiveTracks(rel, format, gameTitle, {
              status: 'Playable',
              format,
              content: info.content || 'MSX/SMS music container',
              backend: info.backend || 'KSS',
              chip: info.backend || format || '',
              container: rel
            });
            games.push({
              name: gameTitle,
              path: rel,
              format,
              trackCount: kssTracks.length,
              tracks: kssTracks
            });
            tracks.push(...kssTracks);
            index += kssTracks.length;
            if (index % 100 === 0) await this.yieldToUI();
            continue;
          }
          tracks.push({
            path: rel,
            name,
            format,
            metadata: {
              title: name.replace(/\.[^.]+$/, ''),
              status: 'Playable',
              ...(format === 'MWM' ? { requiresOpl4Rom: true } : {}),
              format,
              content: info.content || 'Playable audio file',
              backend: info.backend || '',
              chip: info.backend || format || '',
              container: dirname(rel)
            }
          });
          index++;
          if (index % 100 === 0) await this.yieldToUI();
          continue;
        }
        const fsPath = `${root}/${rel}`.replace(/[\\]+/g, '/');
        this.writeBytesToFs(fsPath, data);
        const trackMeta = this.metadataForPath(fsPath, rel);
        const format = formatOf({ name: rel });
        if (this.isKssFormat(format)) {
          // KSS commonly stores only per-track titles. Do not promote the
          // first one to a game title when no separate game metadata exists.
          const gameTitle = trackMeta.game || baseName(rel).replace(/\.[^.]+$/, '');
          const kssTracks = this.kssArchiveTracks(rel, format, gameTitle, {
            ...trackMeta,
            container: rel
          }, fsPath);
          games.push({
            name: gameTitle,
            path: rel,
            format,
            trackCount: kssTracks.length,
            tracks: kssTracks
          });
          tracks.push(...kssTracks);
          index += kssTracks.length;
          if (index % 25 === 0) await this.yieldToUI();
          continue;
        }
        const containerTracks = this.inspectMultiTrack({ format: formatOf({ name: rel }), type: 'archiveTrackSource' }, fsPath);
        if (containerTracks.length) {
          for (const part of containerTracks) {
            tracks.push({
              path: rel,
              trackPathSuffix: part.trackPath.substring(fsPath.length),
              name: part.name,
              format: formatOf({ name: rel }),
              metadata: { ...trackMeta, ...part.metadata, container: rel }
            });
          }
        } else {
          tracks.push({
            path: rel,
            name: trackMeta.trackTitle || baseName(rel),
            format: formatOf({ name: rel }),
            metadata: trackMeta
          });
        }
        index++;
        if (index % 25 === 0) await this.yieldToUI();
      }

      return {
        version: ARCHIVE_META_VERSION,
        sha256: sha,
        title: games.length ? archiveTitle : this.bestArchiveTitle(archiveTitle, tracks),
        archiveName: entry.name,
        innerFormat: this.commonTrackFormat(tracks),
        sizeBytes: entry.item.sizeBytes || 0,
        mtime: entry.item.mtime || 0,
        trackCount: tracks.length,
        coverDataUrl: cover ? cover.dataUrl : '',
        coverUrl,
        coverPath: cover ? cover.path : '',
        innerFormats: this.topTrackFormats(tracks, 4),
        lightIndex,
        support,
        tracks,
        games,
        unsupported
      };
    }

    kssArchiveTracks(rel, format, gameTitle, baseMetadata = {}, fsPath = '') {
      const tracks = [];
      let count = 0;
      if (fsPath && this.player.GetKSSTrackCountDirect) {
        try { count = Number(this.player.GetKSSTrackCountDirect(fsPath)) || 0; } catch (e) {}
      }
      // An unreadable KSS remains selectable as one track. Never invent the
      // historical 255-track range, since libkss clamps invalid indices.
      const trackCount = Math.max(1, count);
      let firstTitle = '';
      let secondTitle = '';
      if (fsPath && trackCount > 1 && this.player.GetKSSTrackNameDirect) {
        try { firstTitle = this.player.GetKSSTrackNameDirect(fsPath, 0) || ''; } catch (e) {}
        try { secondTitle = this.player.GetKSSTrackNameDirect(fsPath, 1) || ''; } catch (e) {}
      }
      // Some single-song KSS files advertise a range of tracks while assigning
      // the same real title to every index. Collapse only when both titles are
      // explicit; two absent titles mean an unnamed multi-track file.
      const duplicateNamedTrack = !!firstTitle && firstTitle === secondTitle;
      const visibleTrackCount = duplicateNamedTrack ? 1 : trackCount;
      for (let i = 0; i < visibleTrackCount; i++) {
        let title = duplicateNamedTrack ? baseName(rel) : `Track ${i + 1}`;
        if (fsPath && this.player.GetKSSTrackNameDirect) {
          try {
            const explicitTitle = this.player.GetKSSTrackNameDirect(fsPath, i) || '';
            if (!duplicateNamedTrack && explicitTitle) title = explicitTitle;
          } catch (e) {}
        }
        tracks.push({
          path: rel,
          trackPathSuffix: `|track=${i}`,
          name: title,
          format,
          metadata: {
            ...baseMetadata,
            title,
            trackTitle: title,
            game: gameTitle,
            status: 'Playable',
            container: rel,
            trackNumber: i + 1
          }
        });
      }
      return tracks;
    }

    shouldUseLightArchiveIndex() {
      const p = this.player;
      return !!(p && p.isVGMPlaying && !p.isPlaybackPaused);
    }

    async buildVigamupMetadata(entry, entries, fileDataByPath, root, archiveTitle, archiveBase, sha) {
      const entryFormat = formatOf(entry);
      const kssFiles = [];
      const infoByStem = new Map();
      const tracksByStem = new Map();
      const imagesByStem = new Map();
      for (const archiveEntry of entries) {
        const rel = archiveEntry && archiveEntry.filepath ? archiveEntry.filepath : '';
        const data = fileDataByPath.get(rel);
        if (!rel || !data) continue;
        const lower = rel.toLowerCase();
        const stem = baseName(rel).replace(/\.[^.]+$/, '').toLowerCase();
        if (lower.endsWith('.kss') || lower.endsWith('.kssx') || lower.endsWith('.kscc')) kssFiles.push(rel);
        else if (lower.endsWith('.gameinfo')) infoByStem.set(stem, this.decodeText(data));
        else if (lower.endsWith('.trackinfo')) tracksByStem.set(stem, this.decodeText(data));
        else if (this.isImagePath(lower)) imagesByStem.set(stem, { rel, data });
      }
      if (!kssFiles.length) return null;
      const flatVigamupShape = kssFiles.length > 1 && (infoByStem.size || tracksByStem.size || imagesByStem.size);
      if (entryFormat !== 'VIGAMUP' && !flatVigamupShape) return null;

      const games = [];
      const allTracks = [];
      let packCover = null;
      const orderedKssFiles = this.config.sortArchiveContents ? Array.from(kssFiles).sort((a, b) => a.localeCompare(b)) : kssFiles;
      for (const rel of orderedKssFiles) {
        const data = fileDataByPath.get(rel);
        const stem = baseName(rel).replace(/\.[^.]+$/, '').toLowerCase();
        const fsPath = `${root}/${rel}`.replace(/[\\]+/g, '/');
        this.writeBytesToFs(fsPath, data);
        const gameInfo = this.parseGameInfo(infoByStem.get(stem) || '');
        const gameTitle = gameInfo.full_title || gameInfo.title || baseName(rel).replace(/\.[^.]+$/, '');
        const image = imagesByStem.get(stem);
        const coverDataUrl = image ? this.bytesToDataUrl(image.data, this.mimeForImagePath(image.rel)) : '';
        const coverUrl = image ? this.persistArchiveCover(entry, sha, { dataUrl: coverDataUrl, path: image.rel }, `game-${stem}`) : '';
        if (!packCover && coverDataUrl) packCover = { dataUrl: coverDataUrl, url: coverUrl, path: image.rel };
        const trackInfo = this.parseKssTrackInfo(tracksByStem.get(stem) || '');
        const count = Number(this.player.GetKSSTrackCountDirect ? this.player.GetKSSTrackCountDirect(fsPath) : 0) || 0;
        const trkMin = Number(this.player.GetKSSTrackMinDirect ? this.player.GetKSSTrackMinDirect(fsPath) : 0) || 0;
        const tracks = [];
        const sourceEntries = trackInfo.length ? trackInfo : Array.from({ length: Math.max(1, count) }, (_, i) => ({ index: i, title: '' }));
        for (const item of sourceEntries) {
          let trackIndex = item.index;
          if (trackIndex == null && item.num != null) trackIndex = item.num - trkMin;
          if (trackIndex == null || trackIndex < 0) continue;
          if (count && trackIndex >= count) continue;
          const trackPath = `${fsPath}|track=${trackIndex}`;
          const title = item.title || (this.player.GetKSSTrackNameDirect ? this.player.GetKSSTrackNameDirect(fsPath, trackIndex) : '') || `Track ${trackIndex + 1}`;
          const length = item.lengthSec || this.readLength(trackPath);
          const track = {
            path: rel,
            trackPathSuffix: `|track=${trackIndex}`,
            name: title,
            format: 'KSS',
            metadata: {
              title,
              trackTitle: title,
              game: gameTitle,
              system: 'MSX',
              status: 'Playable',
              content: 'MSX/SMS music container',
              backend: 'KSS',
              chip: 'KSS',
              container: rel,
              duration: length ? this.formatTime(length) : '',
              lengthSec: length || 0,
              coverDataUrl,
              coverUrl
            }
          };
          tracks.push(track);
          allTracks.push(track);
        }
        games.push({
          name: gameTitle,
          path: rel,
          format: 'KSS',
          coverDataUrl,
          coverUrl,
          gameInfo,
          trackCount: tracks.length,
          tracks
        });
      }

      return {
        version: ARCHIVE_META_VERSION,
        sha256: sha,
        title: archiveTitle,
        archiveName: entry.name,
        innerFormat: '',
        innerFormats: this.topTrackFormats(allTracks, 4),
        sizeBytes: entry.item.sizeBytes || 0,
        mtime: entry.item.mtime || 0,
        trackCount: allTracks.length,
        coverDataUrl: packCover ? packCover.dataUrl : '',
        coverUrl: packCover ? packCover.url : '',
        coverPath: packCover ? packCover.path : '',
        support: [],
        tracks: allTracks,
        games
      };
    }

    decodeText(bytes) {
      try {
        return new TextDecoder('utf-8').decode(bytes);
      } catch (e) {
        let s = '';
        for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
        return s;
      }
    }

    parseGameInfo(text) {
      const fields = {};
      String(text || '').split(/\r?\n/).forEach((line) => {
        const idx = line.indexOf(':');
        if (idx <= 0) return;
        fields[line.substring(0, idx).trim().toLowerCase()] = line.substring(idx + 1).trim();
      });
      return fields;
    }

    parseKssTrackInfo(text) {
      if (!text) return [];
      try {
        const meta = this.player && this.player._parseKssTxt ? this.player._parseKssTxt(text) : null;
        if (meta && meta.entries) return meta.entries;
      } catch (e) {}
      return [];
    }

    metadataForPath(fsPath, relPath) {
      const format = formatOf({ name: relPath });
      const info = FORMAT_INFO[format] || {};
      const metadata = {
        title: baseName(relPath).replace(/\.[^.]+$/, ''),
        format,
        status: 'Playable',
        ...(format === 'MWM' ? { requiresOpl4Rom: true } : {}),
        content: info.content || 'Playable audio file',
        backend: info.backend || '',
        container: dirname(relPath),
        chip: info.backend || format || ''
      };
      const title = this.readTag(fsPath, 0);
      const game = this.readTag(fsPath, 2);
      const system = this.readTag(fsPath, 4);
      const author = this.readTag(fsPath, 6);
      const date = this.readTag(fsPath, 8);
      const creator = this.readTag(fsPath, 9);
      const comments = this.readTag(fsPath, 10);
      const length = this.readLength(fsPath);
      if (title) metadata.trackTitle = title;
      if (this.shouldUseGameTag(format, game, title)) metadata.game = game;
      if (system) metadata.system = system;
      if (author) metadata.author = author;
      if (date) metadata.date = date;
      if (creator) metadata.creator = creator;
      if (comments) metadata.comments = comments;
      if (length) {
        metadata.lengthSec = length;
        metadata.duration = this.formatTime(length);
      }
      return metadata;
    }

    isTrackerFormat(format) {
      return TRACKER_FORMATS.has(String(format || '').toUpperCase());
    }

    shouldUseGameTag(format, game, title = '') {
      if (!game) return false;
      const normalizedFormat = String(format || '').toUpperCase();
      const normalizedGame = String(game || '').trim().toUpperCase();
      const normalizedTitle = String(title || '').trim().toUpperCase();
      if (normalizedFormat === 'MBM' || normalizedFormat === 'LMP' || this.isTrackerFormat(normalizedFormat)) return false;
      if (normalizedGame === normalizedFormat || normalizedGame === normalizedTitle) return false;
      return true;
    }

    isFormatLabel(value) {
      const label = String(value || '').trim().toUpperCase();
      return !!label && !!FORMAT_INFO[label];
    }

    cleanTrackMetadata(metadata, context = {}) {
      if (!metadata || typeof metadata !== 'object') return {};
      const format = context.format || metadata.format || '';
      const name = context.name || '';
      const clean = { ...metadata };
      const title = clean.trackTitle || clean.title || name;
      if (!this.shouldUseGameTag(format, clean.game, title)) delete clean.game;
      if (format) clean.format = format;
      return clean;
    }

    archiveTitleFromMeta(archiveMeta, fallback) {
      const archiveNameTitle = archiveMeta && archiveMeta.archiveName ? baseName(archiveMeta.archiveName).replace(/\.[^.]+$/, '') : '';
      let fallbackTitle = fallback || archiveNameTitle;
      if (this.isFormatLabel(fallbackTitle)) fallbackTitle = archiveNameTitle || fallbackTitle;
      const title = archiveMeta && archiveMeta.title ? String(archiveMeta.title).trim() : '';
      if (!title || this.isFormatLabel(title)) return fallbackTitle;
      return title;
    }

    externalizeArchiveMetaCovers(entry, archiveMeta) {
      if (!entry || !archiveMeta || !archiveMeta.sha256) return;
      if (archiveMeta.coverDataUrl && !archiveMeta.coverUrl) {
        archiveMeta.coverUrl = this.persistArchiveCover(entry, archiveMeta.sha256, {
          dataUrl: archiveMeta.coverDataUrl,
          path: archiveMeta.coverPath || 'cover'
        }, 'cover');
      }
      if (Array.isArray(archiveMeta.games)) {
        archiveMeta.games.forEach((game, index) => {
          if (!game || !game.coverDataUrl || game.coverUrl) return;
          game.coverUrl = this.persistArchiveCover(entry, archiveMeta.sha256, {
            dataUrl: game.coverDataUrl,
            path: game.coverPath || game.path || `game-${index}`
          }, `game-${index}`);
          if (Array.isArray(game.tracks)) {
            game.tracks.forEach((track) => {
              if (track && track.metadata && track.metadata.coverDataUrl && !track.metadata.coverUrl) {
                track.metadata.coverUrl = game.coverUrl;
              }
            });
          }
        });
      }
      if (Array.isArray(archiveMeta.tracks)) {
        archiveMeta.tracks.forEach((track, index) => {
          if (!track || !track.metadata || !track.metadata.coverDataUrl || track.metadata.coverUrl) return;
          track.metadata.coverUrl = this.persistArchiveCover(entry, archiveMeta.sha256, {
            dataUrl: track.metadata.coverDataUrl,
            path: track.path || `track-${index}`
          }, `track-${index}`);
        });
      }
    }

    applyArchiveMetadata(entry, archiveMeta, options = {}) {
      this.externalizeArchiveMetaCovers(entry, archiveMeta);
      entry.archiveSha = archiveMeta.sha256;
      entry.archiveInspected = true;
      entry.archiveVerified = !!options.verified;
      entry.archiveLightIndex = !!archiveMeta.lightIndex;
      const playableTrackCount = archiveMeta.trackCount || (archiveMeta.tracks ? archiveMeta.tracks.length : 0);
      const unsupportedCount = archiveMeta.unsupported ? archiveMeta.unsupported.length : 0;
      const archiveTitle = this.archiveTitleFromMeta(archiveMeta, (entry.metadata && entry.metadata.title) || entry.name);
      entry.hidden = playableTrackCount <= 0 && unsupportedCount <= 0;
      entry.metadata = {
        ...(entry.metadata || {}),
        title: archiveTitle,
        gameTitle: archiveTitle,
        status: options.verified ? 'Archive indexed' : 'Archive preview from cache',
        sha256: archiveMeta.sha256,
        trackCount: playableTrackCount,
        unsupportedCount,
        coverDataUrl: archiveMeta.coverDataUrl || (entry.metadata && entry.metadata.coverDataUrl) || '',
        coverUrl: archiveMeta.coverUrl || (entry.metadata && entry.metadata.coverUrl) || '',
        content: archiveMeta.innerFormat === 'HOOT' ? 'Hoot replay pack' : ((entry.metadata && entry.metadata.content) || 'Archive container'),
        backend: archiveMeta.innerFormat === 'HOOT' ? 'libhoot' : 'Archive reader'
      };
      if (entry.hidden) {
        entry.expanded = false;
        this.replaceChildren(entry.id, []);
        if (this.selectedId === entry.id) this.selectedId = null;
        if (this.playingEntry && this.playingEntry.id === entry.id) this.playingEntry = null;
        if (this.config.imageOverview !== false) this.showImageOverview();
        else this.showHelp();
        this.renderTree();
        return;
      }
      entry.innerFormat = archiveMeta.innerFormat || '';
      entry.innerFormats = archiveMeta.innerFormats || (entry.innerFormat ? [entry.innerFormat] : []);
      let children = [];
      if (archiveMeta.games && archiveMeta.games.length) {
        children = archiveMeta.games.map((game, index) => this.archiveGameFromMeta(entry, game, index));
      } else {
        children = (archiveMeta.tracks || []).flatMap((track, index) =>
          isUnsupportedArchiveMember(track.path) ? [] : [this.archiveTrackFromMeta(entry, track, index)]);
      }
      children = children.concat((archiveMeta.unsupported || []).map((item, index) => this.archiveUnsupportedFromMeta(entry, item, index)));
      this.replaceChildren(entry.id, children);
      if (archiveMeta.games && archiveMeta.games.length) {
        archiveMeta.games.forEach((game, gameIndex) => {
          const parentId = `${entry.id}:game:${gameIndex}`;
          const sourceTracks = this.tracksForArchiveGame(game);
          const tracks = sourceTracks.flatMap((track, trackIndex) => isUnsupportedArchiveMember(track.path) ? [] : [this.archiveTrackFromMeta(entry, track, `${gameIndex}:${trackIndex}`, parentId, {
            coverDataUrl: game.coverDataUrl || '',
            coverUrl: game.coverUrl || '',
            gameTitle: game.name || ''
          })]);
          this.replaceChildren(parentId, tracks);
        });
      }
      if (options.expand) entry.expanded = true;
      this.recomputeAggregateDurations();
      this.renderTree();
    }

    recomputeAggregateDurations(parentId = 'root') {
      const children = this.children.get(parentId) || [];
      let total = 0;
      for (const child of children) {
        const childTotal = this.recomputeAggregateDurations(child.id);
        const direct = Number(child.metadata && child.metadata.lengthSec) || 0;
        total += childTotal || direct;
      }
      const entry = this.byId.get(parentId);
      if (entry && total > 0 && (this.hasChildren(entry) || entry.type === 'folder' || isArchiveEntry(entry) || entry.type === 'archiveGame')) {
        entry.metadata = { ...(entry.metadata || {}), lengthSec: total, duration: this.formatTime(total) };
      }
      return total;
    }

    tracksForArchiveGame(game) {
      if (Array.isArray(game.tracks) && game.tracks.length) return game.tracks;
      if (!game || !game.syntheticTracks || !this.isKssFormat(game.format)) return [];
      const count = Math.max(0, Math.min(1024, Number(game.trackCount) || 0));
      return Array.from({ length: count }, (_, index) => {
        const title = `Track ${index + 1}`;
        return {
          path: game.path,
          trackPathSuffix: `|track=${index}`,
          name: title,
          format: game.format || 'KSS',
          metadata: {
            title,
            trackTitle: title,
            game: game.name || '',
            status: 'Playable',
            trackNumber: index + 1
          }
        };
      });
    }

    archiveGameFromMeta(parent, game, index) {
      return {
        id: `${parent.id}:game:${index}`,
        parentId: parent.id,
        type: 'archiveGame',
        name: game.name || `Game ${index + 1}`,
        format: game.format || '',
        playable: false,
        inspectable: false,
        expanded: false,
        item: parent.item,
        path: parent.path,
        archiveParentId: parent.id,
        metadata: {
          title: game.name || `Game ${index + 1}`,
          gameTitle: game.name || '',
          status: 'Game indexed',
          trackCount: game.trackCount || (game.tracks ? game.tracks.length : 0),
          coverDataUrl: game.coverDataUrl || '',
          coverUrl: game.coverUrl || '',
          content: 'VIGAMUP game',
          backend: 'Archive reader',
          format: game.format || ''
        },
        warnings: parent.warnings || []
      };
    }

    archiveTrackFromMeta(parent, track, index, parentId = parent.id, inherited = {}) {
      const format = track.format || formatOf({ name: track.path });
      const name = track.name || baseName(track.path);
      const metadata = this.cleanTrackMetadata(track.metadata, { format, name, path: track.path });
      const inheritedCoverDataUrl = inherited.coverDataUrl || '';
      const inheritedCoverUrl = inherited.coverUrl || '';
      return {
        id: `${parent.id}:archive:${index}`,
        parentId,
        type: 'archiveTrack',
        name,
        format,
        playable: true,
        inspectable: false,
        expanded: false,
        item: parent.item,
        path: parent.path,
        archiveParentId: parent.id,
        archivePath: track.path,
        archiveTrackPathSuffix: track.trackPathSuffix || '',
        metadata: {
          ...metadata,
          title: name || metadata.title || baseName(track.path),
          game: metadata.game || inherited.gameTitle || '',
          status: 'Playable',
          container: `${parent.name} / ${dirname(track.path)}`,
          coverDataUrl: metadata.coverDataUrl || inheritedCoverDataUrl || (parent.metadata && parent.metadata.coverDataUrl) || '',
          coverUrl: metadata.coverUrl || inheritedCoverUrl || (parent.metadata && parent.metadata.coverUrl) || ''
        },
        warnings: parent.warnings || []
      };
    }

    archiveUnsupportedFromMeta(parent, item, index) {
      const format = item.format || formatOf({ name: item.path });
      return {
        id: `${parent.id}:unsupported:${index}`,
        parentId: parent.id,
        type: 'unsupported',
        name: item.name || baseName(item.path),
        format: '',
        playable: false,
        inspectable: false,
        expanded: false,
        item: parent.item,
        path: item.path,
        metadata: {
          ...(item.metadata || {}),
          format,
          container: `${parent.name} / ${dirname(item.path)}`
        },
        warnings: []
      };
    }

    bestArchiveTitle(fallback, tracks) {
      const counts = new Map();
      for (const track of tracks || []) {
        const m = track.metadata || {};
        const format = track.format || formatOf({ name: track.path });
        const value = (m.game || '').trim();
        const trackTitle = (m.trackTitle || m.title || track.name || '').trim();
        if (!this.shouldUseGameTag(format, value, trackTitle)) continue;
        if (value && trackTitle && value === trackTitle) continue;
        if (!value || value.length < 2) continue;
        counts.set(value, (counts.get(value) || 0) + 1);
      }
      let best = '';
      let bestCount = 0;
      for (const [name, count] of counts.entries()) {
        if (count > bestCount) {
          best = name;
          bestCount = count;
        }
      }
      return best || fallback;
    }

    commonTrackFormat(tracks) {
      const counts = new Map();
      for (const track of tracks || []) {
        if (!track.format) continue;
        counts.set(track.format, (counts.get(track.format) || 0) + 1);
      }
      if (!counts.size) return '';
      let best = '';
      let bestCount = 0;
      for (const [format, count] of counts.entries()) {
        if (count > bestCount) {
          best = format;
          bestCount = count;
        }
      }
      return bestCount === (tracks || []).length ? best : '';
    }

    topTrackFormats(tracks, limit = 4) {
      const counts = new Map();
      const order = [];
      for (const track of tracks || []) {
        if (!track.format) continue;
        if (!counts.has(track.format)) order.push(track.format);
        counts.set(track.format, (counts.get(track.format) || 0) + 1);
      }
      return order
        .sort((a, b) => (counts.get(b) - counts.get(a)) || a.localeCompare(b))
        .slice(0, limit);
    }

    inspectMultiTrack(entry, path) {
      const info = FORMAT_INFO[entry.format] || {};
      if (!info.multiTrack) return [];
      let count = 0;
      let getName = null;
      try {
        if (this.isKssFormat(entry.format) && this.player.GetKSSTrackCountDirect) {
          count = Number(this.player.GetKSSTrackCountDirect(path)) || 0;
          getName = this.player.GetKSSTrackNameDirect ? (i) => this.player.GetKSSTrackNameDirect(path, i) : null;
          if (count > 1 && getName) {
            let firstTitle = '';
            let secondTitle = '';
            try { firstTitle = getName(0) || ''; } catch (e) {}
            try { secondTitle = getName(1) || ''; } catch (e) {}
            if (firstTitle && firstTitle === secondTitle) {
              return [this.makeTrackPart(entry, 0, path, baseName(entry.path || path))];
            }
          }
        } else if ((entry.format === 'SID' || entry.format === 'PSID' || entry.format === 'RSID') && this.player.GetSIDTrackCountDirect) {
          count = Number(this.player.GetSIDTrackCountDirect(path)) || 0;
          getName = this.player.GetSIDTrackNameDirect ? (i) => this.player.GetSIDTrackNameDirect(path, i) : null;
        } else if (this.player.GetGMETrackCountDirect) {
          count = Number(this.player.GetGMETrackCountDirect(path)) || 0;
          getName = this.player.GetGMETrackNameDirect ? (i) => this.player.GetGMETrackNameDirect(path, i) : null;
        }
      } catch (e) {
        count = 0;
      }
      if (count <= 1) {
        // Keep single-track KSS files on the same explicit |track=0 path as
        // multi-track KSS files. This avoids a dead/ambiguous container after
        // inspection while still exposing only the one real track.
        if (this.isKssFormat(entry.format) && count === 1) {
          let name = '';
          try { name = getName ? getName(0) : ''; } catch (e) { }
          return [this.makeTrackPart(entry, 0, path, name || 'Track 1')];
        }
        return [];
      }
      const tracks = [];
      for (let i = 0; i < count; i++) {
        let name = '';
        try { name = getName ? getName(i) : ''; } catch (e) { name = ''; }
        tracks.push(this.makeTrackPart(entry, i, path, name || `Track ${i + 1}`));
      }
      return tracks;
    }

    makeTrackPart(parent, index, path, name) {
      const trackPath = `${path}|track=${index}`;
      const length = this.readLength(trackPath);
      return {
        id: `${parent.id}:track:${index}`,
        parentId: parent.id,
        type: 'trackPart',
        name,
        format: parent.format,
        playable: true,
        inspectable: false,
        expanded: false,
        item: parent.item,
        path: parent.path,
        fsPath: path,
        trackPath,
        archiveTrackPathSuffix: `|track=${index}`,
        pendingTrackIndex: index,
        metadata: {
          ...(parent.metadata || {}),
          title: name,
          trackTitle: name,
          status: 'Playable',
          container: parent.name,
          duration: length ? this.formatTime(length) : '',
          lengthSec: length || 0,
          trackNumber: index + 1
        },
        warnings: parent.warnings || []
      };
    }

    replaceChildren(parentId, children) {
      const oldChildren = this.children.get(parentId) || [];
      const removeChild = (child) => {
        const nested = this.children.get(child.id) || [];
        for (const nestedChild of nested) removeChild(nestedChild);
        this.children.delete(child.id);
        this.byId.delete(child.id);
        const index = this.entries.findIndex((entry) => entry.id === child.id);
        if (index >= 0) this.entries.splice(index, 1);
      };
      for (const child of oldChildren) removeChild(child);
      this.children.set(parentId, children);
      for (const child of children) {
        this.entries.push(child);
        this.byId.set(child.id, child);
      }
    }

    async ensureEntryInFs(entry) {
      if (entry.type === 'archiveTrack' || entry.archiveParentId) {
        return this.ensureArchiveTrackInFs(entry);
      }
      if (entry.trackPath) {
        const base = entry.trackPath.split('|track=')[0];
        try { if (!this.player._fileExists || this.player._fileExists(base)) return base; } catch (e) { return base; }
      }
      if (entry.fsPath) {
        try { if (!this.player._fileExists || this.player._fileExists(entry.fsPath)) return entry.fsPath; } catch (e) { return entry.fsPath; }
      }
      const path = '/native/' + entry.path.replace(/^[\\/]+/, '').replace(/[\\]+/g, '/');
      const bytes = await this.fetchBytes(entry.item.url);
      if (!bytes || !bytes.length) throw new Error('Empty file');
      await this.player.checkEverythingReady();
      this.ensureDir(path);
      try { if (this.player._fileExists && this.player._fileExists(path)) FS.unlink(path); } catch (e) {}
      FS.writeFile(path, bytes);
      entry.fsPath = path;
      if (entry.pendingTrackIndex != null) {
        entry.trackPath = `${path}|track=${entry.pendingTrackIndex}`;
      }
      return path;
    }

    isPsfFamilyPath(path) {
      const lower = String(path || '').toLowerCase().split('|track=')[0];
      return lower.endsWith('.psf') || lower.endsWith('.minipsf') ||
        lower.endsWith('.ssf') || lower.endsWith('.minissf') ||
        lower.endsWith('.usf') || lower.endsWith('.miniusf');
    }

    isPsfSupportPath(path) {
      const lower = String(path || '').toLowerCase();
      return lower.endsWith('.psflib') || lower.endsWith('.ssflib') || lower.endsWith('.usflib');
    }

    async ensureLocalPlaybackSupportFiles(entry, primaryPath) {
      const files = [{ filepath: primaryPath }];
      if (!this.isPsfFamilyPath(entry.path)) return files;
      const dir = dirname(entry.path).replace(/[\\]+/g, '/');
      let count = 0;
      for (const candidate of this.entries || []) {
        if (!candidate || candidate === entry || !candidate.item || !candidate.item.url) continue;
        if (!this.isPsfSupportPath(candidate.path)) continue;
        const candidateDir = dirname(candidate.path).replace(/[\\]+/g, '/');
        if (candidateDir !== dir) continue;
        const supportPath = await this.ensureEntryInFs(candidate);
        files.push({ filepath: supportPath });
        count++;
        if (count % 10 === 0) await this.yieldToUI();
      }
      return files;
    }

    async ensureArchiveTrackInFs(entry) {
      const parent = this.byId.get(entry.archiveParentId);
      if (!parent) throw new Error('Archive parent missing');
      if (entry.format === 'HOOT') {
        const bytes = await this.fetchBytes(parent.item.url);
        if (!bytes || !bytes.length) throw new Error('Empty Hoot archive');
        const relPath = entry.archivePath || baseName(parent.path || parent.name || 'hoot.zip');
        const fsPath = this.archiveFsPath(parent, relPath);
        this.writeBytesToFs(fsPath, bytes);
        parent.archiveFsFiles = [{ filepath: fsPath }];
        entry.fsPath = fsPath;
        entry.trackPath = fsPath + (entry.archiveTrackPathSuffix || '');
        entry.archiveGameFiles = parent.archiveFsFiles;
        this.rememberResidentArchive(parent);
        return fsPath;
      }
      // Metadata indexing writes playable files to MEMFS one by one. Seeing
      // the requested track therefore does not prove that support files such
      // as .ssflib/.psflib are resident. archiveFsFiles is only populated by
      // writeFullArchiveToFs after every extracted member has been written.
      const hasCompleteArchive = this.isArchiveResident(parent, entry.archivePath)
        && Array.isArray(parent.archiveFsFiles)
        && parent.archiveFsFiles.length > 0;
      if (!hasCompleteArchive) {
        if (!parent.archiveFiles || !parent.archiveFiles.has(entry.archivePath)) {
          await this.inspectArchive(parent, { expand: false, force: true, fullIndex: true, keepArchiveFiles: true });
        }
        const wroteArchive = await this.writeFullArchiveToFs(parent);
        if (!wroteArchive) throw new Error('Complete archive bytes unavailable');
      }
      const fsPath = this.archiveFsPath(parent, entry.archivePath);
      if (!fsPath || !this.isArchiveResident(parent, entry.archivePath)) throw new Error('Archive track bytes missing');
      this.statusEl.textContent = 'Preparing track';
      entry.fsPath = fsPath;
      if (entry.archiveTrackPathSuffix) entry.trackPath = fsPath + entry.archiveTrackPathSuffix;
      entry.archiveGameFiles = parent.archiveFsFiles && parent.archiveFsFiles.length ? parent.archiveFsFiles : [{ filepath: fsPath }];
      this.rememberResidentArchive(parent);
      return fsPath;
    }

    readTag(path, index) {
      try {
        if (!this.player.GetVGMTagDirect) return '';
        return this.player.GetVGMTagDirect(path, index) || '';
      } catch (e) {
        return '';
      }
    }

    readLength(path) {
      try {
        if (!this.player.GetTrackLengthDirect) return 0;
        const samplesAt44100 = Number(this.player.GetTrackLengthDirect(path)) || 0;
        return samplesAt44100 > 0 ? Math.round(samplesAt44100 / 44100) : 0;
      } catch (e) {
        return 0;
      }
    }

    chipLabel(format) {
      const info = FORMAT_INFO[format] || {};
      return info.backend || format || '';
    }

    loopStatusLabel() {
      try {
        if (this.player && this.player._trackSupportsLoop) {
          return this.player._trackSupportsLoop() ? 'yes' : 'no';
        }
      } catch (e) {}
      return 'unknown';
    }

    isPlayablePath(path) {
      const lower = String(path || '').toLowerCase();
      if (isUnsupportedArchiveMember(lower)) return false;
      try {
        if (this.player && this.player.isPlayable && this.player.isPlayable(lower)) return true;
      } catch (e) {}
      const ext = extOf(lower);
      return !!FORMAT_INFO[formatOf({ name: lower })] && !ARCHIVE_EXTS.has(ext) && !IMAGE_EXTS.has(ext);
    }

    isImagePath(path) {
      return IMAGE_EXTS.has(extOf(path));
    }

    isArchiveSupportPath(path) {
      const lower = String(path || '').toLowerCase();
      return lower.endsWith('.txt') || lower.endsWith('.trackinfo') || lower.includes('gameinfo') || lower.endsWith('.m3u');
    }

    isKssFormat(format) {
      return format === 'KSS' || format === 'KSSX' || format === 'KSCC';
    }

    isVigamupArchiveShape(entry, entries) {
      if (formatOf(entry) === 'VIGAMUP') return true;
      let kssCount = 0;
      let hasInfo = false;
      for (const archiveEntry of entries || []) {
        const rel = archiveEntry && archiveEntry.filepath ? archiveEntry.filepath : String(archiveEntry || '');
        const lower = rel.toLowerCase();
        if (lower.endsWith('.kss') || lower.endsWith('.kssx') || lower.endsWith('.kscc')) kssCount++;
        if (lower.endsWith('.gameinfo') || lower.endsWith('.trackinfo')) hasInfo = true;
      }
      return kssCount > 1 && hasInfo;
    }

    writeBytesToFs(path, bytes) {
      this.ensureDir(path);
      try { if (this.player._fileExists && this.player._fileExists(path)) FS.unlink(path); } catch (e) {}
      FS.writeFile(path, bytes);
    }

    async sha256Hex(bytes) {
      if (typeof crypto === 'undefined' || !crypto.subtle || !crypto.subtle.digest) {
        throw new Error('SHA-256 is unavailable in this WebView');
      }
      const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const digest = await crypto.subtle.digest('SHA-256', copy);
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }

    async pickArchiveCover(candidates, archiveBase) {
      if (!candidates.length) return null;
      const scored = candidates.map((candidate) => {
        const name = baseName(candidate.rel).replace(/\.[^.]+$/, '').toLowerCase();
        let score = 0;
        if (name === archiveBase) score += 100;
        if (name === 'cover' || name === 'folder' || name === 'front') score += 80;
        if (candidate.lower.includes('cover') || candidate.lower.includes('folder') || candidate.lower.includes('front')) score += 40;
        if (candidate.lower.endsWith('.png')) score += 10;
        return { ...candidate, score };
      }).sort((a, b) => b.score - a.score);
      const best = scored[0];
      return {
        path: best.rel,
        dataUrl: this.bytesToDataUrl(best.data, this.mimeForImagePath(best.rel))
      };
    }

    persistArchiveCover(entry, sha, cover, role = 'cover') {
      if (!cover || !cover.dataUrl || !entry || !entry.item || !entry.item.nativePath || !sha) return '';
      const match = String(cover.dataUrl).match(/^data:([^;,]+)?;base64,(.*)$/);
      if (!match) return '';
      const nativePath = entry.item.nativePath;
      const archiveDir = dirname(nativePath);
      if (!archiveDir || archiveDir === 'root') return '';
      const ext = this.imageExtensionForPath(cover.path, match[1]);
      const archiveStem = baseName(nativePath).replace(/\.[^.]+$/, '');
      const safeStem = this.safeImageFilePart(archiveStem) || 'archive';
      const safeRole = this.safeImageFilePart(role) || 'cover';
      const filename = `${safeStem}-${sha.substring(0, 16)}-${safeRole}.${ext}`;
      const imagePath = `${archiveDir}/.vgmplay_js_images/${filename}`.replace(/[\\]+/g, '/');
      const imageUrl = this.nativeFileUrl(imagePath);
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeSaveArchiveImage) {
        window.webkit.messageHandlers.nativeSaveArchiveImage.postMessage({
          path: imagePath,
          data: match[2],
          mime: match[1] || '',
          archivePath: nativePath,
          sourcePath: cover.path || ''
        });
      }
      return imageUrl;
    }

    imageExtensionForPath(path, mime = '') {
      const ext = extOf(path || '').toLowerCase();
      if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) return ext === 'jpeg' ? 'jpg' : ext;
      if (mime === 'image/png') return 'png';
      if (mime === 'image/webp') return 'webp';
      if (mime === 'image/gif') return 'gif';
      if (mime === 'image/bmp') return 'bmp';
      return 'jpg';
    }

    safeImageFilePart(value) {
      return String(value || '').replace(/\.[^.]+$/, '').replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+|_+$/g, '').substring(0, 80);
    }

    nativeFileUrl(path) {
      const encoded = String(path || '').split('/').map((part, index) => index === 0 ? part : encodeURIComponent(part)).join('/');
      return `vgmplay://${encoded}`;
    }

    bytesToDataUrl(bytes, mime) {
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return `data:${mime || 'application/octet-stream'};base64,${btoa(binary)}`;
    }

    mimeForImagePath(path) {
      const ext = extOf(path);
      if (ext === 'png') return 'image/png';
      if (ext === 'webp') return 'image/webp';
      return 'image/jpeg';
    }

    loadArchiveMetaCache() {
      const fallback = { version: ARCHIVE_META_VERSION, packsBySha: {}, quick: {} };
      const raw = window.VGMPLAY_NATIVE_ARCHIVE_META;
      if (raw && ARCHIVE_META_COMPATIBLE_VERSIONS.has(Number(raw.version)) && raw.packsBySha && raw.quick) return this.normalizeArchiveMetaCache(raw);
      try {
        const local = JSON.parse(localStorage.getItem('vgmplayNativeArchiveMeta') || 'null');
        if (local && ARCHIVE_META_COMPATIBLE_VERSIONS.has(Number(local.version)) && local.packsBySha && local.quick) return this.normalizeArchiveMetaCache(local);
      } catch (e) {}
      return fallback;
    }

    normalizeArchiveMetaCache(cache) {
      const normalized = {
        version: ARCHIVE_META_VERSION,
        packsBySha: {},
        quick: cache.quick || {}
      };
      for (const [sha, pack] of Object.entries(cache.packsBySha || {})) {
        normalized.packsBySha[sha] = this.archivePackForStorage(pack);
      }
      return normalized;
    }

    archivePackForStorage(pack) {
      if (!pack || typeof pack !== 'object') return pack;
      const compactMetadata = (metadata, context = {}) => {
        if (!metadata || typeof metadata !== 'object') return {};
        const compact = this.cleanTrackMetadata(metadata, context);
        delete compact.coverDataUrl;
        if (!compact.coverUrl) delete compact.coverUrl;
        if (compact.status === 'Playable') delete compact.status;
        if (compact.format === context.format) delete compact.format;
        if (compact.game === context.game) delete compact.game;
        if (compact.container === context.path || compact.container === dirname(context.path || '')) delete compact.container;
        if (compact.title === context.name) delete compact.title;
        if (compact.trackTitle === context.name) delete compact.trackTitle;
        if (!compact.duration && !compact.lengthSec) delete compact.duration;
        for (const key of Object.keys(compact)) {
          if (compact[key] === '' || compact[key] == null) delete compact[key];
        }
        return compact;
      };
      const stripTrack = (track, context = {}) => {
        if (!track || typeof track !== 'object') return track;
        const trackContext = {
          ...context,
          name: track.name || context.name || '',
          path: track.path || context.path || '',
          format: track.format || context.format || formatOf({ name: track.path || context.path || '' })
        };
        const stored = {
          path: track.path,
          name: track.name,
          format: trackContext.format,
          trackPathSuffix: track.trackPathSuffix
        };
        const metadata = compactMetadata(track.metadata, trackContext);
        if (Object.keys(metadata).length) stored.metadata = metadata;
        for (const key of Object.keys(stored)) {
          if (stored[key] === '' || stored[key] == null) delete stored[key];
        }
        return stored;
      };
      const stripGame = (game) => {
        if (!game || typeof game !== 'object') return game;
        const tracks = Array.isArray(game.tracks) ? game.tracks : [];
        const generatedKssTracks = this.isKssFormat(game.format) && tracks.length > 0 && tracks.every((track, index) => {
          const expected = `Track ${index + 1}`;
          return track && track.name === expected && (!track.metadata || track.metadata.title === expected || track.metadata.trackTitle === expected);
        });
        return {
          name: game.name,
          path: game.path,
          format: game.format,
          coverUrl: game.coverUrl || '',
          gameInfo: game.gameInfo || undefined,
          trackCount: game.trackCount || tracks.length,
          coverDataUrl: '',
          syntheticTracks: generatedKssTracks ? true : undefined,
          tracks: generatedKssTracks ? [] : tracks.map((track) => stripTrack(track, {
            game: game.name || '',
            path: game.path || '',
            format: game.format || ''
          }))
        };
      };
      const hasGames = Array.isArray(pack.games) && pack.games.length > 0;
      const storedTracks = hasGames ? [] : (Array.isArray(pack.tracks) ? pack.tracks.map(stripTrack) : []);
      const storedGames = Array.isArray(pack.games) ? pack.games.map(stripGame) : [];
      const fallbackTitle = pack.archiveName ? baseName(pack.archiveName).replace(/\.[^.]+$/, '') : pack.title;
      return {
        ...pack,
        title: this.isFormatLabel(pack.title) ? fallbackTitle : pack.title,
        coverDataUrl: '',
        tracks: storedTracks,
        games: storedGames,
        unsupported: Array.isArray(pack.unsupported) ? pack.unsupported : [],
        support: Array.isArray(pack.support) ? pack.support : []
      };
    }

    serializableArchiveMetaCache() {
      const cache = this.archiveMetaCache || { version: ARCHIVE_META_VERSION, packsBySha: {}, quick: {} };
      cache.version = ARCHIVE_META_VERSION;
      if (!cache.packsBySha) cache.packsBySha = {};
      if (!cache.quick) cache.quick = {};
      const packsBySha = {};
      for (const [sha, pack] of Object.entries(cache.packsBySha)) {
        packsBySha[sha] = this.archivePackForStorage(pack);
      }
      return {
        version: cache.version,
        packsBySha,
        quick: cache.quick
      };
    }

    sanitizeJsonString(value) {
      let out = '';
      for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff) {
          const next = value.charCodeAt(i + 1);
          if (next >= 0xdc00 && next <= 0xdfff) {
            out += value[i] + value[i + 1];
            i++;
          } else {
            out += '\ufffd';
          }
          continue;
        }
        if (code >= 0xdc00 && code <= 0xdfff) {
          out += '\ufffd';
          continue;
        }
        out += (code < 0x20 || code === 0x7f) ? ' ' : value[i];
      }
      return out;
    }

    sanitizeJsonValue(value) {
      if (typeof value === 'string') return this.sanitizeJsonString(value);
      if (!value || typeof value !== 'object') return value;
      if (Array.isArray(value)) return value.map((item) => this.sanitizeJsonValue(item));
      const clean = {};
      for (const [key, item] of Object.entries(value)) {
        clean[this.sanitizeJsonString(key)] = this.sanitizeJsonValue(item);
      }
      return clean;
    }

    archiveMetaJsonToBase64(json) {
      const bytes = new TextEncoder().encode(json);
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    }

    saveArchiveMetaCache(options = {}) {
      if (this._scanningArchives && !options.immediate) {
        this._archiveMetaSavePending = true;
        return;
      }
      this.flushArchiveMetaCache();
    }

    flushArchiveMetaCache() {
      try {
        this._archiveMetaSavePending = false;
        const serializable = this.sanitizeJsonValue(this.serializableArchiveMetaCache());
        const json = JSON.stringify(serializable);
        if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeSaveArchiveMeta) {
          window.webkit.messageHandlers.nativeSaveArchiveMeta.postMessage({
            encoding: 'base64-json',
            data: this.archiveMetaJsonToBase64(json)
          });
        } else {
          try { localStorage.setItem('vgmplayNativeArchiveMeta', json); } catch (e) { console.error('[VGM Native] localStorage save failed', e); }
        }
      } catch (e) {
        console.error('[VGM Native] saveArchiveMetaCache failed', e);
      }
    }

    loadTrackMetaCache() {
      const fallback = { version: TRACK_META_VERSION, tracks: {} };
      const raw = window.VGMPLAY_NATIVE_TRACK_META;
      if (raw && raw.version === TRACK_META_VERSION && raw.tracks) return raw;
      try {
        const local = JSON.parse(localStorage.getItem('vgmplayNativeTrackMeta') || 'null');
        if (local && local.version === TRACK_META_VERSION && local.tracks) return local;
      } catch (e) {}
      return fallback;
    }

    saveTrackMetaCache() {
      const cache = this.trackMetaCache || { version: TRACK_META_VERSION, tracks: {} };
      cache.version = TRACK_META_VERSION;
      if (!cache.tracks) cache.tracks = {};
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeSaveTrackMeta) {
        window.webkit.messageHandlers.nativeSaveTrackMeta.postMessage(cache);
      } else {
        try { localStorage.setItem('vgmplayNativeTrackMeta', JSON.stringify(cache)); } catch (e) {}
      }
    }

    archiveQuickKey(entry) {
      const item = entry.item || {};
      return [this.rootUrl || this.rootName || '', entry.path || entry.name || '', item.sizeBytes || 0, item.mtime || 0].join('|');
    }

    trackQuickKey(entry) {
      const item = entry.item || {};
      return [this.rootUrl || this.rootName || '', entry.path || entry.name || '', item.sizeBytes || 0, item.mtime || 0].join('|');
    }

    rememberArchiveQuickKey(entry, sha) {
      if (!this.archiveMetaCache.quick) this.archiveMetaCache.quick = {};
      this.archiveMetaCache.quick[this.archiveQuickKey(entry)] = sha;
    }

    applyCachedArchivePreview(entry) {
      const sha = this.archiveMetaCache.quick && this.archiveMetaCache.quick[this.archiveQuickKey(entry)];
      const cached = sha && this.archiveMetaCache.packsBySha && this.archiveMetaCache.packsBySha[sha];
      if (!cached) return;
      this.applyArchiveMetadata(entry, cached, { expand: false, verified: false });
    }

    applyCachedTrackPreview(entry) {
      const cache = this.trackMetaCache && this.trackMetaCache.tracks;
      const cached = cache && cache[this.trackQuickKey(entry)];
      if (!cached) return;
      entry.metadata = {
        ...(entry.metadata || {}),
        ...(cached.metadata || {}),
        status: 'Playable'
      };
      entry.inspected = true;
      const tracks = Array.isArray(cached.tracks) ? cached.tracks : [];
      entry.pendingExpandable = false;
      if (tracks.length) {
        entry.metadata.trackCount = tracks.length;
        this.replaceChildren(entry.id, tracks.map((track, index) => this.cachedTrackPartFromMeta(entry, track, index)));
      }
    }

    cachedTrackPartFromMeta(parent, track, index) {
      const metadata = track && track.metadata ? track.metadata : {};
      const trackIndex = track && track.trackIndex != null ? track.trackIndex : index;
      const name = (track && track.name) || metadata.trackTitle || `Track ${trackIndex + 1}`;
      return {
        id: `${parent.id}:track:${trackIndex}`,
        parentId: parent.id,
        type: 'trackPart',
        name,
        format: parent.format,
        playable: true,
        inspectable: false,
        expanded: false,
        item: parent.item,
        path: parent.path,
        pendingTrackIndex: trackIndex,
        metadata: {
          ...(parent.metadata || {}),
          ...metadata,
          title: name,
          trackTitle: metadata.trackTitle || name,
          status: 'Playable',
          container: parent.name,
          trackNumber: trackIndex + 1
        },
        warnings: parent.warnings || []
      };
    }

    saveTrackMetadata(entry) {
      if (!entry || !entry.playable || entry.type === 'trackPart') return;
      if (!this.trackMetaCache) this.trackMetaCache = { version: TRACK_META_VERSION, tracks: {} };
      if (!this.trackMetaCache.tracks) this.trackMetaCache.tracks = {};
      const children = (this.children.get(entry.id) || []).filter((child) => child.type === 'trackPart');
      this.trackMetaCache.tracks[this.trackQuickKey(entry)] = {
        metadata: {
          ...(entry.metadata || {}),
          status: 'Playable'
        },
        tracks: children.map((child, index) => {
          const trackIndex = child.pendingTrackIndex != null
            ? child.pendingTrackIndex
            : ((child.metadata && child.metadata.trackNumber) ? child.metadata.trackNumber - 1 : index);
          return {
            name: child.name,
            trackIndex,
            metadata: {
              ...(child.metadata || {}),
              status: 'Playable'
            }
          };
        })
      };
      this.saveTrackMetaCache();
    }

    yieldToUI() {
      return new Promise((resolve) => setTimeout(resolve, 0));
    }

    openExternal(entry) {
      const path = entry.item && (entry.item.nativePath || entry.item.path || entry.item.url);
      if (!path) return;
      this.statusEl.textContent = 'Opening';
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeOpenFile) {
        window.webkit.messageHandlers.nativeOpenFile.postMessage({ path });
      } else if (window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage({ type: 'nativeOpenFile', path });
      } else {
        window.open(entry.item.url, '_blank');
      }
    }

    saveConfig() {
      try { localStorage.setItem('vgmplayNativeConfig', JSON.stringify(this.config)); } catch (e) {}
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeSaveConfig) {
        window.webkit.messageHandlers.nativeSaveConfig.postMessage(this.config);
      } else if (window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage({ type: 'nativeSaveConfig', config: this.config });
      }
    }

    clampLibraryWidth(width) {
      const max = Math.max(LIBRARY_MIN_WIDTH, Math.floor(window.innerWidth * 0.5));
      const value = Number(width) || LIBRARY_MIN_WIDTH;
      return Math.max(LIBRARY_MIN_WIDTH, Math.min(max, value));
    }

    applyLibraryWidth(width) {
      const clamped = this.clampLibraryWidth(width);
      if (this.libraryEl) {
        this.libraryEl.style.width = `${clamped}px`;
        this.libraryEl.style.flexBasis = `${clamped}px`;
      }
      this.config.libraryWidth = clamped;
      return clamped;
    }

    setupLibraryResizer() {
      if (!this.libraryResizerEl || !this.libraryEl || this._libraryResizerReady) return;
      this._libraryResizerReady = true;
      let dragging = false;
      const finish = () => {
        if (!dragging) return;
        dragging = false;
        document.body.classList.remove('native-resizing-library');
        this.saveConfig();
      };
      this.libraryResizerEl.addEventListener('pointerdown', (e) => {
        dragging = true;
        this.libraryResizerEl.setPointerCapture && this.libraryResizerEl.setPointerCapture(e.pointerId);
        document.body.classList.add('native-resizing-library');
        e.preventDefault();
      });
      this.libraryResizerEl.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const rect = this.root.getBoundingClientRect();
        this.applyLibraryWidth(e.clientX - rect.left);
      });
      this.libraryResizerEl.addEventListener('pointerup', finish);
      this.libraryResizerEl.addEventListener('pointercancel', finish);
      window.addEventListener('resize', () => {
        const before = this.config.libraryWidth;
        const after = this.applyLibraryWidth(before);
        if (after !== before) this.saveConfig();
      });
    }

    async fetchBytes(url) {
      console.log('[VGM Native] fetch bytes', url);
      let controller = null;
      let timer = null;
      const options = {};
      if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        options.signal = controller.signal;
        timer = setTimeout(() => controller.abort(), this.nativeStepTimeoutMs || 15000);
      }
      let response;
      try {
        response = await fetch(url, options);
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (!response.ok) throw new Error(String(response.status));
      const bytes = new Uint8Array(await response.arrayBuffer());
      console.log('[VGM Native] fetched bytes', url, bytes.length);
      return bytes;
    }

    ensureDir(path) {
      const parts = path.split('/').filter(Boolean);
      let cur = '';
      for (let i = 0; i < parts.length - 1; i++) {
        cur += '/' + parts[i];
        try {
          if (!FS.analyzePath(cur).exists) FS.mkdir(cur);
        } catch (e) {}
      }
    }

    togglePlay() {
      if (this._nativeAutoRequestToken || this._loadingTrack) {
        this.pauseCurrent();
        return;
      }
      if (!this.playingEntry || !this.player || !this.player.isVGMPlaying) {
        this.playCurrentOrSelected();
        return;
      }
      if (this.player.isPlaybackPaused) {
        this._manualStopRequested = false;
        this.player.play();
        this.ensureAndroidAudioOutput();
        this.statusEl.textContent = 'Playing';
        this.playBtn.textContent = 'II';
        this.playBtn.classList.add('active');
      } else {
        this.player.pause();
        this.statusEl.textContent = 'Paused';
        this.playBtn.textContent = '▶';
        this.playBtn.classList.remove('active');
      }
      this.sendNativeMediaState({ force: true, userTransport: true });
    }

    async playCurrentOrSelected() {
      if (this._nativeAutoRequestToken || this._loadingTrack) return;
      if (this.player && this.player.isVGMPlaying && !this.player.isPlaybackPaused) {
        this.sendNativeMediaState({ force: true });
        return;
      }
      const entry = this.playingEntry || (this.selectedId && this.byId.get(this.selectedId));
      if (!entry) {
        await this.playLastTrackState();
        return;
      }
      if (this.playingEntry && this.player && this.player.isVGMPlaying && this.player.isPlaybackPaused) {
        this._manualStopRequested = false;
        this._nativeMediaErrorMessage = '';
        this.player.play();
        this.ensureAndroidAudioOutput();
        this.statusEl.textContent = 'Playing';
        this.playBtn.textContent = 'II';
        this.playBtn.classList.add('active');
        this.sendNativeMediaState({ force: true });
        return;
      }
      if (entry.playable) {
        this.playEntry(entry);
        return;
      }
      await this.playLastTrackState();
    }

    pauseCurrent() {
      if (this._nativeAutoRequestToken || this._loadingTrack) {
        this.stop();
        return;
      }
      if (!this.playingEntry || !this.player || this.player.isPlaybackPaused) return;
      this.player.pause();
      this.statusEl.textContent = 'Paused';
      this.playBtn.textContent = '▶';
      this.playBtn.classList.remove('active');
      this.sendNativeMediaState({ force: true });
    }

    cancelPendingPlayback() {
      this._playSequence++;
      this._nativeCatalogSequence++;
      this._nativeAutoRequestToken = 0;
      this._loadingTrack = false;
      this.clearScheduledNativePrepareState();
    }

    stop({ publish = true } = {}) {
      const requestToken = this._nativeAutoRequestToken || this._nativePlayingRequestToken;
      if (window.VGMPLAY_ANDROID_PLAYER) window.__vgmPlaybackRequest = 0;
      this.cancelPendingPlayback();
      clearInterval(this.progressTimer);
      this._manualStopRequested = true;
      this._nativeMediaErrorMessage = '';
      if (this.player && this.player.stop) this.player.stop();
      this.statusEl.textContent = 'Stopped';
      this.playBtn.textContent = '▶';
      this.playBtn.classList.remove('active');
      this.fakeProgress = 0;
      this.updateProgress();
      if (publish) this.sendNativeMediaState({ force: true, stopped: true, requestToken, userTransport: true });
    }

    startFakeProgress() {
      clearInterval(this.progressTimer);
      this.fakeProgress = 0;
      this.timeTotalEl.textContent = '0:00';
      this.progressTimer = setInterval(() => {
        if (!this.player) return;
        if (!this.player.isVGMPlaying && !this.isNativeAudioProbablyActive()) {
          this.handleStoppedPlayback();
          return;
        }
        if (this.player.isPlaybackPaused) return;
        this.updateProgress();
      }, 250);
    }

    handleStoppedPlayback() {
      const p = this.player;
      if (!p || !this.playingEntry || this._manualStopRequested || this._nativeAdvancingAfterStop || this._loadingTrack) return;
      if (p.loopMode === 1 || p.usesSpcDrain?.()) return;
      const endKey = this.playingEntry.id;
      if (this._nativeEndedKey === endKey) return;
      this._nativeEndedKey = endKey;
      this._nativeAdvancingAfterStop = true;
      setTimeout(() => {
        this._nativeAdvancingAfterStop = false;
        this.nextTrack();
      }, 0);
    }

    updateProgress() {
      const p = this.player;
      const total = p && p.trackLengthSeconds ? p.trackLengthSeconds : 0;
      let current = this.currentPlaybackSeconds();
      const isTrackLooping = !!(p && p.loopMode === 1);
      if (!isTrackLooping && current > total && total > 0) current = total;
      this.timeTotalEl.textContent = total ? this.formatTime(total) : '0:00';
      this.timeCurrentEl.textContent = this.formatTime(current);
      this.progressEl.style.width = (!isTrackLooping && total) ? Math.min(100, (current / total) * 100) + '%' : '0';
      if (p && !p.usesSpcDrain?.() && p.trackLengthSeconds && !isTrackLooping && current >= total && !p.isPlaybackPaused) {
        if (this._loadingTrack) return;
        const endKey = this.playingEntry ? this.playingEntry.id : 'current';
        if (p.loopMode === 2 && this._nativeEndedKey !== endKey) {
          this._nativeEndedKey = endKey;
          this.nextTrack();
        } else if (p.loopMode !== 1 && this._nativeEndedKey !== endKey) {
          this._nativeEndedKey = endKey;
          this.nextTrack();
        }
      } else {
        this._nativeEndedKey = '';
        this.fakeProgress = current;
      }
      if (this.progressTrackEl) {
        this.progressTrackEl.classList.toggle('disabled', !(p && p.canSeek && p.canSeek()));
      }
      if (window.VGMPLAY_ANDROID_PLAYER && this.playingEntry && !this._manualStopRequested) {
        const now = Date.now();
        if (!this._lastAndroidProgressStateAt || now - this._lastAndroidProgressStateAt > 5000) {
          this._lastAndroidProgressStateAt = now;
          this.sendNativeMediaState({ force: true });
        }
      }
    }

    syncPlayState() {
      const p = this.player;
      if (!p) return;
      if (p.isPlaybackPaused) {
        this.playBtn.textContent = '▶';
        this.playBtn.classList.remove('active');
        this.statusEl.textContent = p.isVGMPlaying ? 'Paused' : 'Stopped';
      } else if (p.isVGMPlaying || this.isNativeAudioProbablyActive()) {
        this.playBtn.textContent = 'II';
        this.playBtn.classList.add('active');
        this.statusEl.textContent = 'Playing';
      }
      if (this.bassBtn) this.bassBtn.classList.toggle('active', !!p.bassBoostEnabled);
      if (this.reverbBtn) this.reverbBtn.classList.toggle('active', !!p.reverbEnabled);
      const randomMode = Number(p.randomMode) || 0;
      const randomTitle = randomMode === 2 ? 'Random all (R)' : (randomMode === 1 ? 'Random current game (R)' : 'Random off (R)');
      if (this.randomBtn) {
        this.randomBtn.classList.toggle('active', randomMode === 1);
        this.randomBtn.classList.toggle('blue-active', randomMode === 2);
        this.randomBtn.title = randomTitle;
      }
      if (this.loopBtn) this.loopBtn.classList.toggle('active', p.loopMode === 1);
      if (this.mobileBassBtn) this.mobileBassBtn.classList.toggle('active', !!p.bassBoostEnabled);
      if (this.mobileReverbBtn) this.mobileReverbBtn.classList.toggle('active', !!p.reverbEnabled);
      if (this.mobileRandomBtn) {
        this.mobileRandomBtn.classList.toggle('active', randomMode === 1);
        this.mobileRandomBtn.classList.toggle('blue-active', randomMode === 2);
        this.mobileRandomBtn.textContent = randomMode === 2 ? 'Random: All' : (randomMode === 1 ? 'Random: Game' : 'Random');
        this.mobileRandomBtn.title = randomTitle;
      }
      if (this.mobileLoopBtn) this.mobileLoopBtn.classList.toggle('active', p.loopMode === 1);
      if (this.progressTrackEl) this.progressTrackEl.classList.toggle('disabled', !(p.canSeek && p.canSeek()));
      this.syncMobilePlayerPanel();
      this.sendNativeMediaState();
    }

    applyVolume() {
      const value = this.volumeEl ? Number(this.volumeEl.value) : (this.config.volume || 80);
      if (this.player && this.player.masterGain && this.player.masterGain.gain) {
        this.player.masterGain.gain.value = Math.max(0, Math.min(1, value / 100));
      }
    }

    stabilizeNativeVolume(durationMs = 500) {
      this.applyVolume();
      const started = Date.now();
      clearInterval(this._volumeStabilizeTimer);
      this._volumeStabilizeTimer = setInterval(() => {
        this.applyVolume();
        if (Date.now() - started >= durationMs) {
          clearInterval(this._volumeStabilizeTimer);
          this._volumeStabilizeTimer = null;
        }
      }, 40);
    }

    isAncestorInspecting(entry) {
      let cur = entry && entry.parentId ? this.byId.get(entry.parentId) : null;
      while (cur) {
        if (cur.archiveInspecting) return true;
        cur = cur.parentId ? this.byId.get(cur.parentId) : null;
      }
      return false;
    }

    displayNameFor(entry) {
      if (!entry) return '';
      const showFilenames = !!this.config.showFilenames;
      let displayName = entry.name || '';
      if (!showFilenames && entry.metadata) {
        const m = entry.metadata;
        if (isArchiveEntry(entry)) {
          if (m.gameTitle || m.title) displayName = m.gameTitle || m.title;
        } else if (entry.type === 'track' || entry.type === 'archiveTrack') {
          const trackTitle = m.trackTitle || '';
          if (trackTitle) displayName = trackTitle;
        } else if (entry.type === 'trackPart' && entry.metadata && entry.metadata.trackTitle) {
          displayName = entry.metadata.trackTitle;
        }
      }
      return displayName;
    }

    flattenPlayableTree(parentId = 'root', options) {
      const list = this.visibleChildren(parentId, options);
      let result = [];
      for (const entry of list) {
        if (entry.playable || (options && options.includeUnindexedArchives && isArchiveEntry(entry) && !entry.archiveInspected)) {
          result.push(entry);
        }
        if (this.hasChildren(entry)) {
          result = result.concat(this.flattenPlayableTree(entry.id, options));
        }
      }
      return result;
    }

    playableEntries(options) {
      return this.flattenPlayableTree('root', options);
    }

    playAdjacentEntry(direction) {
      if (direction >= 0 && this.player && this.player.isRandomEnabled) {
        this.playRandomEntry();
        return;
      }
      const list = this.playableEntries();
      if (!list.length) return;
      const currentIndex = this.playingEntry ? list.findIndex((entry) => entry.id === this.playingEntry.id) : -1;
      let nextIndex;
      if (currentIndex < 0) {
        nextIndex = direction >= 0 ? 0 : list.length - 1;
      } else {
        nextIndex = (currentIndex + direction + list.length) % list.length;
      }
      const next = list[nextIndex];
      if (!next) return;
      this.selectedId = next.id;
      this.expandAncestors(next);
      this.renderTree();
      this.scrollEntryIntoView(next);
      this.playEntry(next);
    }

    randomScopeParentId(entry) {
      if (!entry) return 'root';
      if (entry.archiveParentId && this.byId.has(entry.archiveParentId)) return entry.archiveParentId;
      let cur = entry.parentId ? this.byId.get(entry.parentId) : null;
      let candidate = cur ? cur.id : 'root';
      while (cur && cur.parentId && cur.parentId !== 'root') {
        if (cur.type === 'archive' || cur.type === 'pack' || cur.type === 'archiveGame') return cur.id;
        candidate = cur.id;
        cur = cur.parentId ? this.byId.get(cur.parentId) : null;
      }
      return candidate || 'root';
    }

    randomPlayableEntries() {
      const mode = this.player ? Number(this.player.randomMode) || 0 : 0;
      if (mode === 1) {
        const scopeId = this.randomScopeParentId(this.playingEntry || (this.selectedId && this.byId.get(this.selectedId)));
        const scoped = this.flattenPlayableTree(scopeId);
        if (scoped.length) return scoped;
      }
      return this.playableEntries();
    }

    playRandomEntry() {
      const list = this.randomPlayableEntries();
      if (!list.length) return;
      const currentId = this.playingEntry && this.playingEntry.id;
      const candidates = list.length > 1 ? list.filter((entry) => entry.id !== currentId) : list;
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (!next) return;
      this.selectedId = next.id;
      this.expandAncestors(next);
      this.renderTree();
      this.scrollEntryIntoView(next);
      this.playEntry(next);
    }

    prevTrack() {
      this.playAdjacentEntry(-1);
    }

    nextTrack() {
      this.playAdjacentEntry(1);
    }

    toggleBass() {
      if (this.player && this.player.toggleBassBoost) {
        this.player.toggleBassBoost();
        this.syncPlayState();
      }
    }

    toggleReverb() {
      if (this.player && this.player.toggleReverb) {
        this.player.toggleReverb();
        this.syncPlayState();
      }
    }

    toggleRandom() {
      if (this.player && this.player.toggleRandomScope) {
        this.player.toggleRandomScope();
        this.syncPlayState();
        this.stabilizeNativeVolume(300);
        this.sendNativeMediaState({ force: true });
      }
    }

    toggleLoop() {
      if (this.player && this.player.toggleLoopMode) {
        this.player.toggleLoopMode();
        this.syncPlayState();
        this.stabilizeNativeVolume(500);
        this.sendNativeMediaState({ force: true });
      }
    }

    seekTo(seconds) {
      const p = this.player;
      if (!p || !p.seekTo) return false;
      try {
        if (!p.seekTo(seconds)) return false;
        this.updateProgress();
        this.sendNativeMediaState({ force: true });
        return true;
      } catch (error) {
        console.error('[VGM Native] Seek failed:', error);
        return false;
      }
    }

    formatTime(seconds) {
      const sec = Math.max(0, Math.floor(seconds || 0));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return m + ':' + (s < 10 ? '0' : '') + s;
    }

    formatSize(bytes) {
      const mb = bytes / (1024 * 1024);
      return (Math.round(mb * 10) / 10) + ' MB';
    }
  }

  function installWhenReady() {
    const player = window.vgmPlayInstance;
    if (!player) {
      setTimeout(installWhenReady, 50);
      return;
    }
    if (window.nativeLibraryApp) return;
    player.nativeMode = true;
    const app = new NativeLibraryApp(player);
    window.nativeLibraryApp = app;
    window.__vgmNativeLibraryApp = app;
    player._nativeLibraryApp = app;
    player.loadNativeLibraryIndex = (items, options) => app.loadIndex(items, options);
    window.loadNativeLibraryIndex = (items, options) => app.loadIndex(items, options);
    if (window.__pendingNativeLibraryPayload) {
      const payload = window.__pendingNativeLibraryPayload;
      window.__pendingNativeLibraryPayload = null;
      try {
        app.loadIndex(payload.items || [], payload.options || {});
      } catch (e) {
        console.error('[VGM Native] failed to load pending native library payload', e);
      }
    }
  }

  installWhenReady();
})();
