<?php
script('nextgallery','ai-i18n');script('nextgallery','ai-user');style('nextgallery','ai-admin');style('nextgallery','ai-branding');
?>
<div id="media-ai-user" class="mai mai-user">
 <div id="mai-personal-scroll" tabindex="-1">
 <div class="mai-header"><div><h2 id="mai-page-title">Meine Verarbeitung</h2><p id="mai-page-subtitle" class="mai-muted"></p></div></div>
 <div id="mai-message" role="status" aria-live="polite"></div>
 <section id="mai-pipeline-status" data-user-view="overview">
  <div class="mai-selection-bar"><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18"/></svg><div><strong id="mai-selection-title">Ordner und Zeitplan</strong><p id="mai-selection" class="mai-muted"></p></div><button type="button" id="mai-user-edit-selection">Ordner auswählen</button></div>
  <div class="mai-title"><h3>Verarbeitungen</h3><span id="mai-online" class="mai-badge">Verbinde …</span></div>
  <div class="mai-processing-options">
   <section class="mai-processing-card" data-task="descriptions" aria-labelledby="mai-descriptions-title">
    <div class="mai-task-header">
     <h3 id="mai-descriptions-title"><button type="button" class="mai-task-toggle" data-task-details="descriptions" aria-controls="mai-descriptions-details" aria-expanded="false" title="Details anzeigen"><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 4-5 5 6"/></svg>Beschreibungen</button></h3>
     <div class="mai-task-meta"><span data-task-state></span><span class="mai-stock"><strong id="mai-description-count" class="mai-data-count">—</strong> verfügbar</span></div>
    </div>
    <p id="mai-description-progress" role="status"></p>
    <div class="mai-pipeline-controls" tabindex="-1" role="group" aria-labelledby="mai-descriptions-title">
     <button type="button" data-start="descriptions" class="primary" disabled>Beschreibungen starten</button>
     <button type="button" class="primary" data-user-action="pause" data-kind="descriptions" hidden disabled>Pausieren</button>
     <button type="button" class="primary" data-user-action="resume" data-kind="descriptions" hidden disabled>Fortsetzen</button>
     <button type="button" data-user-action="retry" data-kind="descriptions" hidden disabled>Fehler erneut versuchen</button>
    </div>
    <div class="mai-run-surface"><p id="mai-current" role="status"></p><p id="mai-queue-hint" class="mai-muted"></p></div>
    <div id="mai-descriptions-details" class="mai-task-detail mai-muted" hidden><p class="mai-muted">Dateien mit Beschreibung, Tags und Objekten.</p><p id="mai-last" class="mai-muted"></p></div>
   </section>
   <section class="mai-processing-card" data-task="ocr" aria-labelledby="mai-ocr-title">
    <div class="mai-task-header">
     <h3 id="mai-ocr-title"><button type="button" class="mai-task-toggle" data-task-details="ocr" aria-controls="mai-ocr-details" aria-expanded="false" title="Details anzeigen"><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4M9 9h6m-3 0v7"/></svg>Texterkennung</button></h3>
     <div class="mai-task-meta"><span data-task-state></span><span class="mai-stock"><strong id="mai-ocr-count" class="mai-data-count">—</strong> verfügbar</span></div>
    </div>
    <p id="mai-ocr-progress" role="status"></p>
    <div class="mai-pipeline-controls" tabindex="-1" role="group" aria-labelledby="mai-ocr-title">
     <button type="button" data-start="ocr" class="primary" disabled>Texterkennung starten</button>
     <button type="button" class="primary" data-user-action="pause" data-kind="ocr" hidden disabled>Pausieren</button>
     <button type="button" class="primary" data-user-action="resume" data-kind="ocr" hidden disabled>Fortsetzen</button>
     <button type="button" data-user-action="retry" data-kind="ocr" hidden disabled>Fehler erneut versuchen</button>
    </div>
    <div class="mai-run-surface"><p id="mai-ocr-current" role="status"></p><p id="mai-ocr-queue-hint" class="mai-muted"></p></div>
    <div id="mai-ocr-details" class="mai-task-detail mai-muted" hidden><p class="mai-muted">Bilder mit abgeschlossener Texterkennung.</p><p id="mai-ocr-last" class="mai-muted"></p></div>
   </section>
   <section class="mai-processing-card" data-task="embeddings" aria-labelledby="mai-embeddings-title">
    <div class="mai-task-header">
     <h3 id="mai-embeddings-title"><button type="button" class="mai-task-toggle" data-task-details="embeddings" aria-controls="mai-embeddings-details" aria-expanded="false" title="Details anzeigen"><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10.5h5m-2.5-2.5v5"/></svg>Bildsuche</button></h3>
     <div class="mai-task-meta"><span data-task-state></span><span class="mai-stock"><strong id="mai-vector-count" class="mai-data-count">—</strong> verfügbar</span></div>
    </div>
    <p id="mai-vector-progress" role="status"></p>
    <div class="mai-pipeline-controls" tabindex="-1" role="group" aria-labelledby="mai-embeddings-title">
     <button type="button" data-start="embeddings" class="primary" disabled>Bildsuche vorbereiten</button>
     <button type="button" class="primary" data-user-action="pause" data-kind="embeddings" hidden disabled>Pausieren</button>
     <button type="button" class="primary" data-user-action="resume" data-kind="embeddings" hidden disabled>Fortsetzen</button>
     <button type="button" data-user-action="retry" data-kind="embeddings" hidden disabled>Fehler erneut versuchen</button>
    </div>
    <div class="mai-run-surface"><p id="mai-embedding-current" role="status"></p><p id="mai-embedding-queue-hint" class="mai-muted"></p></div>
    <div id="mai-embeddings-details" class="mai-task-detail mai-muted" hidden><p id="mai-vector-count-hint" class="mai-muted">Bilder und Video-Standbilder, auch ohne Beschreibung.</p><p id="mai-embedding-last" class="mai-muted"></p></div>
   </section>
   <section class="mai-processing-card" data-task="faces" aria-labelledby="mai-faces-title">
    <div class="mai-task-header">
     <h3 id="mai-faces-title"><button type="button" class="mai-task-toggle" data-task-details="faces" aria-controls="mai-faces-details" aria-expanded="false" title="Details anzeigen"><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="8" r="4"/><path d="M3 20v-1a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v1m0-16a4 4 0 0 1 0 8m2 3a5 5 0 0 1 2 4v1"/></svg>Personen</button></h3>
     <div class="mai-task-meta"><span data-task-state></span><span class="mai-stock"><strong id="mai-faces-count" class="mai-data-count">—</strong> verfügbar</span></div>
    </div>
    <p id="mai-faces-progress" role="status"></p>
    <div class="mai-pipeline-controls" tabindex="-1" role="group" aria-labelledby="mai-faces-title">
     <button type="button" data-start="faces" class="primary" disabled>Personenerkennung starten</button>
     <button type="button" class="primary" data-user-action="pause" data-kind="faces" hidden disabled>Pausieren</button>
     <button type="button" class="primary" data-user-action="resume" data-kind="faces" hidden disabled>Fortsetzen</button>
     <button type="button" data-user-action="retry" data-kind="faces" hidden disabled>Fehler erneut versuchen</button>
    </div>
    <div class="mai-run-surface"><p id="mai-faces-current" role="status"></p><p id="mai-faces-queue-hint" class="mai-muted"></p></div>
    <div id="mai-faces-details" class="mai-task-detail mai-muted" hidden><p class="mai-muted">Geprüfte Fotos, auch ohne erkanntes Gesicht. Erkannte Personen findest du in deiner Galerie.</p><p id="mai-faces-last" class="mai-muted"></p><a id="mai-faces-link" class="ch-button" href="<?php p(!empty($_['galleryUrl']) ? $_['galleryUrl'].'#people' : '#people'); ?>" hidden>Erkannte Personen ansehen</a></div>
   </section>
   <section class="mai-processing-card" data-task="audio" aria-labelledby="mai-audio-title">
    <div class="mai-task-header">
     <h3 id="mai-audio-title"><button type="button" class="mai-task-toggle" data-task-details="audio" aria-controls="mai-audio-details" aria-expanded="false" title="Details anzeigen"><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/></svg>Videoton</button></h3>
     <div class="mai-task-meta"><span data-task-state></span><span class="mai-stock"><strong id="mai-audio-count" class="mai-data-count">—</strong> verfügbar</span></div>
    </div>
    <p id="mai-audio-progress" role="status"></p>
    <div class="mai-pipeline-controls" tabindex="-1" role="group" aria-labelledby="mai-audio-title">
     <button type="button" data-start="audio" class="primary" disabled>Videoton starten</button>
     <button type="button" class="primary" data-user-action="pause" data-kind="audio" hidden disabled>Pausieren</button>
     <button type="button" class="primary" data-user-action="resume" data-kind="audio" hidden disabled>Fortsetzen</button>
     <button type="button" data-user-action="retry" data-kind="audio" hidden disabled>Fehler erneut versuchen</button>
    </div>
    <div class="mai-run-surface"><p id="mai-audio-current" role="status"></p><p id="mai-audio-queue-hint" class="mai-muted"></p></div>
    <div id="mai-audio-details" class="mai-task-detail mai-muted" hidden><p class="mai-muted">Videos mit gesprochenen Inhalten und Transkripten.</p><p id="mai-audio-last" class="mai-muted"></p></div>
   </section>
  </div>

  <div id="mai-user-rebuild" class="mai-policy" hidden><strong>Bildvektoren neu aufbauen</strong><p>Der Administrator hat das Embedding-Modell geändert. Vor dem nächsten Bildsuch-Lauf bestätigst du den Neuaufbau. Alte Vektoren werden nach erfolgreichem Ersatz automatisch entfernt. Beschreibungen und Originale bleiben erhalten.</p></div>
  <details class="mai-data-section"><summary>KI-Daten zurücksetzen</summary><p class="mai-muted">Ein Zurücksetzen gilt auch außerhalb deiner Ordnerauswahl. Deine Fotos und Videos bleiben erhalten.</p><div class="mai-actions"><button type="button" data-delete="descriptions" class="mai-model-remove" disabled>Beschreibungsdaten löschen</button><button type="button" data-delete="ocr" class="mai-model-remove" disabled>Erkannten Text löschen</button><button type="button" data-delete="embeddings" class="mai-model-remove" disabled>Bildvektoren löschen</button><button type="button" data-delete="faces" class="mai-model-remove" disabled>Personendaten löschen</button><button type="button" data-delete="audio" class="mai-model-remove" disabled>Videoton-Daten löschen</button></div></details>
  <p id="mai-search-index-status" class="mai-muted" role="status"></p>
 </section>
 <section id="mai-library" data-user-view="library" hidden>
  <div class="mai-library-toolbar">
   <label class="mai-search"><span>Dateien suchen</span><input id="mai-user-search" type="search" maxlength="200" placeholder="Dateiname oder Pfad"></label>
   <button id="mai-user-toggle-filters" type="button" aria-controls="mai-user-filters" aria-expanded="false" title="Filter" aria-label="Filter"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h6m4 0h6M4 17h10m4 0h2M10 4v6m4 4v6"/></svg><span>Filter</span><strong hidden></strong></button>
   <button type="button" id="mai-user-library-refresh" class="mai-refresh" title="Aktualisieren" aria-label="Aktualisieren"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6v5h-5M4 18v-5h5m-4.9 0A8 8 0 0 0 18 18m2-7A8 8 0 0 0 6 6"/></svg></button>
   <div id="mai-user-filters" role="group" aria-label="Nach Verarbeitung filtern">
     <label>Beschreibungen<select id="mai-user-filter"><option value="all">Alle Dateien</option><option value="analyzed">Mit Beschreibung</option><option value="unprocessed">Noch offen</option><option value="error">Fehler</option></select></label>
     <label>Texterkennung<select id="mai-user-ocr-filter"><option value="all">Alle Dateien</option><option value="done">Texterkennung abgeschlossen</option><option value="pending">Noch offen</option><option value="error">Fehler</option></select></label>
     <label>Bildvektoren<select id="mai-user-embedding-filter"><option value="all">Alle Dateien</option><option value="done">Mit Bildvektoren</option><option value="pending">Noch offen</option><option value="error">Fehler</option></select></label>
     <label>Personen<select id="mai-user-faces-filter"><option value="all">Alle Dateien</option><option value="done">Personenerkennung abgeschlossen</option><option value="pending">Noch offen</option><option value="error">Fehler</option></select></label>
     <label>Videoton<select id="mai-user-audio-filter"><option value="all">Alle Dateien</option><option value="done">Transkription abgeschlossen</option><option value="pending">Noch offen</option><option value="error">Fehler</option></select></label>
   </div>
  </div>
  <div id="mai-user-library-summary" class="mai-library-summary" aria-live="polite"><p>Ausgewählte Medien werden gezählt …</p></div>
  <nav id="mai-user-breadcrumbs" aria-label="Ordnerpfad" hidden></nav><div id="mai-user-file-list" aria-live="polite"></div><div class="mai-library-pagination"><span id="mai-user-file-count"></span><button type="button" id="mai-user-files-more" hidden>Weitere Dateien</button></div>
 </section>
 <section id="mai-pipeline-settings" data-user-view="selection" hidden>
  <form id="mai-user-selection-form">
   <fieldset id="mai-user-selection-fields" disabled>
    <section class="mai-selection-section mai-folders-panel">
     <div class="mai-section-heading"><h3><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18"/></svg>Ausgewählte Ordner</h3><button type="button" data-pick-folder="folders"><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Ordner hinzufügen</button></div>
     <p class="mai-muted">Wähle pro Ordner mindestens eine Verarbeitung. Unterordner und eingebundene Freigaben übernehmen sie, sofern du dort keine eigene Auswahl triffst.</p>
     <p class="mai-muted" id="mai-user-stage-note" hidden></p>
     <ul id="mai-user-included" class="mai-selected-folders"></ul>
    </section>
    <details class="mai-selection-section" id="mai-user-exclusions"><summary><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm6 7h6"/></svg><span>Ordner ausschließen</span><small data-selection-summary="exclusions"></small></summary><ul id="mai-user-excluded" class="mai-selected-folders"></ul><button type="button" data-pick-folder="exclude_folders">Ordner ausschließen</button></details>
    <details class="mai-selection-section" id="mai-user-schedule"><summary><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>Automatische Läufe</span><small data-selection-summary="schedule"></small></summary><label class="mai-check"><input type="checkbox" name="enabled">Täglichen Lauf aktivieren</label><div class="mai-grid"><label>Startzeit<input name="schedule_time" type="time" required></label><label>Zeitzone<input name="timezone" required maxlength="100" list="mai-user-timezones" autocomplete="off" spellcheck="false" placeholder="Europe/Vienna"></label><datalist id="mai-user-timezones"><?php foreach(DateTimeZone::listIdentifiers() as $timezone): ?><option value="<?php p($timezone); ?>"></option><?php endforeach; ?></datalist></div><p class="mai-muted">Zeitpläne laufen nach dem ersten Start. Pausieren stoppt auch automatische Läufe.</p></details>
    <details class="mai-selection-section" id="mai-user-faces-filters"><summary><svg class="mai-panel-icon" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="8" r="4"/><path d="M3 20v-1a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v1m0-16a4 4 0 0 1 0 8m2 3a5 5 0 0 1 2 4v1"/></svg><span>Personenfilter</span><small data-selection-summary="faces-filters"></small></summary><div class="mai-grid"><label>Mindestfläche des Gesichts (%)<input name="faces_min_face_area" type="number" min="0" max="10" step="any" required><span class="mai-muted">Anteil am Foto, standardmäßig 0,25 %</span></label><label>Mindestschärfe<input name="faces_min_sharpness" type="number" min="0" max="10000" step="any" required><span class="mai-muted">45 ist der Standard. 0 schaltet den Filter aus.</span></label><label>Mindestanzahl für die Übersicht<input name="faces_min_group_photos" type="number" min="1" max="20" step="1" required><span class="mai-muted">Bei weniger als 3 Fotos erscheint eine Person standardmäßig unter „Seltene Personen“.</span></label></div><p class="mai-muted">Gefilterte und seltene Personen sind separat einsehbar. Bestätigte Zuweisungen bleiben erhalten.</p></details>
   </fieldset>
  </form>
  <details class="mai-help"><summary>Wer verarbeitet die Dateien und sieht die Ergebnisse?</summary>
   <p class="mai-muted">Für Beschreibungen, Texterkennung und Bildsuche kann der Server Bilder, Video-Standbilder oder Suchanfragen an eingerichtete Modelldienste senden. Personen und Videoton verarbeitet der Nextcloud-Server lokal.</p>
   <p class="mai-muted">Wer eine Datei lesen darf, kann auch ihre Beschreibungen, erkannten Texte, Suchvektoren und Transkripte nutzen. Personengruppen und Korrekturen bleiben privat.</p>
  </details>
 </section>
 <dialog id="mai-user-folder-picker" class="mai-model-dialog" aria-labelledby="mai-user-folder-title"><h3 id="mai-user-folder-title">Ordner auswählen</h3>
  <div class="mai-dialog-body"><nav id="mai-user-picker-breadcrumbs" aria-label="Ordnerpfad"></nav><div id="mai-user-picker-folders" class="mai-picker-folders" aria-live="polite"></div><p id="mai-user-picker-message" class="mai-muted" role="status"></p></div>
  <div class="mai-actions"><button type="button" id="mai-user-picker-cancel">Abbrechen</button><button type="button" id="mai-user-picker-use" class="primary" disabled>Ordner verwenden</button></div>
 </dialog>
 <section id="mai-pipeline-logs" data-user-view="activity" hidden><div class="mai-actions"><label>Datum<input id="mai-user-log-date" type="date"></label><label>Ereignisse<select id="mai-user-log-level"><option value="all">Alle Ereignisse</option><option value="error">Nur Fehler</option></select></label><label>Verarbeitung<select id="mai-user-log-kind"><option value="all">Alle Verarbeitungen</option><option value="descriptions">Beschreibungen</option><option value="ocr">Texterkennung (OCR)</option><option value="embeddings">Bildsuche</option><option value="faces">Personen</option><option value="audio">Videoton</option></select></label><button type="button" id="mai-user-log-refresh" class="mai-refresh" title="Aktualisieren" aria-label="Aktualisieren"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6v5h-5M4 18v-5h5m-4.9 0A8 8 0 0 0 18 18m2-7A8 8 0 0 0 6 6"/></svg></button></div><div id="mai-user-runs" aria-live="polite"></div><button type="button" id="mai-user-logs-more" hidden>Weitere Ereignisse</button></section>
 <dialog id="mai-user-result" class="mai-model-dialog" aria-labelledby="mai-user-result-title"><h3 id="mai-user-result-title">KI-Daten</h3>
  <div class="mai-dialog-body"><div id="mai-user-result-content"></div></div>
  <div class="mai-actions"><button type="button" id="mai-user-result-close">Schließen</button></div>
 </dialog>
 <dialog id="mai-user-scope-delete" class="mai-model-dialog" aria-labelledby="mai-user-scope-delete-title" aria-describedby="mai-user-scope-delete-hint"><h3 id="mai-user-scope-delete-title">Gespeicherte KI-Ergebnisse verwalten</h3>
  <div class="mai-dialog-body"><p id="mai-user-scope-delete-target" class="mai-scope-target"></p><p id="mai-user-scope-delete-hint" class="mai-scope-safe-note">Deine Fotos, Videos und Ordner bleiben erhalten. Wähle die Ergebnisse aus und bestätige das Zurücksetzen im nächsten Schritt.</p><p id="mai-user-scope-filter-warning" class="mai-error" hidden>Das Zurücksetzen umfasst auch Dateien, die deine Suche oder Filter ausblenden.</p><div id="mai-user-scope-delete-options" class="mai-scope-delete-options"></div></div>
  <div class="mai-actions"><button type="button" id="mai-user-scope-delete-cancel">Schließen</button></div>
 </dialog>
 <dialog id="mai-user-confirm" class="mai-model-dialog" aria-labelledby="mai-user-confirm-title" aria-describedby="mai-user-confirm-text"><h3 id="mai-user-confirm-title"></h3>
  <div class="mai-dialog-body"><p id="mai-user-confirm-text"></p></div>
  <div class="mai-actions"><button type="button" id="mai-user-confirm-cancel">Abbrechen</button><button type="button" id="mai-user-confirm-ok" class="primary">Bestätigen</button></div>
 </dialog>
 </div>
 <div id="mai-user-selection-status" role="status" aria-live="polite"></div>
 <div id="mai-user-selection-bar" class="mai-bottom-savebar" hidden>
  <div id="mai-user-selection-hint" role="status" aria-live="polite"></div>
  <div class="mai-save-actions">
   <button type="button" id="mai-user-selection-discard">Verwerfen</button>
   <button type="submit" form="mai-user-selection-form" class="primary" id="mai-user-selection-save" disabled>Speichern</button>
  </div>
 </div>
</div>
