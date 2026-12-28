<?php
$english = json_decode(file_get_contents(__DIR__.'/en.json'), true);
$isGerman = str_starts_with($_['context']['language'] ?? 'de', 'de');
$tr = static fn(string $text): string => $isGerman ? $text : ($english[$text] ?? $text);
?>
<div id="nextgallery" data-appearance="<?php p($_['context']['settings']['appearance'] ?? 'system'); ?>" data-context="<?php echo htmlspecialchars(json_encode($_['context'],JSON_HEX_TAG|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_HEX_AMP),ENT_QUOTES,'UTF-8'); ?>">
 <aside class="ch-sidebar" aria-label="NextGallery Server Navigation">
  <a class="ch-brand" href="#timeline"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="108" height="108" viewBox="0 0 108 108"><rect width="108" height="108" rx="27" fill="#103b3a"/><path d="M36,45 C28,45 24,40 25,34 C26,28 31,25 37,26 C40,16 53,16 59,25 C68,22 75,29 74,36 C83,38 81,45 73,45 Z" fill="#78c6b5"/><path d="M51,43 L51,54 L56,54 L56,43 Z" fill="#78c6b5"/><rect x="28" y="52" width="52" height="37" rx="9" fill="#edf6ef"/><circle cx="67" cy="62" r="4.5" fill="#eab974"/><path d="M33 80L44 65L57 79L65 70L75 81V82Q75 85 71 85H37Q33 85 33 81Z" fill="#2b6c5b"/><path d="M33 81L43 76L54 85H37Q33 85 33 81Z" fill="#78c6b5"/></svg>

<span class="ch-brand-copy"><strong>NextGallery</strong><small>Nextcloud</small></span></a>
  <nav><button data-view="timeline" class="active"><span data-icon="gallery"></span><?php p($tr('Galerie')); ?></button><button data-view="map"><span data-icon="map"></span><?php p($tr('Karte')); ?></button><button data-view="people"><span data-icon="people"></span><?php p($tr('Personen')); ?></button><button data-view="offline"><span data-icon="download"></span><?php p($tr('Offline')); ?></button><?php if (!empty($_['context']['aiUrl'])): ?><a id="ch-ai-link" data-view="ai" class="ch-ai-nav" aria-label="<?php p($tr('KI-Verarbeitung')); ?>" data-ai-entry href="<?php p($_['context']['aiUrl']); ?>"><span data-icon="processing"></span><span class="ch-ai-nav-full"><?php p($tr('KI-Verarbeitung')); ?></span><span class="ch-ai-nav-short" aria-hidden="true"><?php p($tr('KI')); ?></span></a><?php endif; ?></nav>
  <div id="ch-nav-tip"></div>
  <div class="ch-side-bottom"><p id="ch-source-count"><?php p($tr('Keine Ordner ausgewählt')); ?></p><button data-view="settings" title="<?php p($tr('Einstellungen')); ?>"><span data-icon="settings"></span><span class="ch-nav-wide"><?php p($tr('Einstellungen')); ?></span><span class="ch-nav-compact"><?php p($tr('Optionen')); ?></span></button><span class="ch-version">NextGallery Server · <?php echo htmlspecialchars($_['context']['version'],ENT_QUOTES,'UTF-8'); ?></span><?php if (!empty($_['context']['sourceUrl'])): ?><a class="ch-version" href="<?php p($_['context']['sourceUrl']); ?>"><?php p($isGerman ? 'Server-Quellcode (AGPL)' : 'Server source (AGPL)'); ?></a><?php endif; ?></div>
 </aside>
 <main class="ch-main" id="app-content">
  <header id="ch-top" class="ch-top"><div class="ch-context"><button type="button" id="ch-close-search" hidden aria-label="<?php p($tr('Zurück')); ?>"><span data-icon="back"></span></button><h1 id="ch-title"><?php p($tr('Galerie')); ?></h1><button id="ch-gallery-switch" class="ch-gallery-switch" aria-haspopup="dialog"><span id="ch-gallery-name"></span><span aria-hidden="true" data-icon="chevron"></span></button><p id="ch-count" aria-live="polite"><?php p($tr('Wird geladen …')); ?></p></div><div class="ch-top-actions"><span id="ch-connection" hidden><?php p($tr('Offline')); ?></span><button id="ch-live" hidden><?php p($tr('Live öffnen')); ?></button><button id="ch-header-search" data-view="search" aria-label="<?php p($tr('Galerie durchsuchen')); ?>" title="<?php p($tr('Galerie durchsuchen')); ?>"><span data-icon="search"></span><span class="ch-search-shortcut"><?php p($tr('Galerie durchsuchen')); ?></span></button><button id="ch-refresh" aria-label="<?php p($tr('Galerie aktualisieren')); ?>" title="<?php p($tr('Galerie aktualisieren')); ?>"><span data-icon="refresh"></span></button></div></header>
  <div id="ch-message" role="status" hidden></div>
  <section id="ch-timeline-view">
   <?php if (!empty($_['context']['aiUrl'])): ?><section id="ch-ai-feature" class="ch-ai-feature" data-ai-entry aria-labelledby="ch-ai-feature-title"><span class="ch-ai-feature-icon" data-icon="processing"></span><div><h2 id="ch-ai-feature-title"><?php p($tr('Bildinhalte finden')); ?></h2><p><?php p($tr('Beschreibungen, Text und Personen für deine Suche vorbereiten.')); ?></p></div><a class="ch-button ch-primary" href="<?php p($_['context']['aiUrl']); ?>"><?php p($tr('KI öffnen')); ?><span aria-hidden="true" data-icon="forward"></span></a><button type="button" id="ch-ai-hint-dismiss" class="ch-ai-hint-dismiss" aria-label="<?php p($tr('Hinweis ausblenden')); ?>" title="<?php p($tr('Hinweis ausblenden')); ?>"><span aria-hidden="true">×</span></button></section><?php endif; ?>

   <div class="ch-toolbar"><div class="ch-filters" role="group" aria-label="<?php p($tr('Medientyp')); ?>"><button type="button" data-kind="" class="active"><?php p($tr('Alle')); ?></button><button type="button" data-kind="image"><?php p($tr('Bilder')); ?></button><button type="button" data-kind="video"><?php p($tr('Videos')); ?></button></div>
    <button id="ch-period" aria-haspopup="dialog" aria-label="<?php p($tr('Zeitraum')); ?>"><span data-icon="date"></span><span class="ch-date-caption"><?php p($tr('Zeitraum')); ?></span></button><button id="ch-display" aria-haspopup="dialog" aria-label="<?php p($tr('Darstellung')); ?>" title="<?php p($tr('Darstellung')); ?>"><span data-icon="grid"></span></button>
   </div>
   <div class="ch-gallery-wrap"><div id="ch-scroll" tabindex="0" aria-label="<?php p($tr('Chronologische Galerie')); ?>"><div id="ch-empty" hidden><span data-icon="gallery"></span><h2><?php p($tr('Deine Galerie beginnt mit einem Ordner')); ?></h2><p><?php p($tr('Wähle die Ordner aus, die in deiner Zeitleiste erscheinen sollen.')); ?></p><button id="ch-choose" class="ch-primary"><?php p($tr('Ordner auswählen')); ?></button></div><div id="ch-canvas" role="group" aria-label="<?php p($tr('Fotos und Videos')); ?>"></div></div><div id="ch-fast-scroll" role="slider" tabindex="0" aria-label="<?php p($tr('Schnell durch Medien scrollen')); ?>" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="ch-fast-track"></span><span id="ch-fast-thumb"></span><span id="ch-fast-label"><strong id="ch-fast-date"></strong><small id="ch-fast-folder"></small></span></div><div id="ch-floating-date" aria-live="off"></div></div>
  </section>
  <section id="ch-search-view" class="ch-panel" hidden>
   <form id="ch-search-form" role="search">
    <div class="ch-search-input">
     <label for="ch-search-query"><span data-icon="search"></span><span class="ch-visually-hidden"><?php p($tr('Galerie durchsuchen')); ?></span></label>
     <input id="ch-search-query" type="search" maxlength="200" enterkeyhint="search" placeholder="<?php p($tr('Suchbegriff eingeben')); ?>">
     <button class="ch-primary" type="submit"><?php p($tr('Suchen')); ?></button>
    </div>
    <div class="ch-search-refine">
     <div class="ch-toolbar"><div class="ch-filters" role="group" aria-label="<?php p($tr('Medientyp')); ?>"><button type="button" data-kind="" class="active"><?php p($tr('Alle')); ?></button><button type="button" data-kind="image"><?php p($tr('Bilder')); ?></button><button type="button" data-kind="video"><?php p($tr('Videos')); ?></button></div></div>
     <div class="ch-search-options"><label class="ch-check ch-search-audio-option"><input type="checkbox" id="ch-search-audio-only" name="source" value="audio"> <span><?php p($tr('Nur gesprochene Wörter in Videos')); ?></span></label></div>
    </div>
   </form>
   <p id="ch-search-status" role="status"><?php p($tr('Sucht in Dateinamen, Beschreibung, Tags, Objekten, OCR und gesprochenem Videoton deiner Galerie.')); ?></p>
   <section id="ch-search-examples" aria-labelledby="ch-examples-title" hidden>
    <h2 id="ch-examples-title"><?php p($tr('Suche ausprobieren')); ?></h2>
    <div><?php foreach (['Sonnenuntergang', 'Geburtstag', 'Berge'] as $idea): ?><button type="button" data-search-example><span data-icon="search"></span><span><?php p($tr($idea)); ?></span></button><?php endforeach; ?></div>
   </section>
   <button id="ch-reset-search" type="button" hidden><span data-icon="resetSearch"></span><?php p($tr('Suche zurücksetzen')); ?></button>
   <div id="ch-search-results" role="group" aria-label="<?php p($tr('Suchergebnisse')); ?>"></div>
   <div id="ch-search-pages" class="ch-search-pages" hidden><button id="ch-search-prev" disabled><?php p($tr('Zurück')); ?></button><button id="ch-search-next" disabled><?php p($tr('Weitere Treffer')); ?></button></div>
  </section>
  <section id="ch-map-view" hidden>
   <div class="ch-map-top">
    <p id="ch-map-count" role="status"><?php p($tr('Fotos und Videos mit Standort')); ?></p>
    <div class="ch-map-actions">
     <button id="ch-map-fit" hidden><span data-icon="locate"></span><?php p($tr('Alle Orte')); ?></button>
     <button id="ch-map-reset" title="<?php p($tr('Weltkarte')); ?>" aria-label="<?php p($tr('Weltkarte')); ?>"><span data-icon="world"></span></button>
    </div>
   </div>
   <div id="ch-map" role="region" aria-label="<?php p($tr('Weltkarte mit Medienstandorten')); ?>"></div>
   <p class="ch-map-note"><span data-icon="shield"></span><?php p($tr('Diese Karte wird lokal geladen.')); ?></p>
  </section>
  <section id="ch-people-view" class="ch-panel" hidden>
   <div class="ch-people-toolbar">
    <div class="ch-filters ch-people-filter-group" role="group" aria-label="<?php p($tr('Filter')); ?>">
     <div class="ch-people-filter-pills" role="group" aria-label="<?php p($tr('Ansicht wählen')); ?>">
      <button type="button" data-people-filter="all" class="ch-people-pill active" aria-pressed="true"><?php p($tr('Übersicht')); ?></button>
      <button type="button" data-people-filter="suggested" class="ch-people-pill"><?php p($tr('Vorschläge')); ?></button>
      <button type="button" data-people-filter="strangers" class="ch-people-pill"><?php p($tr('Unbekannte Personen')); ?></button>
      <button type="button" data-people-filter="single" class="ch-people-pill"><?php p($tr('Seltene Personen')); ?></button>
      <button type="button" data-people-filter="review" class="ch-people-pill" hidden><?php p($tr('Überprüfung')); ?></button>
      <button type="button" data-people-filter="filtered" class="ch-people-pill"><?php p($tr('Gefilterte Gesichter')); ?></button>
      <button type="button" data-people-filter="hidden" class="ch-people-pill" hidden><?php p($tr('Ausgeblendet')); ?></button>
     </div>
     <select id="ch-people-filter" autocomplete="off" aria-label="<?php p($tr('Ansicht wählen')); ?>">
      <option value="all"><?php p($tr('Übersicht')); ?></option>
      <option value="suggested"><?php p($tr('Vorschläge')); ?></option>
      <option value="strangers"><?php p($tr('Unbekannte Personen')); ?></option>
      <option value="review"><?php p($tr('Überprüfung')); ?></option>
      <option value="single"><?php p($tr('Seltene Personen')); ?></option>
      <option value="filtered"><?php p($tr('Gefilterte Gesichter')); ?></option>
      <option value="hidden"><?php p($tr('Ausgeblendet')); ?></option>
     </select>
    </div>
    <div class="ch-people-toolbar-actions">
     <button id="ch-people-refresh" class="ch-button" aria-label="<?php p($tr('Aktualisieren')); ?>" title="<?php p($tr('Aktualisieren')); ?>"><span data-icon="refresh"></span></button>
     <details id="ch-people-options" class="ch-people-options">
      <summary aria-label="<?php p($tr('Verwalten')); ?>" title="<?php p($tr('Verwalten')); ?>"><span class="ch-people-manage-text"><?php p($tr('Verwalten')); ?></span><span class="ch-people-manage-icon" aria-hidden="true" data-icon="settings"></span><span aria-hidden="true" data-icon="chevron"></span></summary>
      <div class="ch-people-options-panel">
     <button type="button" id="ch-people-share-sorting" class="ch-button" title="<?php p($tr('Sortierung mit anderen Benutzern dieser Galerie teilen oder übernehmen')); ?>"><span data-icon="share"></span><?php p($tr('Sortierung teilen')); ?></button>
    <?php if (!empty($_['context']['aiUrl'])): ?><a class="ch-button" id="ch-people-recognition" href="<?php p($_['context']['aiUrl']); ?>"><span data-icon="processing"></span><?php p($tr('Erkennung verwalten')); ?></a><?php endif; ?>
     <button type="button" id="ch-people-help-toggle" class="ch-button" aria-expanded="false"><span data-icon="help"></span><?php p($tr('Hilfe & Tipps')); ?></button>
     <button id="ch-people-reset" class="ch-button ch-danger" aria-label="<?php p($tr('Personenerkennung zurücksetzen')); ?>"><span data-icon="reset"></span><?php p($tr('Zurücksetzen')); ?></button>
      </div>
     </details>
    </div>
   </div>
   <div id="ch-people-filter-explainer" class="ch-people-explainer" role="note"></div>
   <section id="ch-people-guide" class="ch-people-guide" hidden>
    <p class="ch-hint"><?php p($tr('Deine Fotos, nach Personen sortiert. Namen sind optional.')); ?> <?php p($tr('Personen mit mehreren Fotos oder einem Namen. Weitere Treffer findest du unter „Seltene Personen“ und „Gefilterte Gesichter“.')); ?></p>
    <div class="ch-people-guide-grid">
     <div class="ch-people-guide-card">
      <strong><?php p($tr('Was bewirken meine Korrekturen?')); ?></strong>
      <p><?php p($tr('Zusammenführen, Abtrennen und Bestätigen speichern deine Zuordnungen für dieses Konto. Die Erkennung berücksichtigt sie bei weiteren Zuordnungen. Das Gesichtsmodell selbst wird dabei nicht neu trainiert.')); ?></p>
     </div>
     <div class="ch-people-guide-card">
      <strong><?php p($tr('Falsch zusammengeführt oder falsches Foto dabei?')); ?></strong>
      <p><?php p($tr('Nach einer Zusammenführung kannst du die Fotos oben wieder abtrennen. Dabei entsteht eine neue Person; frühere Namen und Titelbilder werden nicht wiederhergestellt. Einzelne falsche Zuordnungen kannst du auch später auswählen und abtrennen oder zu einer anderen Person verschieben.')); ?></p>
     </div>
     <div class="ch-people-guide-card">
      <strong><?php p($tr('Unbekannte Personen & Titelbild ändern')); ?></strong>
      <p><?php p($tr('Über „Weitere Aktionen“ und „Kenne ich nicht“ verschiebst du eine Person in „Unbekannte Personen“. Für ein neues Titelbild wählst du ein Foto aus und tippst auf „Als Titelbild“.')); ?></p>
     </div>
    </div>
   </section>
   <div id="ch-people-undo-bar" class="ch-people-undo-bar" role="status" hidden>
    <span id="ch-people-undo-text"></span>
    <div class="ch-people-undo-actions">
     <button type="button" id="ch-people-undo-btn" class="ch-button ch-primary"><?php p($tr('Rückgängig machen')); ?></button>
     <button type="button" id="ch-people-undo-close" class="ch-button" aria-label="<?php p($tr('Schließen')); ?>">×</button>
    </div>
   </div>
   <div id="ch-people-error" class="ch-error-banner" role="alert" hidden></div>
   <div id="ch-people-loading" class="ch-people-loading" role="status" hidden><span class="ch-spinner" aria-hidden="true"></span><span><?php p($tr('Wird geladen …')); ?></span></div>
   <div id="ch-people-list-container">
    <div class="ch-people-list-tools">
     <p id="ch-people-count" class="ch-people-count" role="status"></p>
     <label class="ch-people-context-toggle" title="<?php p($tr('Ganzes Foto mit markiertem Gesicht statt Gesichtsausschnitt anzeigen')); ?>"><input type="checkbox" id="ch-people-context-previews" autocomplete="off"><span><?php p($tr('Gesamtfoto')); ?></span></label>
     <button type="button" id="ch-people-select-mode" class="ch-button" aria-pressed="false" title="<?php p($tr('Mehrere Personen zusammenführen, verschieben oder ausblenden')); ?>"><?php p($tr('Auswählen')); ?></button>
    </div>
    <div id="ch-people-bulk-bar" class="ch-selection-bar" hidden>
     <span id="ch-people-bulk-count"></span>
     <div class="ch-selection-actions">
      <button type="button" id="ch-people-bulk-merge" class="ch-button ch-primary" disabled><?php p($tr('Zusammenführen')); ?></button>
      <button type="button" id="ch-people-bulk-all" class="ch-button"><?php p($tr('Alle geladenen auswählen')); ?></button>
      <button type="button" id="ch-people-bulk-stranger" class="ch-button" disabled><?php p($tr('Kenne ich nicht')); ?></button>
      <button type="button" id="ch-people-bulk-unstranger" class="ch-button ch-primary" hidden disabled><?php p($tr('Als bekannt markieren')); ?></button>
      <button type="button" id="ch-people-bulk-hide" class="ch-button" disabled><?php p($tr('Ausblenden')); ?></button>
      <button type="button" id="ch-people-bulk-show" class="ch-button ch-primary" hidden disabled><?php p($tr('Einblenden')); ?></button>
      <button type="button" id="ch-people-bulk-cancel" class="ch-button"><?php p($tr('Fertig')); ?></button>
     </div>
    </div>
    <p id="ch-people-bulk-note" class="ch-hint" hidden></p>
    <div id="ch-people-grid" class="ch-people-grid" role="group" aria-label="<?php p($tr('Personen')); ?>"></div>
    <div id="ch-people-more-wrap" class="ch-panel-actions" hidden>
     <button id="ch-people-more" class="ch-button"><?php p($tr('Weitere Personen laden')); ?></button>
    </div>
    <div id="ch-people-empty" class="ch-empty-state" hidden>
     <span data-icon="people"></span>
     <h2 id="ch-people-empty-title"><?php p($tr('Noch keine Personen in der Übersicht')); ?></h2>
     <p id="ch-people-empty-hint"><?php p($tr('Starte die Personenerkennung in der KI-Verarbeitung, um Fotos nach Personen zu sortieren.')); ?></p>
    </div>
   </div>
   <div id="ch-person-detail" class="ch-person-detail" hidden>
    <div class="ch-person-detail-bar">
     <button id="ch-people-back" class="ch-button" aria-label="<?php p($tr('Zur Übersicht')); ?>" title="<?php p($tr('Zur Übersicht')); ?>"><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg></button>
     <div id="ch-people-detail-avatar" class="ch-people-detail-avatar"></div>
     <div class="ch-people-detail-title-wrap">
      <div class="ch-people-detail-title-row">
       <h2 id="ch-people-detail-title"><?php p($tr('Person')); ?></h2>
       <button type="button" id="ch-people-rename-btn" class="ch-button ch-button-sm" title="<?php p($tr('Namen vergeben oder ändern')); ?>">✎ <?php p($tr('Benennen')); ?></button>
      </div>
      <div id="ch-people-rename-bar" class="ch-people-rename-bar" hidden>
       <input type="text" id="ch-people-rename-input" maxlength="120" placeholder="<?php p($tr('Name der Person …')); ?>" aria-label="<?php p($tr('Name der Person')); ?>">
       <button type="button" id="ch-people-rename-save" class="ch-button ch-primary ch-button-sm"><?php p($tr('Speichern')); ?></button>
       <button type="button" id="ch-people-rename-cancel" class="ch-button ch-button-sm"><?php p($tr('Abbrechen')); ?></button>
      </div>
      <p id="ch-people-detail-count" class="ch-hint"></p>
     </div>
     <div class="ch-person-detail-actions">
      <button type="button" id="ch-people-resort" class="ch-button" title="<?php p($tr('Fotos dieser Person erneut mit allen anderen Personen vergleichen und eindeutige Treffer dorthin verschieben')); ?>"><?php p($tr('Neu sortieren')); ?></button>
      <button id="ch-people-merge" class="ch-button ch-primary"><?php p($tr('Manuell verbinden')); ?></button>
      <details class="ch-people-options" id="ch-person-actions">
       <summary aria-label="<?php p($tr('Weitere Aktionen')); ?>" title="<?php p($tr('Weitere Aktionen')); ?>"><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.8"/><circle cx="10" cy="10" r="1.8"/><circle cx="16" cy="10" r="1.8"/></svg></summary>
       <div class="ch-people-options-panel">
      <button type="button" id="ch-people-inspect-self" class="ch-button" title="<?php p($tr('Volles Bild mit markiertem Gesichtsausschnitt ansehen')); ?>"><?php p($tr('Bildkontext')); ?></button>
      <button type="button" id="ch-people-toggle-stranger" class="ch-button" title="<?php p($tr('Person in den Sammelordner „Unbekannte Personen“ verschieben')); ?>"><?php p($tr('Kenne ich nicht')); ?></button>
      <button id="ch-people-toggle-hide" class="ch-button"><?php p($tr('Ausblenden')); ?></button>
       </div>
      </details>
     <button type="button" id="ch-people-next-suggestion" class="ch-button" title="<?php p($tr('Nächste Person mit offenem Vorschlag in dieser Liste öffnen')); ?>" hidden><?php p($tr('Nächster Vorschlag')); ?> →</button>
      <button id="ch-people-resolve" class="ch-button" hidden><?php p($tr('Überprüfung auflösen')); ?></button>
     </div>
    </div>
    <p id="ch-people-detail-filter-note" class="ch-hint" hidden><?php p($tr('Kleine oder unscharfe Gesichter im Hintergrund werden hier gesammelt und können bestätigt werden.')); ?></p>
    <details id="ch-people-similar" class="ch-people-similar" aria-labelledby="ch-people-similar-title" open hidden>
     <summary class="ch-people-similar-head">
       <h3 id="ch-people-similar-title"><?php p($tr('Vielleicht dieselbe Person')); ?></h3>
       <span id="ch-people-similar-count"></span><span aria-hidden="true" data-icon="chevron"></span>
     </summary>
     <div id="ch-people-similar-list" class="ch-people-similar-list" role="list"></div>
    </details>
    <div id="ch-people-similar-status" class="ch-people-similar-status" role="status" hidden><span id="ch-people-similar-message"></span><button type="button" id="ch-people-similar-retry" class="ch-button"><?php p($tr('Erneut versuchen')); ?></button></div>
    <div class="ch-person-media-toolbar">
     <p class="ch-hint"><?php p($tr('Fotos zum Korrigieren auswählen')); ?></p>
     <button type="button" id="ch-people-toggle-boxes" class="ch-button ch-button-sm active" aria-pressed="true"><?php p($tr('✓ Gesichtsrahmen an')); ?></button>
    </div>
    <div id="ch-person-selection-bar" class="ch-selection-bar" hidden>
     <span id="ch-people-selection-count"></span>
     <div class="ch-selection-actions">
      <button type="button" id="ch-people-cover-selected" class="ch-button" hidden>★ <?php p($tr('Als Titelbild')); ?></button>
      <button id="ch-people-split-selected" class="ch-button" title="<?php p($tr('Ausgewählte Fotos als eigene neue Person herauslösen')); ?>"><?php p($tr('Abtrennen')); ?></button>
      <button type="button" id="ch-people-move-selected" class="ch-button" title="<?php p($tr('Ausgewählte Fotos einer anderen bestehenden Person zuordnen')); ?>"><?php p($tr('Zu Person verschieben')); ?></button>
      <button id="ch-people-remove-selected" class="ch-button ch-danger"><?php p($tr('Zuordnung entfernen')); ?></button>
      <button id="ch-people-resolve-selected" class="ch-button"><?php p($tr('Bestätigen')); ?></button>
      <button id="ch-people-clear-selected" class="ch-button"><?php p($tr('Auswahl aufheben')); ?></button>
     </div>
    </div>
    <div id="ch-person-media-grid" class="ch-person-media-grid show-face-boxes" role="list" aria-label="<?php p($tr('Fotos dieser Person')); ?>"></div>
    <div id="ch-people-media-more-wrap" class="ch-panel-actions" hidden>
     <button id="ch-people-media-more" class="ch-button"><?php p($tr('Weitere Fotos laden')); ?></button>
    </div>
   </div>
  </section>
  <section id="ch-offline-view" class="ch-panel" hidden>
   <section class="ch-local-collection" aria-labelledby="ch-offline-heading">
    <div class="ch-section-head">
     <h2 id="ch-offline-heading"><?php p($tr('Vorschauen auf diesem Gerät')); ?></h2>
     <p class="ch-hint"><?php p($tr('Nur Vorschaubilder werden gespeichert. Originale und Videos bleiben in Nextcloud.')); ?></p>
    </div>
    <div class="ch-storage" role="status">
     <span data-icon="download"></span>
     <div>
      <strong id="ch-offline-count"><?php p($tr('Noch keine Sammlung')); ?></strong>
      <p id="ch-offline-size"></p>
      <meter id="ch-offline-usage" min="0" max="314572800" value="0" aria-label="<?php p($tr('Belegter Speicherplatz')); ?>" hidden></meter>
     </div>
    </div>
    <div class="ch-field">
     <div class="ch-offline-fields">
      <div class="ch-field"><label for="ch-offline-gallery"><?php p($tr('Galerie')); ?></label><select id="ch-offline-gallery"></select></div>
      <div class="ch-field"><label for="ch-offline-limit"><?php p($tr('Maximale Anzahl Vorschauen')); ?></label><input type="number" id="ch-offline-limit" aria-describedby="ch-offline-limit-note" required inputmode="numeric" min="1" max="5000" value="1000"></div>
     </div>
     <p id="ch-offline-limit-note" class="ch-hint"><?php p($tr('Bis zu 5.000 Vorschauen · Speicherlimit 300 MB. Gespeichert wird in der aktuellen Sortierung.')); ?></p>
    </div>
    <progress id="ch-offline-progress" value="0" max="1" aria-label="<?php p($tr('Fortschritt beim Speichern')); ?>" hidden></progress>
    <div class="ch-panel-actions">
     <button id="ch-pin" class="ch-primary"><span data-icon="download"></span><span id="ch-pin-label"><?php p($tr('Sammlung speichern')); ?></span></button>
     <button id="ch-pin-cancel" hidden><?php p($tr('Abbrechen')); ?></button>
     <button id="ch-show-saved" disabled><span data-icon="gallery"></span><?php p($tr('Gespeicherte Galerie ansehen')); ?></button>
    </div>
   </section>
   <div class="ch-local-actions" id="ch-local-actions" hidden>
    <a id="ch-open-offline" class="ch-button"><span data-icon="forward"></span><?php p($tr('Offline öffnen')); ?></a>
    <button id="ch-export" disabled><span data-icon="download"></span><?php p($tr('Offline-Datei herunterladen')); ?></button>
    <button id="ch-clear-offline" class="ch-danger" aria-haspopup="dialog"><span data-icon="reset"></span><?php p($tr('Sammlung entfernen')); ?></button>
   </div>
   <details class="ch-local-help">
    <summary><span data-icon="help"></span><?php p($tr('Speicher und Datenschutz')); ?><span data-icon="chevron"></span></summary>
    <p class="ch-hint"><?php p($tr('Beim Aktualisieren bleibt die bisherige Sammlung bis zum erfolgreichen Abschluss verfügbar.')); ?></p>
    <p class="ch-hint"><?php p($tr('Die Sammlung bleibt auf diesem Gerät gespeichert. Entferne sie auf gemeinsam genutzten Geräten. Der Browser kann lokalen Speicher bei Platzmangel freigeben. Für erneutes Öffnen ohne Verbindung muss HTTPS auf diesem Gerät vertrauenswürdig sein. Alternativ öffnest du die heruntergeladene Offline-Datei im Browser.')); ?></p>
   </details>
  </section>
  <section id="ch-ai-view" data-ai-entry hidden></section>
  <section id="ch-settings-view" class="ch-panel" hidden>
   <div class="ch-settings-info">
    <p id="ch-settings-scope" class="ch-hint"><?php p($tr('Für alle deine Galerien')); ?></p>
    <p id="ch-settings-status" class="ch-hint" role="status"><?php p($tr('Änderungen werden automatisch gespeichert.')); ?></p>
   </div>
   <button id="ch-manage-galleries" aria-haspopup="dialog" class="ch-manage-row"><span data-icon="gallery"></span><span><strong><?php p($tr('Galerien verwalten')); ?></strong><small id="ch-settings-current-gallery"><?php p($tr('Namen und Nextcloud-Ordner bearbeiten')); ?></small></span><span aria-hidden="true" data-icon="forward"></span></button>
   <div class="ch-prefs-list">
   <section class="ch-settings-group">
    <div class="ch-section-head"><h2><span data-icon="grid"></span><?php p($tr('Galerieansicht')); ?></h2></div>
    <?php $displayDialog=false; include __DIR__.'/display-options.php'; ?>
   </section>
   <section class="ch-settings-group">
    <div class="ch-section-head"><h2><span data-icon="date"></span><?php p($tr('Datum')); ?></h2></div>
    <div class="ch-field"><label for="ch-date-mode"><?php p($tr('Datum bestimmen nach')); ?></label><select id="ch-date-mode" aria-describedby="ch-date-fallback"><option value="folder"><?php p($tr('Ordner zuerst')); ?></option><option value="metadata"><?php p($tr('Aufnahmedaten zuerst')); ?></option><option value="filename"><?php p($tr('Dateiname zuerst')); ?></option></select><p class="ch-hint" id="ch-date-fallback"></p></div>
    <div class="ch-field"><label for="ch-timezone"><?php p($tr('Zeitzone')); ?></label><select id="ch-timezone"><?php foreach (DateTimeZone::listIdentifiers() as $zone): ?><option value="<?php p($zone); ?>"><?php p(str_replace('_', ' ', $zone)); ?></option><?php endforeach; ?></select>
     <button type="button" class="ch-local-zone" id="ch-use-timezone" hidden></button>
    </div>
   </section>
   <section class="ch-settings-group">
    <div class="ch-section-head"><h2><span data-icon="contrast"></span><?php p($tr('Darstellung')); ?></h2></div>
    <div class="ch-field"><span class="ch-field-label"><?php p($tr('Design')); ?></span><div class="ch-segmented" role="radiogroup" aria-label="<?php p($tr('Design')); ?>" data-control="ch-appearance"><button type="button" class="ch-seg-btn" data-value="system"><?php p($tr('System')); ?></button><button type="button" class="ch-seg-btn" data-value="light"><?php p($tr('Hell')); ?></button><button type="button" class="ch-seg-btn" data-value="dark"><?php p($tr('Dunkel')); ?></button></div></div><select id="ch-appearance" hidden><option value="system"><?php p($tr('System')); ?></option><option value="light"><?php p($tr('Hell')); ?></option><option value="dark"><?php p($tr('Dunkel')); ?></option></select>
    <div class="ch-field"><span class="ch-field-label"><?php p($tr('Sprache')); ?></span><div class="ch-segmented" role="radiogroup" aria-label="<?php p($tr('Sprache')); ?>" data-control="ch-language"><button type="button" class="ch-seg-btn" data-value="system"><?php p($tr('System')); ?></button><button type="button" class="ch-seg-btn" data-value="de"><?php p($tr('Deutsch')); ?></button><button type="button" class="ch-seg-btn" data-value="en"><?php p($tr('English')); ?></button></div></div><select id="ch-language" hidden><option value="system"><?php p($tr('System')); ?></option><option value="de">Deutsch</option><option value="en">English</option></select>
   </section>
   <section class="ch-settings-group">
    <div class="ch-section-head"><h2><span data-icon="refresh"></span><?php p($tr('Indexierung')); ?></h2><p class="ch-hint" id="ch-index-state" role="status"><?php p($tr('Noch nicht gestartet.')); ?></p></div>
    <div class="ch-field ch-index-action">
     <p class="ch-hint"><?php p($tr('Nextcloud prüft deine Ordner regelmäßig. Hier kannst du die Prüfung sofort starten.')); ?></p>
     <button id="ch-reindex"><?php p($tr('Ordner neu einlesen')); ?></button>
    </div>
   </section>
   </div>
   <?php if (!empty($_['context']['aiUrl'])): ?><a id="ch-settings-ai-link" data-ai-entry class="ch-manage-row" href="<?php p($_['context']['aiUrl']); ?>"><span data-icon="processing"></span><span><strong><?php p($tr('KI-Verarbeitung')); ?></strong><small><?php p($tr('Läufe, Dateien und deine KI-Daten')); ?></small></span><span aria-hidden="true" data-icon="forward"></span></a><?php endif; ?>
  </section>
 </main>
 <a id="ch-download-file" hidden download="NextGallery Server-Offline.html"><?php p($tr('Offline-Datei speichern')); ?></a>
 <dialog id="ch-offline-confirm" aria-labelledby="ch-offline-confirm-title"><h2 id="ch-offline-confirm-title"><?php p($tr('Lokale Sammlung entfernen?')); ?></h2>
   <div class="ch-dialog-body">
    <p><?php p($tr('Nur die gespeicherten Vorschauen dieser Galerie werden auf diesem Gerät entfernt. Originaldateien auf Nextcloud bleiben erhalten.')); ?></p>
   </div>
   <div class="ch-confirm-actions"><button type="button" id="ch-offline-confirm-cancel"><?php p($tr('Abbrechen')); ?></button><button type="button" id="ch-offline-confirm-ok" class="ch-danger"><?php p($tr('Sammlung entfernen')); ?></button></div></dialog>
 <dialog id="ch-period-dialog" aria-labelledby="ch-period-title"><form method="dialog" class="ch-dialog-head"><h2 id="ch-period-title"><?php p($tr('Zeitraum')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
  <div id="ch-period-tools" hidden>
   <label for="ch-period-year"><?php p($tr('Jahr')); ?></label><select id="ch-period-year"></select>
   <label for="ch-period-month" hidden><?php p($tr('Monat')); ?></label><select id="ch-period-month" hidden></select>
  </div>
  <aside id="ch-rail" aria-label="<?php p($tr('Zu einem Zeitraum springen')); ?>"></aside></dialog>
 <dialog id="ch-display-dialog" aria-labelledby="ch-display-title"><form method="dialog" class="ch-dialog-head"><h2 id="ch-display-title"><?php p($tr('Galerieansicht')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <?php $displayDialog=true; include __DIR__.'/display-options.php'; ?>
   </div>
   <div class="ch-dialog-hint" role="status"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg><span><?php p($tr('Gilt für alle Galerien.')); ?></span></div></dialog>
 <dialog id="ch-galleries-dialog" aria-labelledby="ch-galleries-title"><form method="dialog" class="ch-dialog-head"><h2 id="ch-galleries-title"><?php p($tr('Galerie wechseln')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <input id="ch-gallery-filter" class="ch-picker-filter" type="search" autocomplete="off" placeholder="<?php p($tr('Galerien durchsuchen')); ?>" aria-label="<?php p($tr('Galerien durchsuchen')); ?>" aria-controls="ch-gallery-list" hidden>
    <div id="ch-gallery-list"></div>
    <p id="ch-gallery-filter-empty" class="ch-picker-empty" role="status" hidden><?php p($tr('Keine passende Galerie.')); ?></p>
   </div>
   <div class="ch-dialog-foot"><button id="ch-new-gallery" class="ch-primary" aria-haspopup="dialog"><span data-icon="plus"></span><span id="ch-new-gallery-label"><?php p($tr('Neue Galerie')); ?></span></button></div></dialog>
 <dialog id="ch-gallery-editor" aria-labelledby="ch-gallery-editor-title"><form method="dialog" class="ch-dialog-head"><h2 id="ch-gallery-editor-title"><?php p($tr('Galerie bearbeiten')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <label for="ch-gallery-edit-name"><?php p($tr('Name')); ?></label><input id="ch-gallery-edit-name" type="text" maxlength="80" autocomplete="off" required>
    <h3 id="ch-roots-heading"><?php p($tr('Nextcloud-Ordner')); ?></h3>
    <p id="ch-gallery-roots-hint" class="ch-hint"><?php p($tr('Für Galerie und Karte. Die Ordner für die KI-Verarbeitung wählst du separat.')); ?></p>
    <div id="ch-roots" role="group" aria-labelledby="ch-roots-heading" aria-describedby="ch-gallery-roots-hint"></div>
   </div>
   <div class="ch-dialog-foot"><button id="ch-add-root" aria-haspopup="dialog"><span data-icon="folder"></span><?php p($tr('Ordner hinzufügen')); ?></button><button id="ch-save-gallery" class="ch-primary"><?php p($tr('Speichern')); ?></button></div></dialog>
 <dialog id="ch-gallery-discard" aria-labelledby="ch-gallery-discard-title">
  <h2 id="ch-gallery-discard-title"><?php p($tr('Änderungen verwerfen?')); ?></h2>
  <div class="ch-dialog-body"><p><?php p($tr('Deine Änderungen am Namen und an der Ordnerauswahl sind noch nicht gespeichert.')); ?></p></div>
  <div class="ch-confirm-actions">
   <button id="ch-gallery-keep-editing" autofocus><?php p($tr('Weiter bearbeiten')); ?></button>
   <button id="ch-gallery-discard-ok" class="ch-danger"><?php p($tr('Verwerfen')); ?></button>
  </div>
 </dialog>
 <dialog id="ch-folder-dialog" aria-labelledby="ch-folder-title"><form method="dialog" class="ch-dialog-head"><h2 id="ch-folder-title"><?php p($tr('Ordner auswählen')); ?></h2><button aria-label="<?php p($tr('Ordnerauswahl schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form><div class="ch-folder-path"><button id="ch-folder-up" aria-label="<?php p($tr('Übergeordneter Ordner')); ?>"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg></button><span id="ch-folder-path" aria-live="polite">/</span></div>
   <div class="ch-dialog-body">
    <input id="ch-folder-filter" class="ch-picker-filter" type="search" autocomplete="off" placeholder="<?php p($tr('Unterordner filtern')); ?>" aria-label="<?php p($tr('Unterordner filtern')); ?>" aria-controls="ch-folder-list" hidden>
    <div id="ch-folder-list"></div>
    <p id="ch-folder-filter-empty" class="ch-picker-empty" role="status" hidden><?php p($tr('Kein passender Unterordner.')); ?></p>
    <p id="ch-folder-loading" role="status" class="ch-picker-empty" hidden><?php p($tr('Ordner werden geladen …')); ?></p>
   </div>
   <div class="ch-dialog-foot"><button id="ch-select-folder" class="ch-primary" disabled><?php p($tr('Diesen Ordner auswählen')); ?></button></div></dialog>
 <dialog id="ch-viewer" aria-label="<?php p($tr('Medienansicht')); ?>">
  <header class="ch-viewer-top">
   <button id="ch-viewer-close" type="button" aria-label="<?php p($tr('Medienansicht schließen')); ?>" class="ch-viewer-icon-btn">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
   </button>
   <div aria-live="polite" aria-atomic="true"><strong id="ch-viewer-date"></strong><p id="ch-viewer-name" dir="auto"></p></div>
   <span id="ch-viewer-position"></span>
  </header>
  <div class="ch-viewer-stage">
   <div id="ch-viewer-media"></div>
   <p id="ch-viewer-status" role="status" hidden></p>
  </div>
  <div class="ch-viewer-bottom">
   <button id="ch-viewer-prev" type="button" class="ch-viewer-nav" aria-label="<?php p($tr('Vorheriges Medium')); ?>">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>
   </button>
   <button type="button" id="ch-viewer-zoom" class="ch-viewer-icon-btn" aria-label="<?php p($tr('Vergrößern')); ?>" title="<?php p($tr('Vergrößern')); ?>">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5M7.5 10.5h6"/><path class="ch-zoom-in" d="M10.5 7.5v6"/></svg>
   </button>
   <details id="ch-analysis">
    <summary aria-controls="ch-inspector" title="<?php p($tr('Details und Analyse')); ?>">
     <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11.5v5M12 7.5v.1"/></svg>
     <span><?php p($tr('Info')); ?></span>
    </summary>
    <section id="ch-inspector" aria-labelledby="ch-inspector-title">
     <header><h2 id="ch-inspector-title"><?php p($tr('Details')); ?></h2>
      <button type="button" id="ch-inspector-close" aria-label="<?php p($tr('Details schließen')); ?>">
       <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
     </header>
     <div class="ch-inspector-content" tabindex="0" role="region" aria-labelledby="ch-inspector-title">
      <dl id="ch-viewer-detail"></dl>
      <div id="ch-analysis-body"></div>
     </div>
    </section>
   </details>
   <button id="ch-viewer-next" type="button" class="ch-viewer-nav" aria-label="<?php p($tr('Nächstes Medium')); ?>">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
   </button>
   <a id="ch-original" target="_blank" rel="noopener" class="ch-button" aria-label="<?php p($tr('Original öffnen')); ?>" title="<?php p($tr('Original öffnen')); ?>">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 4h7v7m0-7L10 14m-1-9H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3"/></svg>
    <span><?php p($tr('Original öffnen')); ?></span>
   </a>
  </div>
 </dialog>
  <dialog id="ch-people-reset-dialog" aria-labelledby="ch-people-reset-title">
   <form method="dialog" class="ch-dialog-head"><h2 id="ch-people-reset-title"><?php p($tr('Personenerkennung zurücksetzen?')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <p><?php p($tr('Alle erkannten Gesichter, Zuordnungen, Namen und Korrekturen deines Kontos werden für alle Galerien gelöscht. Das kann nicht rückgängig gemacht werden. Deine Originalfotos bleiben erhalten.')); ?></p>
    <p class="ch-hint"><?php p($tr('Erkennungen, die andere Konten für dieselben Dateien wiederverwenden, bleiben für diese Konten erhalten.')); ?></p>
    <label for="ch-people-reset-confirm-input"><?php p($tr('Zur Bestätigung „faces“ eingeben:')); ?></label>
    <input type="text" id="ch-people-reset-confirm-input" placeholder="faces" autocomplete="off" autocapitalize="off" spellcheck="false">
   </div>
   <div class="ch-confirm-actions">
    <button type="button" id="ch-people-reset-cancel"><?php p($tr('Abbrechen')); ?></button>
    <button type="button" id="ch-people-reset-ok" class="ch-danger" disabled><?php p($tr('Zurücksetzen')); ?></button>
   </div>
  </dialog>
  <dialog id="ch-people-merge-dialog" aria-labelledby="ch-people-merge-title">
   <form method="dialog" class="ch-dialog-head"><h2 id="ch-people-merge-title"><?php p($tr('Person zusammenführen')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <p id="ch-people-merge-subtitle" tabindex="-1"><?php p($tr('Wähle, welche Person bestehen bleibt. Die anderen Gruppen werden ihr zugeordnet.')); ?></p>
    <div id="ch-people-merge-picked" class="ch-people-merge-list ch-people-merge-picked" role="group" aria-label="<?php p($tr('Ausgewählte Gruppen')); ?>"></div>
    <details id="ch-people-merge-browse" open>
    <summary><?php p($tr('Personen aus allen Galerien')); ?></summary>
    <div class="ch-merge-toolbar">
     <input type="search" id="ch-people-merge-search" placeholder="<?php p($tr('Personen suchen …')); ?>" aria-label="<?php p($tr('Personen suchen')); ?>">
     <select id="ch-people-merge-filter" aria-label="<?php p($tr('Filter')); ?>"></select>
     <div class="ch-people-merge-filters" role="group" aria-label="<?php p($tr('Filter')); ?>">
      <button type="button" class="ch-seg-btn active" data-merge-filter="all"><?php p($tr('Übersicht')); ?></button>
      <button type="button" class="ch-seg-btn" data-merge-filter="single"><?php p($tr('Seltene Personen')); ?></button>
      <button type="button" class="ch-seg-btn" data-merge-filter="strangers"><?php p($tr('Unbekannte Personen')); ?></button>
      <button type="button" class="ch-seg-btn" data-merge-filter="filtered"><?php p($tr('Gefilterte Gesichter')); ?></button>
      <button type="button" class="ch-seg-btn" data-merge-filter="hidden"><?php p($tr('Ausgeblendet')); ?></button>
     </div>
    </div>
    <div id="ch-people-merge-targets" class="ch-people-merge-list"></div>
    <div id="ch-people-merge-more-wrap" class="ch-panel-actions" hidden>
     <button type="button" id="ch-people-merge-more" class="ch-button"><?php p($tr('Weitere laden')); ?></button>
    </div>
    </details>
    <div id="ch-people-merge-selection-preview" class="ch-people-merge-selection-preview" tabindex="-1" aria-live="polite"></div>
    <p id="ch-people-merge-error" class="ch-error-banner" role="alert" hidden></p>
   </div>
   <div class="ch-confirm-actions">
    <button type="button" id="ch-people-merge-cancel"><?php p($tr('Abbrechen')); ?></button>
    <button type="button" id="ch-people-merge-ok" class="ch-primary" disabled><?php p($tr('Zusammenführen')); ?></button>
   </div>
  </dialog>
  <dialog id="ch-people-inspect-dialog" aria-labelledby="ch-people-inspect-title">
   <form method="dialog" class="ch-dialog-head"><h2 id="ch-people-inspect-title"><?php p($tr('Bildkontext & Fotos prüfen')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <p id="ch-people-inspect-subtitle" class="ch-hint"><?php p($tr('Das erkannte Gesicht ist im vollen Bildbereich farbig markiert. Klicke unten auf ein weiteres Foto dieser Person, um es hier zu prüfen.')); ?></p>
    <div id="ch-people-inspect-stage" class="ch-people-inspect-stage"></div>
    <div class="ch-people-inspect-photos-wrap">
     <h3 id="ch-people-inspect-photos-title"><?php p($tr('Fotos dieser Person')); ?></h3>
     <div id="ch-people-inspect-photos" class="ch-people-inspect-photos"></div>
    </div>
   </div>
   <div class="ch-confirm-actions">
    <button type="button" id="ch-people-inspect-close"><?php p($tr('Schließen')); ?></button>
    <button type="button" id="ch-people-inspect-merge" class="ch-primary" hidden><?php p($tr('Mit dieser Person zusammenführen')); ?></button>
   </div>
  </dialog>
  <dialog id="ch-people-share-dialog" aria-labelledby="ch-people-share-title">
   <form method="dialog" class="ch-dialog-head"><h2 id="ch-people-share-title"><?php p($tr('Personensortierung teilen & übernehmen')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <p class="ch-hint"><?php p($tr('Deine Sortierung ist privat, bis du sie freigibst. Ob Gesichtserkennungen wiederverwendet werden, legt der Administrator separat fest.')); ?></p>
    <div class="ch-people-share-box">
     <label class="ch-people-share-toggle-row" for="ch-people-share-toggle">
      <input type="checkbox" id="ch-people-share-toggle">
      <span>
       <strong><?php p($tr('Meine Sortierung für Mitbenutzer freigeben')); ?></strong>
       <small><?php p($tr('Andere Konten können deine Zusammenführungen, Namen, Titelbilder und „Unbekannte Personen“ nur für Fotos übernehmen, auf die sie in Nextcloud selbst Lesezugriff haben.')); ?></small>
      </span>
     </label>
     <p id="ch-people-sharing-status" role="status" class="ch-hint"></p>
    </div>
    <div class="ch-people-share-available-section">
     <h3><?php p($tr('Freigegebene Sortierungen für diese Galerie')); ?></h3>
     <div id="ch-people-share-status" class="ch-hint" role="status"></div>
     <div id="ch-people-share-list" class="ch-people-share-list"></div>
    </div>
   </div>
   <div class="ch-confirm-actions">
    <button type="button" id="ch-people-share-close"><?php p($tr('Schließen')); ?></button>
   </div>
  </dialog>
  <dialog id="ch-people-resort-dialog" aria-labelledby="ch-people-resort-title">
   <form method="dialog" class="ch-dialog-head"><h2 id="ch-people-resort-title"><?php p($tr('Person neu sortieren')); ?></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <p id="ch-people-resort-text" class="ch-hint"></p>
    <div id="ch-people-resort-summary" class="ch-people-resort-summary" role="status" aria-live="polite"></div>
    <label id="ch-people-resort-new-row" class="ch-people-share-toggle-row" for="ch-people-resort-new" hidden>
     <input type="checkbox" id="ch-people-resort-new">
     <span><strong id="ch-people-resort-new-label"></strong><small id="ch-people-resort-new-hint"></small></span>
    </label>
    <label class="ch-people-share-toggle-row ch-people-resort-absent" for="ch-people-resort-absent">
     <input type="checkbox" id="ch-people-resort-absent">
     <span><strong id="ch-people-resort-absent-label"></strong><small id="ch-people-resort-absent-hint"></small></span>
    </label>
    <details class="ch-resort-help">
     <summary><?php p($tr('Wie funktioniert der Vergleich?')); ?></summary>
     <p><?php p($tr('NextGallery vergleicht automatisch zugeordnete Fotos mit anderen Personen und verschiebt eindeutige Treffer. Wähle vorher passende Fotos als Vergleich aus. Sie bleiben bei dieser Person, außer du markierst sie als abwesend.')); ?></p>
    </details>
    <p id="ch-people-resort-error" class="ch-error-banner" role="alert" hidden></p>
   </div>
   <div class="ch-confirm-actions">
    <button type="button" id="ch-people-resort-cancel"><?php p($tr('Abbrechen')); ?></button>
    <button type="button" id="ch-people-resort-ok" class="ch-primary" disabled><?php p($tr('Neu sortieren')); ?></button>
   </div>
  </dialog>
  <dialog id="ch-people-action-dialog" aria-labelledby="ch-people-action-title">
   <form method="dialog" class="ch-dialog-head"><h2 id="ch-people-action-title"></h2><button aria-label="<?php p($tr('Schließen')); ?>" class="ch-dialog-close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button></form>
   <div class="ch-dialog-body">
    <p id="ch-people-action-text"></p>
   </div>
   <div class="ch-confirm-actions">
    <button type="button" id="ch-people-action-cancel"><?php p($tr('Abbrechen')); ?></button>
    <button type="button" id="ch-people-action-ok" class="ch-primary"></button>
   </div>
  </dialog>
</div>
