# Version history

## 0.4.56 — 2026-12-29

- Administrators can edit image and video file sizes in MiB and the original image resolution limit in megapixels. The summary shows all three values. Existing saved limits are preserved.
- New installations default to 96 MiB and 100 MP per image. Face detection uses the configured pixel limit. Large JPEGs can be decoded at a reduced scale before face detection and for model overviews. OCR still uses original-resolution detail tiles.
- Restart the AI worker after updating. If a previous limit blocked files, adjust the limits under server settings and retry affected tasks in My processing. No index reset is required.

## 0.4.55 — 2026-12-29

- Video descriptions and image vectors can now use frames from Windows Media videos in ASF containers (.wmv and .asf) when the installed FFmpeg supports the codec.
- MPEG videos with a missing presentation timestamp can use the decoding timestamps to retain the last frame.
- The gallery recognises more video types, including WMV, MPEG transport streams, FLV and Ogg video. The viewer offers the original file for download when the browser cannot play it.
- Restart the AI worker after updating. Previously failed videos can be retried in the affected processing task. No conversion of the originals is needed.

## 0.4.54 — 2026-12-28

- The gallery puts more photos on screen and offers a calendar for jumping to a day in large collections. Search adds examples and a clear way back. The map can fit all locations in view and opens previews with the file name and date.
- Swipe between photos, zoom and pan in the viewer. File information, descriptions, recognised text and video transcript timestamps are available in the details panel.
- Correcting People assignments keeps the selected photo in view on small screens. Sharing controls wait for the current sharing status.
- Personal processing has direct access to the overview, files, folders and activity in the gallery. The five processing tasks show progress and actions together. Expand a file to see each step, with errors immediately visible.
- Gallery settings, offline storage, folder selection and dialogs have updated layouts for phones and desktops. The editor asks before discarding an unsaved gallery draft.

## 0.4.53 — 2026-12-28

- Server settings group related services and show their status at a glance. When image analysis and OCR use the same connection and return matching results, one expandable check shows the model details for both.
- Save and Discard stay in reach while you edit server or personal processing settings. Failed saves keep the draft available for another attempt.
- Updated spacing, labels and touch targets in the gallery, processing views and settings. Folder selection and dialog actions remain accessible on small screens and in landscape.
- The People view makes room for photos and suggestions. Re-sorting previews which photos stay and how many change assignments. When merging people, you can check the two groups side by side, reverse the direction or change the selection before confirming.
- Photos keep their preview while the original opens. If loading fails, the preview and the link to the original remain available.

## 0.4.52 — 2026-12-27

- Updated gallery navigation, dialogs and settings for narrow screens. The light and dark themes now follow the NextGallery Android app. Browser history restores the selected view and edits survive failed saves.
- Offline links and downloads stay with the selected gallery. Portable files exclude other galleries and content from open analysis or processing panels. Search cancels outdated requests and keeps image and video speech filters consistent.
- The Nextcloud admin settings work directly inside Nextcloud. Model checks offer a list of IDs. Changing the server in the form requires an explicit decision about a saved API key.
- Personal processing shows clearer controls, counts and filters for descriptions, OCR, image search, People and video speech. Improved handling of shared folders, numeric folder names, transcripts and large OCR inventories.
- Folder resets respect selection boundaries. Full resets include previously processed files. If access to a selected folder disappears before a reset runs, processing cancels the request and lets the user correct the selection.
- Improved recovery from model outages and interrupted responses, preserved completed work and tightened checks before rebuilding image vectors. Restart the NextGallery AI service after updating to pick up the worker changes.

## 0.4.51 — 2026-12-12

- Results belong to the file, not to the account that produced them. Resetting deletes a result right away only where no other account can open the file. For a file other accounts can also open, the reset is recorded and the result is deleted once every account with access has reset it; until then it stays usable for everyone. A new result of the file clears earlier requests. Deleting an account keeps results of files other accounts can open. Who can open a file comes from Nextcloud's mount cache (home, shares, group folders, external storages).
- Adopting another account's People sorting no longer waits for the gallery index: it covers every shared photo the account can open in the gallery's folders right away; photos appear in People as soon as they are indexed. The list of shared sortings uses the same check.


## 0.4.50 — 2026-12-12

- Store AI results once per file version. Descriptions, OCR, speech transcripts and image vectors of a file are kept once, under the account that produced them, and used by every account that can read the file (shares, group folders, external storages): in search, the Android app, file details, processing counts and the workers' inventories. Nothing is copied between accounts and no file is downloaded or analysed twice. Each account's own result for the current version is preferred.
- Replace the copy-based adoption of 0.4.49 (`occ nextgallery:ai-adopt-shared` and its background jobs). The upgrade removes the copies it made, and other duplicates of the same file version, keeping the first producer, and rebuilds the search indexes.
- Run the gallery and search index job outside the server's maintenance window. As a time-insensitive job it only ran at night where a maintenance window is configured, so new accounts, new photos and new results were not browsable or searchable until the next night, and People sorting could only be adopted for already indexed photos.
- The processing page shows how many files of the selection are ready, whoever produced the results; deleting still removes only the account's own results.


## 0.4.49 — 2026-12-12

- Descriptions, OCR and image vectors that another account already published for the very same Nextcloud file were copied into the account on the server (superseded in 0.4.50).
- Fix the AI folder selection for shared and group folders: the scope used the folder's path inside the mount instead of its real location, so a selected share also listed the owner's other folders and trash in the processing inventory (file access itself was always checked and refused). Exclusions inside shared folders now apply as well.
- A selected folder, including `/`, now also covers shares, group folders and external storages mounted below it, as the account sees them in Files. Exclusions apply there too. Before, `/` covered only the account's own storage, so a mounted family folder had to be selected separately.


## 0.4.48 — 2026-11-18

- Add German and English App Store descriptions, screenshots of the server gallery, and links to the Android app and documentation.

## 0.4.47 — 2026-11-18

- Publish the first signed Nextcloud App Store release.
- Limit the JavaScript heap of the optional LM Studio SDK subprocess to 256 MiB per request. LM Studio SDK still depends on Zod 3, so the upstream advisory remains open for this transport.

## 0.4.46 — 2026-10-25

- Online search results from the vector index report the embedding similarity (`search_match.similarity`, cosine similarity of the closest frame, rounded to four decimals) for every hit whose sources include `embedding`. Text-only hits carry no value. Existing search session stores gain the column automatically.

## 0.4.45 — 2026-10-24

- After re-sorting a person that does not appear in the gallery, the view returns to the overview instead of showing the emptied person; the same happens when a re-sort leaves a person without photos.
- A person marked as not appearing in the gallery also loses faces that are shown there but cannot be compared (for example after a file changed); each becomes its own new person.


## 0.4.44 — 2026-10-24

- Add „{Name} ist in dieser Galerie nicht zu sehen“ to re-sorting a person: every face of the person in the current gallery, including its own corrections and selected photos, is distributed without the person as a target; faces without a clear match become new unnamed people. The moved faces may not join the person again until the undo. The person in other galleries is unchanged.


## 0.4.43 — 2026-10-24

- Re-sorting a person accepts up to 10,000 faces instead of 3,000; the limit counts faces including small or blurry ones, which the photo count of a person does not show. Later rounds compare only with the newly added reference faces and new people are pre-selected by their average face, roughly halving the time for large people.
- The re-sort dialog says that comparing many photos can take up to a minute, and the limit message names the number of faces.


## 0.4.42 — 2026-10-24

- Add **Neu sortieren** to a person's view: the automatically assigned photos of the person in this gallery are compared again with all other people and moved only on a clear match (mean of the three closest faces at the assignment threshold, 0.03 ahead of the next person). Own corrections, confirmed and selected photos stay as the reference. A preview lists where the photos would go; photos without a clear match stay or, on request, form new unnamed people. One undo returns everything.
- Moving or separating selected photos of a person keeps the loaded photo list and scroll position: the remaining photos move up and the end is refilled, instead of reloading the first page.


## 0.4.41 — 2026-10-23

- Ask for confirmation before adopting another user's people sorting: the dialog names the source and the number of shared photos and warns that the own sorting on those photos, including manual corrections, is replaced completely.
- Shift+click selects a range in People: photos of a person and person cards in selection mode, from the last clicked item to the Shift-clicked one.
- Returning from a person to the People overview keeps every page loaded with "Weitere Personen laden" and the scroll position, instead of falling back to the first 60 people.
- Sort People with named people first in alphabetical order, then unnamed people by photo count; editing a person no longer moves it to the top.
- Add „Kenne ich nicht“ to unnamed suggestions in a person's view: it moves the suggested person to „Unbekannte Personen“ and can be undone.


## 0.4.40 — 2026-10-23

- Add an optional fifth, independent video speech pipeline using local faster-whisper, with explicit folder opt-in, transcript timestamps, isolated controls and selective deletion.
- Include spoken content in text search and add a separate transcript-only source.
- Preserve existing pipeline state and analyses when upgrading; default audio processing stays off. Pin the compatible PyAV runtime and model revisions.

[Back to the overview](../README.md) · [Administration](ADMINISTRATION.md)

Historical notes moved from the original README. This is a partial history; see the [commit history](https://github.com/wolpa29/nextcloud-nextgallery/commits/main/) for newer changes.

| Version | Android companion | Legal revision | Technical changes | Legal changes |
| --- | --- | --- | --- | --- |
| 0.4.39 | Companion changes retain optional person names online and offline; capability discovery is optional and bounded | No new external processing | Repair Nextcloud 32 schema names with a preservation migration; atomic browser offline updates; retain timeline content and retry failed pages; viewer continuation; scoped search invalidation and fair background builds; retained catalogs after partial storage failures; mandatory browser/People CI; repeatable relevance and load evaluation. Compact dismissible processing hint and responsive large-text navigation. | None. |
| 0.4.32 | Native client unchanged | No new external processing | While working through suggestions, “I don't know them”, Hide, Merge and Confirm continue with the next person with an open suggestion instead of returning to the overview. | None. |
| 0.4.31 | Native client unchanged | No new external processing | Face frames on the square photo tiles of a person now account for the cover crop of landscape and portrait photos, so they sit on the face as in the full-image inspector. | None. |
| 0.4.30 | Native client unchanged; People subjects additionally return `suggestion_count` and `best_similarity` | No new external processing | People cards with open suggestions carry a “Suggestion” badge. Filtered, rare and suggestion lists put people with open suggestions first, most similar first. **Next suggestion** in the person view opens the next person with an open suggestion; assigning filtered faces moves on to it automatically. | None. |
| 0.4.29 | Native client unchanged; `subjects/{id}/similar` additionally returns `subject.filtered_count` | No new external processing | Merge suggestions for filtered faces: a group with only small or blurry faces is compared with strong groups (two or more good faces) at the assignment threshold, never with other filtered faces, and offered under “Possibly the same person” in the filtered view. Assigning moves the filtered faces into the known person and confirms them. | None. |
| 0.4.28 | Native client unchanged; People subjects additionally return `good_count`; new `subjects/bulk-action` endpoint | No new external processing | Multi-select in the People overview: select several people (or all loaded) and move them to “Unknown people”, hide, show or mark them as known in one transaction with a single undo. In the filtered view, groups that also have good photographs in the main view are excluded from bulk actions. | None. |
| 0.4.25 | Native client unchanged; People subjects additionally return `label`, `stranger`, `cover_file_id`, `cover_box` and `filter_counts` | No new external processing | People UX overhaul: full-image context preview with marked face box, photo inspector before merging, visible merge selection with comparison bar, one-click undo, naming, custom covers, “Unknown people” collection, moving photos to an existing person, filter explanations and counts. Opt-in sharing/adoption of person sorting between accounts for files both can read. Folder- and file-scoped resets of AI results. | Sorting is only shared after explicit opt-in and only adopted for files the adopting account can read itself. |
| 0.4.24 | Native People API for Android 0.8.0: explicit mobile roots, offline snapshots and person filters in native search | Android disclosure revision 2026-10-20.1 | Read-only person browsing and bounded snapshot downloads; current permissions/ETags, hidden/quality filters, date-aware media paging and person-bound search tokens. Recognition workers and existing canonical AI data remain unchanged. | Optional local face previews and photograph assignments; no models or face vectors exposed to the phone. |
| 0.4.23 | Versioned `subjects/{id}/similar` endpoint and `suggested` filter added; existing calls unchanged | Separate administrator switch for face-inference reuse | Merge suggestions from group centroids after each complete People run, with "different person" decisions that survive later runs and follow merges. People counts use the gallery index; only returned media and covers are checked live, which keeps large libraries responsive. Face crops and lists fail closed without a verifiable home folder. | Face reuse no longer depends on the general result-sharing switch once an administrator chooses; until then it follows it. Turning it off removes the shared face cache at the next cleanup. |
| 0.4.22 | People media accepts the optional quality-view filter | No external processing added | Per-account relative face-size, sharpness and photograph-count filters; weak faces remain inspectable and do not anchor grouping; manual confirmation overrides quality exclusions. Shared raw inference retains the metric while groups stay private. | None. |
| 0.4.21 | Native client unchanged | File-scoped face inference reuse; personal groups remain isolated | Reuse face positions and vectors for the same authorized file version and inference settings. Account-specific groups/corrections, reference-aware deletion and compatible legacy results retained. | Sharing is covered by the existing administrator result-sharing setting; no external processing added. |
| 0.4.20 | Versioned People API added; native client unchanged | Explicit opt-in; account-isolated face data | Independent YuNet/SFace People pipeline, anonymous groups, immediate corrections, protected on-demand crops, generation-safe reset and account cleanup. Existing folder defaults and three AI pipelines retained. | Model licenses and incomplete training provenance documented in FACES.md; no blanket compliance assurance. |
| 0.4.17 | Optional frozen-page tokens added; previous clients remain compatible | No new external data recipient | Embedded per-account SQLite FTS5/sqlite-vec search; bounded exports and page metadata, native SQL cosine ranking with video-frame maximum, stable pagination, live permission/ETag checks, lexical fallback. Canonical AI results and Files sidebar integration retained. | No policy revision in this change. |
| 0.4.9 | Native app unchanged | No policy or legal change | Central pause for all user runs; confirmed global vector/cache reset with optional automatic embedding rebuild; retain vectors only after a matching vector-space check; synthetic comparison data and scripts under benchmarks/. | None. |
| 0.4.8 | Native app unchanged | No policy or legal change | Central admin model settings; personal folders, exclusions and schedules; separate description/vector inventory counts and filters; confirmed model changes across accounts; automatic replacement of old file vectors after successful publication; accessible responsive dialogs and consistent light/dark UI. | None. |
| 0.4.5 | Native app unchanged | No policy or legal change | Optional hybrid image-vector search, managed LiteRT/full Gemma CPU models, explicit installation/removal and vector-rebuild confirmation. | None. |
| 0.4.1 | Native app unchanged | No policy or legal change | Direct autosaving settings and theme/language choices, synchronized display controls, explicit-theme fixes, and prominent AI entry on desktop and mobile. | None. |
| 0.4.0 | Native app unchanged | No policy or legal change | Named galleries with shared settings/offline management, centered dialogs, native column controls and fast-scroll context. Existing AI analyses never overwrite; model changes apply only to missing analyses, full reset requires an explicit count-aware confirmation. | None. |
| 0.3.1 | Native app unchanged | No policy or legal change | Shared native light/dark palette, navigation, surfaces and controls across gallery, search, map, offline, settings, viewer, AI workspace and Files metadata; responsive access to AI settings. | None. |
| 0.1.4 | 0.4.0 / code 6 | 2026-10-05.1 (Android) | Rename to NextGallery Server; retain predecessor app ID; expose original capture evidence and mtime/size for offline date changes. Android extension is optional. | Clarify separate AGPL server licensing and optional processing on the user's Nextcloud. |
| 0.1.5 | 0.4.1 / code 7 | 2026-10-05.2 (Android) | Nextcloud 35 search-query compatibility; package English template translations with runtime files; optional corresponding-source link. Verified on Nextcloud 32.0.5 and 35.0.1; 33/34 not individually exercised. | Exact AGPL server source offer for public synthetic review service; proprietary Android code is separate. |
| 0.3.0 | Updated endpoints; client update required | No forced-update or publication | Canonical nextgallery ID, namespace, tables, worker service and APIs; verified data migration; no redirects. | Names and server licence references updated. |
| 0.2.0 | Existing native clients unchanged | No Android policy change | Merge Media AI and gallery, preserve data/routes via optional compatibility adapter, shared lexical search and viewer AI details; portable AI storage. | Unified server source includes AI worker and adapter. |
