<?php
declare(strict_types=1);
namespace OCA\Nextgallery\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\Migration\{SimpleMigrationStep, IOutput};

/** Results are read per file version across accounts: index the file column. */
class Version000450Date20261212200000 extends SimpleMigrationStep {
 public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
  $schema = $schemaClosure();
  if (!$schema->hasTable('nextgallery_ai_meta')) return null;
  $table = $schema->getTable('nextgallery_ai_meta');
  if ($table->hasIndex('ng_ai_meta_file')) return null;
  $table->addIndex(['file_id'], 'ng_ai_meta_file');
  return $schema;
 }
}
