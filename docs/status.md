# Verified status and follow-up work

Reviewed 2026-11-15 from local source, build configuration, manifests, and CI.
This is a source-based baseline, not a claim that the current checkout builds or
plays every supported format. See [architecture.md](architecture.md) for the code
map and [../AGENTS.md](../AGENTS.md) for working instructions.

## What is implemented in source

- A web/extension player and a separate native library UI share the WASM dispatcher
  and Web Audio playback code. Native wrappers exist for macOS, Linux, Windows,
  and Android, with CI packaging jobs for all four.
- Integrated engines include SID, SSF, DSF, Hoot, MoonSound, tracker modules, MIDI,
  and the older VGM/KSS/GME/PSF/USF/streamed-audio paths. The README's engine table
  is incomplete relative to current CMake and C++ integration.
- Hoot ZIP recognition, intact archive staging, catalogue track enumeration, and
  embedded replay are present. This does not establish compatibility for all
  catalogue entries or parity with the standalone Hoot project.
- Web cache restoration, extension shared-cache messaging, deferred file loading,
  and native metadata persistence paths exist. They have different ownership and
  schemas; one successful cache path does not validate the others.
- Android has media service/browser and playback-engine-host code in addition to
  its visible WebView. Device/Android Auto behavior was not exercised in this review.

## Confirmed limitations and maintenance gaps

| Finding | Evidence and practical consequence |
| --- | --- |
| No USF seeking in this integration | `Seek()` in `src/vgmplay_glue.cpp` explicitly notes that lazyusf has no seek API; the USF path has no implementation there. |
| Several seek operations replay from the start | `Seek()` resets/renders forward for Hoot, KSS, SSF, DSF, SID, and MoonSound. Long seeks can require substantial synchronous work. PSF also has a reload fallback for backward seeks. |
| Hoot does not report reliable natural track end | `VGMEnded()` returns 0 for Hoot and assigns stopping/advancement responsibility to the JavaScript transport. Do not infer automatic end detection from successful audio rendering. |
| Audio rendering competes with main-thread work | `generateBuffer()` calls WASM on the main thread; only buffered output runs in the worklet. The worklet fills silence on underrun. Responsiveness/underrun effects require runtime measurement. |
| WASM codec coverage is narrower than upstream lists | Root CMake forces FFmpeg, MPEG/mpg123, CELT, G719, and Speex options off for Emscripten. Other engines may still handle overlapping formats. `FORMATS.md` alone cannot establish decoder availability. |
| Missing dependencies can prevent configuration | ATRAC9 is forced on and its target is checked; Hoot vendor sources, the compressed catalogue, and host `zstd` are required. Dependency setup extends beyond recursive submodules. |
| Patch failures can be masked by the shell script | `apply_patches.sh` does not enable fail-fast execution or check each top-level call; its final echo can return success after an earlier patch failure. CMake checks the script's final exit status, so inspect patch diagnostics. |
| CI WASM cache inputs omit build helper files | Its key hashes `CMakeLists.txt`, `FindZLIB.cmake`, `src`, `patches`, and module revisions/status; it does not include `cmake/`. A helper-only build change can reuse cached WASM. Verify a cache miss/rebuild when changing those helpers. |
| Emscripten version is not pinned in CI | `setup-emsdk` has no version input. README's 5.0.1 mention is historical; local build directory names are not an enforced toolchain contract. |
| Extension resource lists have drifted | Firefox's `web_accessible_resources` omits `.data` and several current installer/archive resources present in `web-assets.txt`; both manifests still list legacy archive filenames. This is a configuration mismatch; actual runtime breakage needs browser testing. |
| Background scripts are separate variants | Root, Chromium, and Firefox `background.js` differ. `prepare_for_usage.sh` copies shared assets, not these scripts. Do not overwrite one with another assuming equivalence. |
| No root automated regression suite | `package.json` has no scripts; CMake forces dependency test builds off. CI checks output existence and SSF compile flags, then packages/deploys. It does not establish audible playback or cache correctness. |
| `test_url.js` is not a usable test runner | It is a standalone URL experiment containing a literal backslash before a semicolon; Node syntax checking fails. It is not an npm test entry point. |
| Packaging helpers differ on missing assets | Shell sync warns/skips missing files, and desktop CMake treats missing files as optional; Android asset sync throws. Successful staging alone is insufficient to establish complete packaging. |

These findings were documented without changing runtime code or build scripts.

## Historical notes requiring revalidation

The local ignored `todo` file mentions Firefox behavior, mobile settings/info,
MoonSound seeking, KSS analyser performance, PSF seeking, offline wrappers,
cross-site caching, and loop/fade correctness. Treat these as leads, not confirmed
current bugs. Some entries are demonstrably stale: it requests SID support and
Linux/Windows apps, while those implementations now exist.

Module plans, dated Hoot stage reports, and `.kilo/plans/` can explain earlier
work but may describe another build, platform, or dependency revision. Prefer
the integration sources and repeatable observations when updating this document.

## Suggested next work

1. Establish a reproducible clean WASM build: record SDK/dependency versions,
   verify patch failures propagate, and include CMake helpers in the CI cache key.
2. Define a small playback smoke corpus spanning independent backends and
   companion-file archives. Check open, metadata, audible playback, pause/resume,
   supported seeks, switching, loop/fade/end, and error reporting.
3. Test Chromium and Firefox separately, reconcile accessible resources with
   actual imports/worker URLs, and verify extension-owned cache restoration across
   pages. Keep standalone page-origin cache expectations separate.
4. Exercise native wrappers with bundled and external libraries, persistence after
   restart, and offline launch. Include Android service playback and media controls;
   a desktop WebView test cannot validate those paths.
5. Refresh README build/format/platform coverage after those checks. Add regression
   checks around observed failures rather than converting historical TODOs directly
   into asserted requirements.

This is a proposed maintenance order, not a user-approved feature roadmap.

## Validation boundary for this documentation change

The review traced entry points, prototype installers, engine exports/dispatch,
audio/worklet messaging, archive routing, web/native persistence, asset manifests,
wrapper entry points, patching, and CI. Documentation paths/links and whitespace
were checked; `test_url.js` was syntax-checked to confirm its stated limitation.

No fresh WASM/native build, dependency fetch, browser playback, device test, or
cache mutation was performed. Existing engine artifacts/build directories are
not evidence of a successful build at this revision. The checkout already had
modified Android staged assets and dirty/untracked submodule contents before this
work; they were left untouched. This snapshot must not be used as a clean-tree or
release-readiness assertion.

## Android Auto next game

Android 0.2.1 exposes **Next game** as a MediaSession custom action. Android
Auto places it with the playback controls or in their overflow menu. The
action starts the first track of the next folder or archive game group in
library order and wraps after the final group. The Android emulator test
dispatches the action through MediaController, opens an unindexed MBM
archive, and verifies that the next press returns to the first group.
The existing Android playback-service regression also passed on the emulator.
The location on a physical Android Auto display still needs verification.

## Android Auto 0.2.2

The playback screen supports Previous game and offers a library link through
the subtitle on compatible displays. Android offers the system folder picker
once for Download/vgmplay_js and can reuse a previously granted read permission.

Native archive playback skips entries rejected by the decoder and tries the
remaining tracks within the same archive. Specific failures, such as a
missing ROM, still surface. MP4 files stay out of archive track lists, including
those restored from cached metadata. The WASM build does not use FFmpeg.

## Android Auto 0.2.3

The playback clock follows the samples consumed by the audio worklet. Silence
during a buffer underrun adds no progress. SPC playback advances when its
configured duration or decoder end is reached and the worklet has consumed
the remaining samples.

Android Auto can use Browse games at the top of the queue to select a game
without opening the full media browser. The current track continues while
switching views. Previous and Next game use distinct directional icons.

Android skips tracks that require a missing OPL4 ROM, trying the remaining
tracks in the same game first. MWM requirements are recorded during archive
indexing. For other tracks, the app records a missing OPL4 ROM when reported
by the decoder.
