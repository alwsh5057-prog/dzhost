import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';

const MAX_FILE = 2 * 1024 * 1024; // editable file size
const HIDDEN = new Set(['.home', '.deps', 'node_modules', '.dz']);

export class FileError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }

// Resolve a user-supplied relative path inside root. Rejects traversal and symlinks.
export function safePath(root, rel) {
  if (typeof rel !== 'string' || rel.includes('\0')) throw new FileError('مسار غير صالح');
  const full = path.resolve(root, '.' + path.sep + rel);
  if (full !== root && !full.startsWith(root + path.sep)) throw new FileError('مسار غير مسموح');
  let cur = root;
  for (const part of path.relative(root, full).split(path.sep).filter(Boolean)) {
    cur = path.join(cur, part);
    try { if (fs.lstatSync(cur).isSymbolicLink()) throw new FileError('روابط رمزية غير مسموحة'); } catch (e) { if (e instanceof FileError) throw e; break; }
  }
  return full;
}

export function listTree(root, rel = '') {
  const dir = safePath(root, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => !HIDDEN.has(d.name) && !d.isSymbolicLink())
    .map((d) => {
      const p = path.posix.join(rel.split(path.sep).join('/'), d.name);
      return d.isDirectory() ? { name: d.name, path: p, type: 'dir' } : { name: d.name, path: p, type: 'file', size: fs.statSync(path.join(dir, d.name)).size };
    })
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
}
export function readFile(root, rel) {
  const f = safePath(root, rel);
  const st = fs.statSync(f, { throwIfNoEntry: false });
  if (!st || !st.isFile()) throw new FileError('الملف غير موجود', 404);
  if (st.size > MAX_FILE) throw new FileError('الملف كبير جدا للتعديل');
  return fs.readFileSync(f, 'utf8');
}
export function writeFile(root, rel, content, quotaBytes) {
  if (Buffer.byteLength(content) > MAX_FILE) throw new FileError('الملف كبير جدا');
  if (dirSize(root) + Buffer.byteLength(content) > quotaBytes) throw new FileError('تجاوزت المساحة المسموحة');
  const f = safePath(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
}
export function deleteFile(root, rel) {
  const f = safePath(root, rel);
  if (f === root) throw new FileError('لا يمكن حذف المجلد الرئيسي');
  fs.rmSync(f, { recursive: true, force: true });
}
export function dirSize(dir) {
  let n = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    n += d.isDirectory() ? dirSize(p) : d.isFile() ? fs.statSync(p).size : 0;
  }
  return n;
}
// Extract a ZIP with zip-slip, symlink, entry-count and size guards. Replaces nothing; overwrites same names.
export function extractZip(buf, root, quotaBytes) {
  const zip = new AdmZip(buf);
  const entries = zip.getEntries();
  if (entries.length > 5000) throw new FileError('عدد الملفات كبير جدا');
  let total = 0;
  for (const e of entries) total += e.header.size;
  if (total > quotaBytes) throw new FileError('حجم الملفات بعد الفك كبير جدا');
  // If everything sits under one top folder, strip it.
  const names = entries.map((e) => e.entryName).filter((n) => !n.startsWith('__MACOSX'));
  const tops = new Set(names.map((n) => n.split('/')[0]));
  const strip = tops.size === 1 && names.every((n) => n.includes('/')) ? [...tops][0] + '/' : '';
  fs.mkdirSync(root, { recursive: true });
  for (const e of entries) {
    if (e.entryName.startsWith('__MACOSX')) continue;
    const mode = (e.attr >>> 16) & 0o170000;
    if (mode === 0o120000) continue; // skip symlinks
    const rel = strip && e.entryName.startsWith(strip) ? e.entryName.slice(strip.length) : e.entryName;
    if (!rel) continue;
    const target = safePath(root, rel);
    if (e.isDirectory) { fs.mkdirSync(target, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, e.getData());
  }
}
