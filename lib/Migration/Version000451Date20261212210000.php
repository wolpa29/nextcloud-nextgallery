<?php
declare(strict_types=1);
namespace OCA\Nextgallery\Migration;

use Closure;
use OCP\DB\ISchemaWrapper;
use OCP\Migration\{SimpleMigrationStep, IOutput};

/** Reset requests of accounts that share a file: a result is deleted once all of them asked. */
class Version000451Date20261212210000 extends SimpleMigrationStep {
 public function changeSchema(IOutput $output, Closure $schemaClosure, array $options): ?ISchemaWrapper {
  $schema = $schemaClosure();
  if ($schema->hasTable('nextgallery_ai_release')) return null;
  $t = $schema->createTable('nextgallery_ai_release');
  $t->addColumn('id', 'bigint', ['autoincrement' => true, 'notnull' => true, 'unsigned' => true]);
  $t->addColumn('file_id', 'bigint', ['notnull' => true, 'unsigned' => true]);
  $t->addColumn('stage', 'string', ['length' => 16, 'notnull' => true]);
  $t->addColumn('user_id', 'string', ['length' => 64, 'notnull' => true]);
  $t->addColumn('created_at', 'bigint', ['notnull' => true]);
  $t->setPrimaryKey(['id']);
  $t->addUniqueIndex(['file_id', 'stage', 'user_id'], 'ng_release_key');
  $t->addIndex(['user_id'], 'ng_release_user');
  return $schema;
 }
}
