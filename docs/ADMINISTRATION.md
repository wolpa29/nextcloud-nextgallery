# Administration and technical reference

[Back to the overview](../README.md) · [Version history](CHANGELOG.md)

This guide keeps the detailed setup, usage and maintenance notes separate from the short project overview. For installations using predecessor app names, read the [migration guide](MERGE.md) before updating.

The server companion is AGPL-3.0-or-later. The separate proprietary Android app has its own licence and storage.

## Use

Open **NextGallery Server → Einstellungen → Galerien verwalten**, name a gallery, choose its Nextcloud folders and save. Use the gallery name in Gallery, Search or Map to switch collections. Each gallery has its own folders and saved previews; display, dates, theme and language settings are shared across the account. Folder dates are authoritative by default. **Einstellungen** exposes order, date groups, two to six columns, theme and language directly; changes save automatically. The compact **Darstellung** dialog shares the same gallery choices. **System** follows the Nextcloud theme, falling back to the operating system; explicit light/dark choices override it. Every signed-in user can open **KI-Verarbeitung** for their own runs, files and data. Administrators land directly in the server settings; **Galerie** remains available through its link. Model configuration is administrator-only, including the API. **Karte** shows media with GPS; **Offline** manages the selected gallery’s previews, up to 5,000 within a 300 MB budget.

Use **Offline → Gespeicherte Galerie ansehen** to display the saved collection directly, including inside the Android app. **Live öffnen** returns to the server. Reopening an offline URL requires a working Service Worker on the device. A downloadable single-file offline collection is also available; its reopening test is documented under validation.

Originals remain unchanged. Offline video entries show their thumbnail; original playback needs a connection. The Android Nextcloud client can expose NextGallery through an Android-only External sites menu entry. Responsive browser tests are not hardware/WebView tests.

Gallery folders and AI processing folders are separate. An account can have up to 20 galleries, each with up to 32 readable subfolders. Choose processing folders separately under **Meine Verarbeitung**. Changing models or prompts leaves completed descriptions and OCR intact. The file list can flag results from older file versions. See [reset scope and shared results](#shared-results-between-accounts) before requesting reanalysis.

## People recognition

An optional fourth pipeline groups photographs by people, without requiring names. Existing folder selections never opt in automatically. Administrators install and enable its isolated OpenCV runtime; users select People per folder and start their own run. Groups, corrections and deletion stay per account, independently of descriptions, OCR and image search. See [People setup, data ownership and model provenance](FACES.md).

## Video speech transcription

An optional fifth pipeline transcribes spoken video content locally and adds a separate speech search source. It is disabled by default and requires explicit per-folder opt-in. See [Audio setup, limits and preservation](AUDIO.md).

## AI administration and external embedding server

Administrators configure the models and services under **NextGallery → Einstellungen**. Users choose their own folders, exclusions and daily schedule under **Meine Verarbeitung → Ordner und Zeitplan**.

- Select 1–100 readable folders and up to 100 exclusions. Selecting `/` includes the whole account, including shares, group folders and external storage mounted below it. Exclusions override selections. Otherwise the most specific selected folder decides which pipelines run.
- Choose at least one pipeline per folder. Descriptions and visual search support photos and videos. OCR and People use images only. Video speech uses videos only. People and speech require explicit opt-in. Server-disabled pipelines stay unavailable.
- **Dateien** shows totals, progress, errors and filters for each pipeline. Deselecting a stage preserves its results and stops counting those files as pending. Pause a running or queued stage before changing its selection.

### Connection checks and credentials

**Verbindung prüfen** checks the unsaved endpoint and lists model IDs for descriptions and OCR. LM Studio can also report loaded instances, context size and vision support. A listed model may be unloaded. An OpenAI-compatible endpoint may omit load state altogether. The embedding check reads service capabilities and compares vector spaces. Neither check runs inference. To verify actual processing, choose a small test folder with a new synthetic file, start the intended pipeline and inspect its output and activity log.

A blank API key keeps the stored key. When the scheme, host or port changes, the admin form requires a replacement key or **Gespeicherten API-Key entfernen**. **Direct API clients must handle this themselves.** An omitted or empty `api_key` can reuse the previous key even when probing a new server. For each changed endpoint, send a replacement or set `clear_api_key: true` with an empty key. A probe does not save these changes.

### Workers and upgrades

The single `nextgallery-ai.service` supervises five independent workers for descriptions, OCR, embeddings, People and video speech. Each has its own queue, status, controls and daily completion marker. Different pipelines can run concurrently across accounts. Background model calls to the same hostname run one at a time. Waiting for the host does not consume the per-image time budget.

Under **Benutzerläufe**, administrators can suspend each pipeline separately. Allowing runs again leaves paused jobs paused. Changes to shared media limits require the affected workers to finish their current operation. Before an embedding model change, check compatibility. A confirmed global vector reset clears published vectors and shared and local vector caches. Automatic rebuilding is optional.

When upgrading from the combined worker, restart the existing service once. No additional systemd units are needed. Legacy requests and daily schedules are split under `control.lock`. OCR inherits the previous description pause state. The original `native.sqlite3` remains in place and its results populate `native-descriptions.sqlite3` and `native-ocr.sqlite3` without reanalysis. The embedding cache stays in place. Description and OCR publication uses a short account lock. Logs retain an account history with the pipeline kind on each event.

### External storage (NAS, SMB)

Nextcloud only notices changes made directly on a NAS when someone opens the folder or a scan runs. Until then NextGallery and the AI pipelines see the old state. A nightly scan keeps it current. Example for an SMB mount `/Familienfotos` of user `paul`:

```ini
# /etc/systemd/system/nextcloud-familienfotos-scan.service
[Service]
Type=oneshot
User=www-data
WorkingDirectory=/var/www/nextcloud
ExecStart=/usr/bin/php /var/www/nextcloud/occ files:scan --quiet --path=/paul/files/Familienfotos

# /etc/systemd/system/nextcloud-familienfotos-scan.timer
[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true
[Install]
WantedBy=timers.target
```

Enable it with `systemctl daemon-reload && systemctl enable --now nextcloud-familienfotos-scan.timer`. Run the scan once before the first AI run.

Moving or renaming files directly on the NAS can change their Nextcloud file IDs. A worker may need to read them again to check for reusable results. Moves within Nextcloud that preserve the file ID and ETag keep the current results.

### Shared results between accounts

**One Nextcloud file, multiple readers.** A file ID and its current ETag identify a version. Accounts that can open the same version use its existing descriptions, OCR, transcripts and compatible image vectors. Workers can skip downloading and analysing that version. This also applies when `ai_share_results` is disabled. Nextcloud permissions determine access. Removing a share ends the recipient’s access through that share.

**Separate copies with different IDs.** Workers read the bytes and calculate SHA-256. By default they can reuse a matching description, OCR result or image vector from another account through the shared content cache. Descriptions and OCR prefer the requested revision and can fall back to an older one. Vectors require the same embedding space. The lookup checks the requesting account’s selection, stage and file version. The worker receives model output and model information without the contributing account or file path. The server tracks the contributor for cleanup.

To disable this cross-account content cache, run the following command from the Nextcloud root. Existing results already adopted for other copies remain available.

```bash
sudo -u www-data php occ config:app:set nextgallery ai_share_results --value=no
```

**Reset scope.** Pause the relevant stage and wait for the current operation to finish. Under **Dateien**, a folder reset covers only selected files below that folder. Under **Meine Verarbeitung → Daten verwalten und löschen**, a full stage reset also covers files the account processed outside the current selection. Check the affected count before confirming. The worker needs to be online for a full reset. Original media and other stages stay intact.

For descriptions, OCR, speech and vectors, a private result can be deleted immediately. A shared file keeps its result until every account with access has requested deletion for that stage. A new publication clears earlier requests. Deleting an account preserves results other readers can still use. A full description, OCR or vector reset also withdraws that account’s contributions to the corresponding content cache. Starting a new run may still reuse a result that remains available.

**People recognition** uses a separate inference cache keyed by Nextcloud file ID, ETag and the exact face-detection configuration. It can skip both the download and model run for a shared file; identical copies with different IDs do not share this cache. Face positions and vectors are reusable, while groups, hidden status and corrections stay per account. Live read access and explicit folder opt-in are required. Reset/deletion withdraws that account's references and removes cached inference once the last reference is gone. This reuse has its own switch under **Server settings → People → Reuse face detection between accounts**, independent of the description/OCR/image-search sharing above. Until an administrator saves that choice, it follows `ai_share_results`. Turning it off removes the shared face cache at the next hourly cleanup; each account's own groups and corrections stay. See [People](FACES.md).

For an external PC, see the [step-by-step installation guide](EXTERNAL_EMBEDDING_SERVER.md) and [installer](../scripts/install-embedding-server.py). The installer starts a separate Gemma embedding service with Docker; LM Studio can continue serving descriptions alongside it. See [embedding architecture](EMBEDDINGS.md).

## Install from GitHub

Requires Nextcloud 32–35, PHP 8.2+ and its supported PHP version, its configured image/video preview providers, and a working Nextcloud cron. Server search also needs Python 3 with SQLite FTS5 trigram support and subprocess execution. The app bundles sqlite-vec 0.1.9 for Linux x86_64 and aarch64; it creates and updates each account’s search index automatically. See [SQL search setup and data preservation](SQL_SEARCH.md). Optional local FFprobe enriches video metadata.

1. Download `nextgallery.tar.gz` from the [latest GitHub release](https://github.com/wolpa29/nextcloud-nextgallery/releases/latest). The app archive already contains the built frontend; the generated GitHub source archives are for development.
2. Extract the archive into one of the app directories configured for your Nextcloud instance (usually `custom_apps`), so it contains `nextgallery/appinfo/info.xml`. For Docker or AIO, use the app directory inside the Nextcloud installation or its mounted volume. Ensure the files are readable by the Nextcloud web server.
3. From the Nextcloud root run `sudo -u www-data php occ app:enable nextgallery`, using your installation's web server user and `occ` invocation if different. Open **NextGallery Server → Gallery** in Nextcloud and choose your photo folders.

The gallery works without AI. To upgrade a manual installation, back up Nextcloud, replace the complete `nextgallery` app directory with the new archive and run `occ upgrade` from the Nextcloud root. Keep the database and Nextcloud data directory in place. Follow the [migration guide](MERGE.md) if upgrading from Chronicle or Media AI.

## Build and install

To build from source:

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix worker/lmstudio
npm run build
npm test
php tests/dates.php
```

Copy `appinfo`, `lib`, `templates`, `css`, `js`, `img` and `worker` to `apps/nextgallery`, set the usual app ownership, then run `occ app:enable nextgallery`. Frontend dependencies are bundled; no CDN is needed. There is no composer install step.

Installable archives also include the LM Studio SDK and its runtime dependencies. Build them with `python3 scripts/package-app.py OUTPUT` and verify the extracted worker with `python3 scripts/verify-worker-package.py OUTPUT/nextgallery-VERSION.tar.gz`. App updates must retain this runtime; otherwise a paused AI run starts and immediately pauses again when OCR tries to connect.

For a chosen user's configured folders:

```sh
sudo -u www-data php occ nextgallery:index USER --restart
```

Do not configure private folders for automated visual tests. `scripts/create-fixtures.py` generates a visibly marked synthetic demo collection without reading any personal media. `scripts/import-demo.php` refuses overwrites; optional `--resume` validates existing demo files by SHA-256 first.

See [research and tradeoffs](RESEARCH.md), [validation](VALIDATION.md), and [Android integration](ANDROID.md).

AGPL-3.0-or-later; third-party library and basemap licenses are recorded in [NOTICE](../NOTICE).

## Network source offer

For a public installation, offer the exact corresponding server source to network users under the AGPL. After building, run `python3 scripts/source-archive.py /private/output/nextgallery-server-VERSION-source.tar.gz` with the installed version, publish this server-only archive and configure `occ config:app:set nextgallery source_url --value=https://YOUR-HOST/nextgallery-server-VERSION-source.tar.gz`. The sidebar then includes a DE/EN download link. The archive contains original frontend/PHP sources, generated assets, build manifests/scripts and the bundled third-party library sources/licences; it contains no Android repository, credentials, generated sample photos or Git history. A private GitHub link alone is not a public source offer.

Synthetic retrieval comparisons, reports, saved vectors and verification scripts: [benchmarks](../benchmarks/README.md). Current model-transition and search behavior: [embeddings](EMBEDDINGS.md).
