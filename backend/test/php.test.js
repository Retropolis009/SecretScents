import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const php=process.env.PHP_BIN||'php';
test('PHP lint and validation checks', () => {
  for (const file of ['bootstrap.php','lib.php','api.php','router.php','migrate.php','reset-admin.php','test/unit.php']) {
    const r=spawnSync(php,['-l',file],{encoding:'utf8'}); assert.equal(r.status,0,`${file}: ${r.stderr || r.error || r.stdout}`);
  }
  const r=spawnSync(php,['test/unit.php'],{encoding:'utf8'}); assert.equal(r.status,0,r.stderr || r.error || r.stdout); assert.match(r.stdout,/passed/);
});
