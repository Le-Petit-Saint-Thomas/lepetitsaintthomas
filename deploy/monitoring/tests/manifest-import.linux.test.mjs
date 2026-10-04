import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync, readFileSync, lstatSync, existsSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const scripts = new URL('../scripts/', import.meta.url).pathname;
const manifest = '{"monitorIds":{"restaurant":1,"host":2},"notificationId":3,"configurationSha256":"' + 'a'.repeat(64) + '"}';
// Removing the host validation/atomic import would publish a hostile archive or
// overwrite/chmod the symlink target. Gate doubles only isolate local import:
// real reconcile.sh, docker-copy archive handling, filesystem and validator run.
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'kuma-manifest-'));
  const root = join(dir, 'root'), payload = join(dir, 'payload'), bin = join(dir, 'bin');
  for (const path of [root, payload, bin, join(root, 'state'), join(root, 'runtime/scripts')]) mkdirSync(path, { recursive: true });
  cpSync(scripts, join(payload, 'scripts'), { recursive: true });
  writeFileSync(join(payload, 'scripts/deploy.sh'), '#!/bin/bash\nexit 0\n');
  writeFileSync(join(root, 'runtime/scripts/backup.sh'), '#!/bin/bash\nprintf "%s\\n" "$FIXTURE_SNAPSHOT"\n');
  writeFileSync(join(root, 'runtime/scripts/route.sh'), '#!/bin/bash\ntouch "$LPST_MONITORING_ROOT/state/routed"\n');
  writeFileSync(join(root, 'runtime/release-lock.json'), '{}');
  writeFileSync(join(root, 'state/installation-id'), 'fixture');
  writeFileSync(join(dir, 'snapshot'), 'snapshot');
  const source = join(dir, 'managed.json');
  writeFileSync(source, manifest);
  writeFileSync(join(bin, 'docker'), `#!/usr/bin/env python3
import os,sys,tarfile,subprocess,base64
args=sys.argv[1:]
if args[0]=='compose':
 if 'ps' in args: print('fixture-container')
 elif 'node' in args: print('{"ownerReady":true}')
 sys.exit(0)
if args[0]=='cp' and args[1].startswith('fixture-container:'):
 if args[2]=='-':
  if os.environ.get('LPST_MANIFEST_TEST_ARCHIVE_FILE'):
   sys.stdout.buffer.write(open(os.environ['LPST_MANIFEST_TEST_ARCHIVE_FILE'],'rb').read());sys.exit(0)
  if os.environ.get('LPST_MANIFEST_TEST_ARCHIVE'):
   sys.stdout.buffer.write(base64.b64decode(os.environ['LPST_MANIFEST_TEST_ARCHIVE']));sys.exit(0)
  with tarfile.open(fileobj=sys.stdout.buffer,mode='w|',dereference=False) as archive:
   archive.add(os.environ['FIXTURE_SOURCE'],arcname='managed.json',recursive=False)
 else: sys.exit(subprocess.call(['cp','-a',os.environ['FIXTURE_SOURCE'],args[2]]))
` , { mode: 0o755 });
  const destination = join(root, 'state/managed.json');
  return { dir, root, source, destination, run(extra = {}) {
    return spawnSync('timeout', ['--kill-after=1', '4', 'bash', join(payload, 'scripts/reconcile.sh'), '0'.repeat(64), 'private'], {
      env: { ...process.env, PATH: bin + ':' + process.env.PATH, LPST_MONITORING_ROOT: root, FIXTURE_SOURCE: source, FIXTURE_SNAPSHOT: join(dir, 'snapshot'), ...extra },
      input: JSON.stringify({ credentials: {}, ageRecipient: 'age1' + 'q'.repeat(58) }), encoding: 'utf8', timeout: 5000,
    });
  }, cleanup() { rmSync(dir, { recursive: true, force: true }); } };
}
function rejected(f) {
  const result = f.run();
  assert.equal(result.error, undefined, 'fixture must execute the real entrypoint');
  assert.notEqual(result.status, 0, 'unsafe manifest was accepted');
  assert.equal(existsSync(join(f.root, 'state/routed')), false, 'rejection must precede routing');
}

test('ordinary container manifest imports as a private regular host file', () => {
  const f = fixture();
  try {
    const result = f.run();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(f.destination, 'utf8'), manifest);
    assert.equal(lstatSync(f.destination).isFile(), true);
    assert.equal(lstatSync(f.destination).mode & 0o777, 0o600);
    assert.equal(existsSync(join(f.root, 'state/routed')), true);
  } finally { f.cleanup(); }
});

test('container source symlink cannot publish or chmod its host target', () => {
  const f = fixture();
  try {
    const sentinel = join(f.dir, 'sentinel');
    writeFileSync(sentinel, manifest, { mode: 0o644 });
    rmSync(f.source); symlinkSync(sentinel, f.source);
    rejected(f);
    assert.equal(existsSync(f.destination), false);
    assert.equal(readFileSync(sentinel, 'utf8'), manifest);
    assert.equal(lstatSync(sentinel).mode & 0o777, 0o644);
  } finally { f.cleanup(); }
});

test('atomic replacement never opens an existing destination symlink', () => {
  const f = fixture();
  try {
    const sentinel = join(f.dir, 'sentinel');
    writeFileSync(sentinel, 'KEEP', { mode: 0o644 });
    symlinkSync(sentinel, f.destination);
    const result = f.run();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(sentinel, 'utf8'), 'KEEP');
    assert.equal(lstatSync(sentinel).mode & 0o777, 0o644);
    assert.equal(lstatSync(f.destination).isFile(), true);
    assert.equal(readFileSync(f.destination, 'utf8'), manifest);
  } finally { f.cleanup(); }
});

test('special container file cannot become the host manifest', () => {
  const f = fixture();
  try {
    rmSync(f.source);
    assert.equal(spawnSync('mkfifo', [f.source]).status, 0);
    rejected(f);
    assert.equal(existsSync(f.destination), false);
  } finally { f.cleanup(); }
});

for (const [name, content] of [
  ['malformed JSON', '{'],
  ['oversized content', ' '.repeat(65537)],
  ['missing configuration fingerprint', '{"monitorIds":{"host":1}}'],
  ['invalid monitor ID', '{"monitorIds":{"host":0},"configurationSha256":"' + 'a'.repeat(64) + '"}'],
  ['invalid notification ID', '{"monitorIds":{"host":1},"notificationId":-1,"configurationSha256":"' + 'a'.repeat(64) + '"}'],
  ['invalid fingerprint', '{"monitorIds":{"host":1},"configurationSha256":"bad"}'],
]) test(name + ' preserves the prior host manifest', () => {
  const f = fixture();
  try {
    writeFileSync(f.destination, 'PRIOR', { mode: 0o600 });
    writeFileSync(f.source, content);
    rejected(f);
    assert.equal(readFileSync(f.destination, 'utf8'), 'PRIOR');
    assert.equal(lstatSync(f.destination).mode & 0o777, 0o600);
  } finally { f.cleanup(); }
});


test('oversized archive metadata cannot bypass the bounded container input', () => {
  const f = fixture();
  try {
    const archive = spawnSync('python3', ['-c', `import io,sys,tarfile
content=sys.stdin.buffer.read()
with tarfile.open(fileobj=sys.stdout.buffer,mode='w|',format=tarfile.PAX_FORMAT) as archive:
 member=tarfile.TarInfo('managed.json');member.size=len(content)
 member.pax_headers={'comment':'x'*140000}
 archive.addfile(member,io.BytesIO(content))
`], { input: manifest, maxBuffer: 1048576 });
    assert.equal(archive.status, 0, archive.stderr?.toString());
    writeFileSync(f.destination, 'PRIOR', { mode: 0o600 });
    const archivePath = join(f.dir, 'large-archive.tar');
    writeFileSync(archivePath, archive.stdout);
    const result = f.run({ LPST_MANIFEST_TEST_ARCHIVE_FILE: archivePath });
    assert.equal(result.error, undefined, 'fixture must execute the real entrypoint');
    assert.notEqual(result.status, 0, 'oversized metadata was accepted');
    assert.equal(existsSync(join(f.root, 'state/routed')), false);
    assert.equal(readFileSync(f.destination, 'utf8'), 'PRIOR');
  } finally { f.cleanup(); }
});
