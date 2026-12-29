<?php
/** Standalone gallery MIME contract. No Nextcloud installation or media files required. */
declare(strict_types=1);

use OCA\Nextgallery\Service\Library;

require __DIR__.'/../lib/Service/Library.php';

$kind = new ReflectionMethod(Library::class, 'kind');
$checks = 0;
$check = static function (string $mime, string $filename, ?string $expected) use ($kind, &$checks): void {
    $actual = $kind->invoke(null, $mime, $filename);
    if ($actual !== $expected) {
        throw new RuntimeException("Unexpected classification for $filename ($mime): ".var_export($actual, true));
    }
    $checks++;
};

foreach ([
    'wmv' => ['video/x-ms-wmv', 'video/x-ms-asf'],
    'asf' => ['video/x-ms-asf'],
    'mp4' => ['video/mp4'],
    'm4v' => ['video/x-m4v', 'video/m4v'],
    'mov' => ['video/quicktime'],
    '3gp' => ['video/3gpp'],
    '3g2' => ['video/3gpp2'],
    'webm' => ['video/webm'],
    'mkv' => ['video/x-matroska', 'video/matroska'],
    'avi' => ['video/x-msvideo', 'video/avi', 'video/msvideo', 'video/x-avi'],
    'mpg' => ['video/mpeg', 'video/mpg', 'video/x-mpeg'],
    'ts' => ['video/mp2t', 'video/MP2T', 'video/mpegts', 'video/x-mpegts'],
    'm2ts' => ['video/vnd.dlna.mpeg-tts'],
    'flv' => ['video/x-flv', 'video/flv'],
    'ogv' => ['video/ogg', 'video/x-theora+ogg'],
    'ogm' => ['video/x-ogm+ogg'],
] as $extension => $types) {
    foreach ($types as $mime) {
        $check($mime, "clip.$extension", 'video');
    }
}

// Neither the filename nor a video/* prefix alone proves a supported video.
foreach ([
    'video/unknown', 'video/x-ms-wvx', 'video/x-ms-wmx', 'video/x-ms-asf-plugin',
    'application/vnd.apple.mpegurl', 'application/octet-stream', 'application/ogg',
    'audio/x-ms-wma', 'audio/mp4', 'audio/ogg', 'audio/webm', 'text/html',
] as $mime) {
    $check($mime, 'movie.wmv', null);
}
foreach (['queue.ASX', 'queue.wax', 'queue.wvx', 'queue.wmx', 'radio.wma', 'queue.m3u8'] as $name) {
    $check('video/x-ms-asf', $name, null);
}
$check('video/mp4', 'song.m4a', null);
$check('video/ogg', 'track.oga', null);
$check('image/jpeg', 'photo.jpg', 'image');
$check('image/svg+xml', 'vector.svg', null);

echo "$checks gallery video MIME checks passed\n";
