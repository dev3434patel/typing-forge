import { cp, lstat, mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { HEADER_CSP } from '../build/ads-config.mjs';

const root = path.resolve(import.meta.dirname, '..');
// Windows scanners may briefly hold a freshly copied directory. Retry the same
// atomic rename only; never merge trees, delete a destination or discard a stage.
async function renameDirectory(source, target) {
  for (let attempt = 0; ; attempt++) {
    try { return await rename(source, target); }
    catch (error) {
      if (process.platform !== 'win32' || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt >= 4) throw error;
      await pause([100, 250, 500, 1000][attempt]);
    }
  }
}
const destination = path.resolve(root, 'hosting-build');
const output = await mkdtemp(path.join(root, '.hosting-stage-'));
await mkdir(path.join(output, 'public_html/api'), { recursive: true });
await mkdir(path.join(output, 'sparowtype-private'), { recursive: true });
await cp(path.join(root, 'dist'), path.join(output, 'public_html'), { recursive: true });
for (const source of ['src', 'bin', 'public', 'resources', 'migrations', 'bootstrap.php', 'config.example.php', 'schema.sql', 'UNICODE-LICENSE.txt', '.htaccess']) {
  await cp(path.join(root, 'backend', source), path.join(output, 'sparowtype-private', source), { recursive: true });
}
await writeFile(path.join(output, 'public_html/api/index.php'), `<?php\ndeclare(strict_types=1);\nrequire dirname(__DIR__, 2).'/sparowtype-private/public/index.php';\n`);
await cp(path.join(root, 'backend/public/.htaccess'), path.join(output, 'public_html/api/.htaccess'));
// Content-hashed build files never change under the same name: let browsers keep them.
await writeFile(path.join(output, 'public_html/assets/.htaccess'), `<IfModule mod_headers.c>
  Header set Cache-Control "public, max-age=31536000, immutable"
</IfModule>
`);
await writeFile(path.join(output, 'public_html/.htaccess'), `Options -Indexes
<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "DENY"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), gyroscope=()"
  Header always set Content-Security-Policy "${HEADER_CSP}"
</IfModule>
<FilesMatch "^(sw\\.js|index\\.html|offline-build\\.json)$">
  <IfModule mod_headers.c>
    Header set Cache-Control "no-cache"
  </IfModule>
</FilesMatch>
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteRule ^api(?:/.*)?$ api/index.php [QSA,END]
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [L]
  RewriteRule ^ index.html [L]
</IfModule>
`);
const instructions = await readFile(path.join(root, 'docs/PHP_XAMPP_SETUP.md'), 'utf8');
await writeFile(path.join(output, 'SETUP.md'), instructions);
// Publish a fresh tree; merging into a prior package could retain a manually
// added secret or obsolete asset. Preserve the entire old output outside it.
const existing = await lstat(destination).catch(error => { if (error.code !== 'ENOENT') throw error; return null; });
if (existing) {
  if (!existing.isDirectory() || existing.isSymbolicLink()) throw new Error('hosting-build must be an ordinary directory. Existing output was preserved.');
  const archiveRoot = path.resolve(root, 'hosting-archive');
  const archive = path.resolve(archiveRoot, `${Date.now()}`);
  if (path.dirname(destination) !== root || path.dirname(archive) !== archiveRoot || path.dirname(archiveRoot) !== root) throw new Error('Hosting output path escaped the workspace.');
  await mkdir(archiveRoot, { recursive: true });
  await renameDirectory(destination, archive);
}
await renameDirectory(output, destination);
console.log('Hosting package created: hosting-build/public_html + hosting-build/sparowtype-private. No local credentials were copied.');
