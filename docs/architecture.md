# Architecture

Source review: 2026-11-15. This describes the checked-out implementation; it does
not establish that every format or wrapper works at runtime. For limitations and
the review's validation boundary, see [status.md](status.md). Working commands and
editing rules are in [../AGENTS.md](../AGENTS.md).

## Entry points and initialization

The application uses plain scripts and dynamically imported ES modules, without
a frontend bundler. [../index.html](../index.html) loads the web player;
[../native-index.html](../native-index.html) sets native flags and loads the
platform adapter, shared glue, and native library UI.

`vgmplay-js-glue.js` defines `VGMPlay_js`, auto-initializes it, and publishes
`window.vgmPlayInstance` and `window.vgmplay_js`. Its bottom-of-file `moduleSets`
table is the authoritative installer list. Installers accept the class and add
or override prototype methods before the instance is constructed.

The web set installs spectrum, UI, metadata, MIDI, layout, library, KSS,
archives, audio, queue, harvester, and cache behavior. The native set installs
only metadata, MIDI, KSS, archives, and audio; `vgmplay-native-library.js` supplies
its own library and transport interface. Shared class code remains in use by both.

The constructor configures `window.Module`, resource location, and
`onRuntimeInitialized`, then loads generated `vgmplay-js.js` unless the extension
has preloaded it. The callback marks `window.__VGM_RUNTIME_READY__`.
`checkEverythingReady()` shares `_initPromise`; the audio installer's `_doInit()`
waits for runtime/FS readiness, builds the Web Audio graph, wraps the C ABI with
`Module.cwrap`, and allocates render buffers. An imported module being available
and the engine/audio being ready are separate conditions.

## Runtime ownership

| Source | Responsibility |
| --- | --- |
| `vgmplay-js-glue.js` | Player state, startup, shared file processing/transport, ROM handling, standalone discovery, and fallback methods |
| `vgmplay-audio.js`, `vgmplay-audio-processor.js` | C ABI binding, main-thread rendering, worklet queue, audio graph, load serialization |
| `vgmplay-archives.js`, `archive-worker.js`, `unrar-worker.js` | Archive routing/extraction, worker jobs, Hoot pack handling |
| `vgmplay-queue.js`, `vgmplay-harvester.js` | Download queue, page URL discovery, size and automatic download handling |
| `vgmplay-library.js`, `vgmplay-cache.js` | Web game/track presentation, lazy cached file loading, persistence and restoration |
| `vgmplay-metadata.js`, `vgmplay-midi.js`, `vgmplay-kss.js` | Format metadata, MIDI/ROM behavior, KSS channels and analysis |
| `vgmplay-ui.js`, `vgmplay-layout.js`, `vgmplay-spectrum.js`, `vgmplay-standalone-ui.js`, `css/style.css` | Web UI, layout, visualizers, standalone presentation |
| `vgmplay-native-library.js`, `css/native-player.css` | Native library indexing, archive/track metadata, artwork, navigation, transport, platform bridge calls |
| `native-platform.js` | Android bridge adapter exposing message handlers expected by the native UI |
| `src/vgmplay_glue.cpp`, `src/miniaudio_impl.cpp` | Shared engine dispatcher, C API, format-specific state/rendering, decoder/converter implementation |

These boundaries are descriptive, not strict layers: shared methods and UI hooks
cross files. Search for all assignments to a method before modifying it.
`vgmplay-standalone-ui.js` exports a separate installer but is not in the default
`moduleSets` lists; packaging a script does not by itself activate its installer.

## File-to-audio path

1. Web input comes from file insertion/drop, harvested URLs, or standalone `dist/`
   discovery. Standalone discovery tries `dist/manifest.json` and directory listing
   logic. Native wrappers provide a library index and fetchable file URLs.
2. Archive handling generally uses `archive-worker.js` with the separate
   `libarchive.js`/`.wasm` runtime. RAR support has `unrar-worker.js` fallback;
   Chromium also has a background/offscreen extraction route. Extracted data is
   staged in the engine's Emscripten filesystem. Companion files must keep their
   relative paths so decoders can resolve referenced libraries/assets.
3. Hoot recognition checks the archive name against the bundled catalogue.
   A matched ZIP is preserved whole, registered as a multi-track game, and passed
   to the Hoot replay core. It must not follow ordinary ZIP track extraction.
4. `playFileFromFS()` uses `_withLoadLock` to serialize file loads. Logical
   multi-track filenames can include `|track=N`; C++ `parseTrackSuffix()` separates
   the suffix before dispatch. Index conventions still depend on the backend.
5. `OpenVGMFile()` in `src/vgmplay_glue.cpp` cleans up previous engine state and
   chooses the decoder. This is a single active playback context with global
   backend flags/objects, not a general multi-player engine.
6. `vgmplay-audio.js` calls `FillBuffer2` (or the KSS per-channel variant) on the
   main thread. `generateBuffer()` currently renders 2048 frames, takes fresh heap
   views, and copies planar float stereo into transferable arrays.
7. `_pumpBuffers()` sends chunks to the AudioWorklet via `postMessage`. The worklet
   consumes its queue and asks for more with `need-data` when fewer than six queued
   chunks remain. It emits silence on underrun. It does not run the WASM decoder.
8. The dry audio graph is worklet → bass filter → compressor → master gain →
   destination. A parallel convolver/reverb-gain path joins master gain; split
   analysers observe the master output. JavaScript and backend-specific status
   jointly control ending, fades, loops, and advancement.

## Engine dispatch and ABI

The executable source list, linked engines, exported functions, and memory flags
live in [../CMakeLists.txt](../CMakeLists.txt). The `OpenVGMFile`, `FillBuffer2`,
`Seek`, `VGMEnded`, metadata getters, and `cleanup` implementations in
`src/vgmplay_glue.cpp` define actual format behavior.

| Family | Engine selected by the integration |
| --- | --- |
| VGM/VGZ | libvgm |
| SPC, NSF/NSFE, GBS, GYM, HES, SAP, AY | game-music-emu |
| KSS and MSX sequence variants | libkss |
| PSF/minipsf; USF/miniusf | sexypsf; lazyusf |
| SSF/minissf; DSF/minidsf | ssfplay_tools; Highly Theoretical (built with SSF disabled) |
| SID/PSID/RSID | libsidplayfp with SIDLITE builder |
| Tracker modules | libopenmpt |
| MIDI | libADLMIDI or Munt, with ROM-dependent Munt initialization/fallback |
| MUS/LMP; MWM | libMusDoom; libmoonsound |
| APE; common audio streams | Monkey's Audio; miniaudio |
| Other streamed game audio | vgmstream, subject to compiled codec dependencies |
| Catalogue-recognized Hoot ZIP packs | embedded hoot_remake core |

This table is a routing map, not a compatibility guarantee. Extension allowlists,
metadata probes, archive handling, ROMs, companion files, and build flags also
determine whether a given file works. `FORMATS.md` is an upstream format reference,
not proof of this WASM build's complete codec coverage.

The JS ABI uses `Module.cwrap`, exported `_...` functions, and `FS`. Update the
CMake exports and JS binding signatures together when changing it. The engine
starts with 256 MiB of WASM memory and permits growth to 1 GiB. Heap views may
become stale after growth; render code intentionally creates fresh views.

## Persistence

The web cache uses `/cache/files` and `/cache/meta/metadata.json`, with web cache
schema version 3. `vgmplay-cache.js` restores from a storage bridge when available
or mounts IDBFS at `/cache` and uses `FS.syncfs`. Chromium shared-cache mode sends
`vgm-cache` messages to its extension background IndexedDB database
`vgmplay-cache-v1` (`meta` and `files` stores). Large/deferred cached files can be
loaded on demand. Ordinary page storage and extension-owned storage are distinct;
cross-origin sharing is not an automatic property of IDBFS. The cache module also
has optional `_storage` provider hooks; inspect actual provider installation
before assuming that route is active.

The native module set excludes the web cache installer. Its UI uses injected
initial state, platform save messages, and localStorage fallbacks for config,
archive metadata, track metadata, and last track. Current native archive metadata
version is 4 with accepted versions 4 and 6; track metadata version is 2. Native
archive staging also uses `/native-archives`. Native metadata changes require
considering wrapper persistence as well as the JavaScript cache objects.

## Platform wrappers and extension boundaries

- macOS: `desktop-app-mac/main.mm`, Cocoa/WKWebView, `vgmplay://` resource/file
  handling, injected native state and `webkit.messageHandlers` callbacks.
- Linux: `desktop-app-lin/main.c`, GTK3/WebKitGTK, native library commands and
  local resource loading.
- Windows: `desktop-app-win/main.cpp`, Win32/WebView2, startup script injection
  and WebMessage handling. WebView2 SDK is needed to build the wrapper.
- Android: Java sources under `desktop-app-android/app/src/main/java/com/vgmplay/nativeplayer/`.
  `MainActivity` hosts the visible WebView; `AndroidLibraryCatalog` indexes library
  content; `VGMPlayMediaBrowserService` manages media browsing/playback integration;
  `AndroidPlaybackEngineHost` creates a playback WebView for the service.
  `native-platform.js` adapts `AndroidBridge` to the UI's handler interface.
  Android Auto's Next game action starts the first track in the next folder
  or archive game group and wraps at the end. Unindexed archives can be
  opened by this action. Their entries stay out of the selectable track list
  until indexing discovers tracks.
- Chromium: `extension/manifest.json` selects `extension/background.js` as a
  service worker, plus a content harvester and offscreen document/worker support.
- Firefox: `ff_extension/manifest.json` selects its own background script. Its
  injection and resource configuration differ from Chromium's; parity is unverified.

These wrappers reuse WASM playback rather than building all audio engines into
the native host. Shared UI entry points do not imply identical bridge capabilities.

## Build products and packaging

Root CMake rejects a non-Emscripten toolchain and automatically runs
`apply_patches.sh`. Most libraries are subdirectories/static targets; OpenMPT is
built using its own Emscripten Makefile into `modules/openmpt/bin/libopenmpt.a`.
SID support uses checked-in generated driver blobs under `cmake/libsidplayfp-generated/`.

`cmake/HootLibrary.cmake` embeds a selected Hoot source set without its frontends,
checks vendor sources, uses Emscripten's SQLite port, and expands the compressed
catalogue with host `zstd`. The engine preloads it at `/hoot/hoot.sqlite` and also
preloads `files/` when populated. CMake patches generated loader TextDecoder use
through `cmake/PatchEmscriptenGlue.cmake`, then copies outputs to the root.

| Manifest/helper | Consumers |
| --- | --- |
| `web-assets.txt`, `scripts/sync_web_assets.sh` | Shared web resources copied into extensions and Pages staging |
| `web-desktop-assets.txt` | Additional Pages staging assets in current CI (the filename/comment is broader than its current usage) |
| `native-assets.txt`, `cmake/WebAssets.cmake` | Native desktop resources; prune obsolete web assets and copy native assets |
| `native-assets.txt`, Android `syncNativeAssets` task | Recreate Android asset directory before build |

`dist/` contains bundled music, not compiled application code. Native assets
include it. The Pages job generates its file manifest. Third-party archive JS/WASM
files are separate supplied assets; the root engine target does not rebuild them.

`.github/workflows/ci.yml` builds/caches WASM, stages extensions, deploys Pages,
builds all four app wrappers, and publishes a `latest` release. This is packaging
automation with limited structural checks, not an automated audio test harness.
