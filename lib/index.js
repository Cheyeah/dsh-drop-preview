/**
 * dsh-paste-input host half (derived from dsh-multimedia-webui-input, MIT):
 * attachment upload protocol — batches, staging, ownership marker, cleanup.
 */
import { createHash, randomUUID } from 'node:crypto';
import { execFile as execFileCallback } from 'node:child_process';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import {
  access,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export const name = 'dsh-drop-preview';
export const inject = ['webServer', 'loader', 'sessions'];

const API_ROOT = '/dsh-drop-preview/v1';
const OWNER_FILE = '.dsh-drop-preview.json';
const VISION_MODEL = 'deepseek-v4-flash-vision-exp';
const VISION_API_BASE = 'https://api.deepseek.com/v1';
const VISION_MAX_TOKENS = 4096;
const DEFAULT_VISION_PROMPT = `你是一名专业的图像识别助手。请仔细观察用户提供的图片，并完成以下任务：
1. 详细描述图片中的主要内容、物体、人物、文字、界面元素等。
2. 如果图片包含文字（代码、报错信息、UI 文本、文档、表格等），请逐字准确地转录所有可见文字。
3. 如果图片是截图（程序界面、终端、网页、图表、日志等），请重点描述其功能、状态和关键信息。
请用清晰、结构化、便于后续理解和引用原文的方式输出识别结果。
输出要求：完整转录模式必须逐字转录图片中的全部可见文字（代码、报错、UI、文档、表格、日志等），不要省略、不要概括；描述部分保持结构化。
完整转录：请输出图片中的全部信息，逐字准确。`;
const DEFAULT_LIMITS = Object.freeze({
  maxFileBytes: 1024 ** 3,
  maxBatchBytes: 2 * 1024 ** 3,
  maxFiles: 10_000,
  maxDepth: 64,
  maxConcurrentUploads: 4,
});

const execFile = promisify(execFileCallback);

const PS_ARGS = ['-NoProfile', '-NonInteractive', '-Sta'];

const DPI_AWARE_CS = `
using System;
using System.Runtime.InteropServices;
public class DshDpi {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
`;

async function runPowerShell(script, timeoutMs) {
  await execFile('powershell', [...PS_ARGS, '-Command', script], {
    timeout: timeoutMs ?? 120000,
    windowsHide: true,
  });
}

function fullScreenScript(outPath) {
  const safe = outPath.replace(/'/g, "''");
  return `
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class DshDpi {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
[DshDpi]::SetProcessDPIAware() | Out-Null
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$bmp.Save('${safe}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
`;
}

function regionScript(outPath) {
  const safe = outPath.replace(/'/g, "''");
  return `
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class DshDpi {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
[DshDpi]::SetProcessDPIAware() | Out-Null
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bg = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$gg = [System.Drawing.Graphics]::FromImage($bg)
$gg.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$pen = [System.Drawing.Pen]::new([System.Drawing.Color]::Cyan, 2)
$font = [System.Drawing.Font]::new('Arial', [single]12)
$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = 'None'
$form.StartPosition = 'Manual'
$form.Bounds = $b
$form.TopMost = $true
$form.ShowInTaskbar = $false
$form.BackColor = 'Black'
$form.Opacity = 0.4
$form.Cursor = [System.Windows.Forms.Cursors]::Cross
$form.KeyPreview = $true
$script:start = $null
$script:rect = $null
$form.Add_MouseDown({ param($s, $e) $script:start = $e.Location })
$form.Add_MouseMove({ param($s, $e) if ($script:start) { $x1 = [Math]::Min($script:start.X, $e.X); $y1 = [Math]::Min($script:start.Y, $e.Y); $x2 = [Math]::Max($script:start.X, $e.X); $y2 = [Math]::Max($script:start.Y, $e.Y); $script:rect = [System.Drawing.Rectangle]::FromLTRB($x1, $y1, $x2, $y2); $s.Invalidate() } })
$form.Add_Paint({ param($s, $e) try { if ($script:rect -and $script:rect.Width -gt 0 -and $script:rect.Height -gt 0) { $e.Graphics.DrawRectangle($pen, $script:rect); $e.Graphics.DrawString("$($script:rect.Width) x $($script:rect.Height)", $font, [System.Drawing.Brushes]::White, ($script:rect.X + 4), ($script:rect.Y + 4)) } } catch {} })
$form.Add_MouseUp({ param($s, $e) if ($script:start) { $x1 = [Math]::Min($script:start.X, $e.X); $y1 = [Math]::Min($script:start.Y, $e.Y); $x2 = [Math]::Max($script:start.X, $e.X); $y2 = [Math]::Max($script:start.Y, $e.Y); if (($x2 - $x1) -lt 2 -or ($y2 - $y1) -lt 2) { $script:start = $null; $script:rect = $null; $s.Close(); return } $script:rect = [System.Drawing.Rectangle]::FromLTRB($x1, $y1, $x2, $y2); $s.Close() } })
$form.Add_KeyDown({ param($s, $e) if ($e.KeyCode -eq 'Escape') { $script:start = $null; $script:rect = $null; $s.Close() } })
[System.Windows.Forms.Application]::Run($form)
if (-not $script:rect) { throw 'region selection cancelled' }
$x = $b.X + $script:rect.X
$y = $b.Y + $script:rect.Y
$w = $script:rect.Width
$h = $script:rect.Height
$out = New-Object System.Drawing.Bitmap $w, $h
$og = [System.Drawing.Graphics]::FromImage($out)
$og.CopyFromScreen($x, $y, 0, 0, [System.Drawing.Size]::new($w, $h))
$out.Save('${safe}', [System.Drawing.Imaging.ImageFormat]::Png)
$og.Dispose(); $out.Dispose(); $form.Dispose(); $gg.Dispose(); $bg.Dispose(); $pen.Dispose(); $font.Dispose()
`;
}

function windowCaptureScript(handle, outPath) {
  const safe = outPath.replace(/'/g, "''");
  return `
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class DshDpi {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
[DshDpi]::SetProcessDPIAware() | Out-Null
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class DshWinRect {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  public struct RECT { public int Left, Top, Right, Bottom; }
}
'@
$h = [IntPtr]::new(${handle})
$r = New-Object DshWinRect+RECT
[DshWinRect]::GetWindowRect($h, [ref]$r) | Out-Null
$w = $r.Right - $r.Left
$ht = $r.Bottom - $r.Top
if ($w -le 0 -or $ht -le 0) { throw 'window has empty bounds' }
$bmp = New-Object System.Drawing.Bitmap $w, $ht
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($r.Left, $r.Top, 0, 0, [System.Drawing.Size]::new($w, $ht))
$bmp.Save('${safe}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
`;
}

const WINDOW_LIST_CS = `
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;
public class DshWinEnum {
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lp);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern IntPtr GetShellWindow();
  public delegate bool EnumProc(IntPtr h, IntPtr lp);
  public struct RECT { public int Left, Top, Right, Bottom; }
  public static List<string> List() {
    var rows = new List<string>();
    IntPtr shell = GetShellWindow();
    EnumWindows((h, lp) => {
      if (h == shell || !IsWindowVisible(h)) return true;
      int len = GetWindowTextLength(h);
      if (len == 0) return true;
      var sb = new StringBuilder(len + 1);
      GetWindowText(h, sb, sb.Capacity);
      RECT r;
      if (!GetWindowRect(h, out r)) return true;
      int w = r.Right - r.Left, ht = r.Bottom - r.Top;
      if (w <= 0 || ht <= 0) return true;
      rows.Add(h.ToInt64() + "\t" + sb.ToString() + "\t" + r.Left + "\t" + r.Top + "\t" + w + "\t" + ht);
      return true;
    }, IntPtr.Zero);
    return rows;
  }
}
`;

/** 枚举可见顶层窗口（仅 Windows；其他平台返回空数组）。 */
async function listWindows() {
  if (process.platform !== 'win32') return [];
  const script = [
    "Add-Type -TypeDefinition @'",
    DPI_AWARE_CS,
    "'@",
    '[DshDpi]::SetProcessDPIAware() | Out-Null',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    "Add-Type -TypeDefinition @'",
    WINDOW_LIST_CS,
    "'@",
    '[DshWinEnum]::List()',
  ].join('\n');
  const { stdout } = await execFile('powershell', [...PS_ARGS, '-Command', script], {
    timeout: 30000,
    windowsHide: true,
  });
  const windows = [];
  for (const line of String(stdout).split(/\r?\n/)) {
    const parts = line.split('\t');
    if (parts.length !== 6) continue;
    const handle = parts[0].trim();
    if (!/^\d+$/.test(handle)) continue;
    const x = Number(parts[2]);
    const y = Number(parts[3]);
    const width = Number(parts[4]);
    const height = Number(parts[5]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) continue;
    if (width <= 0 || height <= 0) continue;
    // 最小化窗口的坐标是 -32000；窗口位置明显越出屏幕边界时也无法可靠截图/生成缩略图
    if (x < -8 || y < -8) continue;
    windows.push({ handle, title: parts[1], x, y, width, height });
  }
  return windows.sort((a, b) => a.title.localeCompare(b.title, 'zh'));
}

/** 捕获桌面/窗口为 PNG。
 * mode: full 全屏 / region 桌面自由框选 / window 指定窗口（handle 为窗口句柄）。
 */
async function captureScreen({ mode = 'full', handle = '' } = {}) {
  const outPath = join(tmpdir(), `dsh-drop-preview-shot-${randomUUID()}.png`);
  if (process.platform === 'win32') {
    if (mode === 'region') {
      await runPowerShell(regionScript(outPath), 180000);
      return outPath;
    }
    if (mode === 'window' && handle !== '') {
      await runPowerShell(windowCaptureScript(handle, outPath), 60000);
      return outPath;
    }
    await runPowerShell(fullScreenScript(outPath), 60000);
    return outPath;
  }
  if (process.platform === 'darwin') {
    if (mode === 'region') await execFile('screencapture', ['-i', outPath], { timeout: 180000 });
    else if (mode === 'window') await execFile('screencapture', ['-w', outPath], { timeout: 180000 });
    else await execFile('screencapture', ['-x', outPath], { timeout: 60000 });
    return outPath;
  }
  // Linux: ImageMagick（区域/窗口为交互式框选）
  if (mode === 'region' || mode === 'window') {
    await execFile('import', [outPath], { timeout: 180000 });
  } else {
    await execFile('import', ['-window', 'root', outPath], { timeout: 60000 });
  }
  return outPath;
}

function json(res, status, value) {
  const body = `${JSON.stringify(value)}\n`;
  res.writeHead(status, {
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
    'content-type': 'application/json; charset=utf-8',
  });
  res.end(body);
}

function error(res, status, code, message) {
  json(res, status, { ok: false, error: { code, message } });
}

function header(headers, name) {
  const value = headers[name];
  return typeof value === 'string' ? value : undefined;
}

function authority(value) {
  try {
    return new URL(`http://${value}`);
  } catch {
    return undefined;
  }
}

function canonicalAuthority(raw, parsed) {
  const port = parsed.port !== '' ? parsed.port : new URL(`https://${raw}`).port;
  return port === '' ? parsed.hostname : `${parsed.hostname}:${port}`;
}

function isLoopback(hostname) {
  const host = hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1');
  return host === 'localhost' || host === '::1' || host === '127.0.0.1'
    || host.startsWith('127.');
}

function trustedRequest(req, trustedHosts) {
  const host = header(req.headers, 'host');
  if (host === undefined) return false;
  const parsedHost = authority(host);
  if (parsedHost === undefined) return false;
  const listed = trustedHosts.some((entry) => {
    const parsed = authority(entry);
    if (parsed === undefined) return false;
    return canonicalAuthority(entry, parsed) === parsed.hostname
      ? parsed.hostname === parsedHost.hostname
      : parsed.host === parsedHost.host;
  });
  if (!isLoopback(parsedHost.hostname) && !listed) return false;
  if (header(req.headers, 'sec-fetch-site') === 'cross-site') return false;
  const origin = header(req.headers, 'origin');
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === parsedHost.host;
  } catch {
    return false;
  }
}

async function readJson(req, maxBytes = 1024 * 1024) {
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error(`JSON body exceeds ${maxBytes} bytes`);
    parts.push(chunk);
  }
  const text = Buffer.concat(parts).toString('utf8');
  return JSON.parse(text === '' ? '{}' : text);
}

function sourceTrustedHosts(ctx) {
  for (const entry of ctx.loader.entries()) {
    if (entry.options.name !== '@deepseek-ai/dsh-client-connection') continue;
    const value = entry.fiber?.config?.trustedHosts;
    if (Array.isArray(value) && value.every(item => typeof item === 'string')) return value;
  }
  return [];
}

function sessionDirectoryName(sessionId) {
  const slug = sessionId.replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 48) || 'session';
  const digest = createHash('sha256').update(sessionId).digest('hex').slice(0, 12);
  return `${slug}-${digest}`;
}

function rawSegments(path) {
  if (typeof path !== 'string' || path === '' || path.includes('\0')) {
    throw new Error('attachment path must be a non-empty string');
  }
  const normalized = path.replaceAll('\\', '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized)) {
    throw new Error(`attachment path must be relative: ${JSON.stringify(path)}`);
  }
  const parts = normalized.split('/');
  if (parts.some(part => part === '' || part === '.' || part === '..')) {
    throw new Error(`attachment path contains an unsafe segment: ${JSON.stringify(path)}`);
  }
  return parts;
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

function safeSegment(segment) {
  let next = segment.normalize('NFC').replace(/[<>:"|?*\u0000-\u001f\\]/g, '_');
  if (process.platform === 'win32') {
    next = next.replace(/[. ]+$/g, match => '_'.repeat(match.length));
    if (WINDOWS_RESERVED.test(next)) next = `_${next}`;
  }
  if (next === '' || next === '.' || next === '..') next = '_';
  return next;
}

function appendCollisionSuffix(path, index) {
  const extension = extname(path);
  const stem = basename(path, extension);
  return join(dirname(path), `${stem}~${index}${extension}`);
}

function mapFiles(files, limits) {
  if (!Array.isArray(files) || files.length === 0) throw new Error('at least one file is required');
  if (files.length > limits.maxFiles) throw new Error(`file count exceeds ${limits.maxFiles}`);
  const rawPaths = new Set();
  const allocatedFiles = new Set([process.platform === 'win32' ? OWNER_FILE.toLowerCase() : OWNER_FILE]);
  const allocatedDirectories = new Set();
  const rows = [];
  let totalBytes = 0;
  for (const [index, input] of files.entries()) {
    if (typeof input !== 'object' || input === null) throw new Error(`file ${index} is not an object`);
    const parts = rawSegments(input.path);
    if (parts.length > limits.maxDepth) throw new Error(`file ${index} exceeds depth ${limits.maxDepth}`);
    const rawPath = parts.join('/');
    if (rawPaths.has(rawPath)) throw new Error(`duplicate attachment path: ${rawPath}`);
    for (const existing of rawPaths) {
      if (existing.startsWith(`${rawPath}/`) || rawPath.startsWith(`${existing}/`)) {
        throw new Error(`file/directory attachment path conflict: ${existing} and ${rawPath}`);
      }
    }
    rawPaths.add(rawPath);
    if (!Number.isSafeInteger(input.size) || input.size < 0 || input.size > limits.maxFileBytes) {
      throw new Error(`file ${rawPath} has invalid or excessive size`);
    }
    totalBytes += input.size;
    if (totalBytes > limits.maxBatchBytes) throw new Error(`batch exceeds ${limits.maxBatchBytes} bytes`);
    let actualPath = parts.map(safeSegment).join('/');
    let collision = 1;
    const collisionKey = value => process.platform === 'win32' ? value.toLowerCase() : value;
    const parentKeys = value => {
      const parts = value.split('/');
      return parts.slice(0, -1).map((_, index) => collisionKey(parts.slice(0, index + 1).join('/')));
    };
    while (allocatedFiles.has(collisionKey(actualPath)) || allocatedDirectories.has(collisionKey(actualPath))) {
      actualPath = appendCollisionSuffix(actualPath, collision++).split(sep).join('/');
    }
    const parents = parentKeys(actualPath);
    if (parents.some(parent => allocatedFiles.has(parent))) {
      throw new Error(`cross-platform filename mapping creates a file/directory conflict: ${rawPath}`);
    }
    allocatedFiles.add(collisionKey(actualPath));
    for (const parent of parents) allocatedDirectories.add(parent);
    rows.push({
      index,
      originalPath: rawPath,
      actualPath,
      size: input.size,
      type: typeof input.type === 'string' ? input.type.slice(0, 256) : '',
      lastModified: Number.isFinite(input.lastModified) ? Number(input.lastModified) : undefined,
    });
  }
  return { rows, totalBytes };
}

function ensureInside(root, target) {
  const rel = relative(root, target);
  if (rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))) return;
  throw new Error(`resolved attachment path escapes its root: ${target}`);
}

function currentSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') throw new Error('sessionId is required');
  const session = ctx.sessions.get(sessionId);
  if (session === undefined) throw new Error(`live session not found: ${sessionId}`);
  const cwd = session.header.cwd;
  if (typeof cwd !== 'string' || cwd === '') throw new Error(`session has no workspace cwd: ${sessionId}`);
  return { session, cwd: resolve(cwd) };
}

async function findByName(root, name, maxDepth, maxEntries) {
  const results = [];
  let visited = 0;
  const walk = async (dir, depth) => {
    if (depth > maxDepth || results.length >= 10) return;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (visited >= maxEntries) return;
      visited += 1;
      const full = join(dir, entry.name);
      try {
        ensureInside(root, full);
      } catch {
        continue;
      }
      if (entry.isDirectory()) {
        if (depth < maxDepth) await walk(full, depth + 1);
      } else if (entry.name.toLowerCase() === name.toLowerCase()) {
        results.push(full);
        if (results.length >= 10) return;
      }
    }
  };
  await walk(root, 0);
  return results;
}

async function writeRequest(req, target, expectedBytes) {
  await mkdir(dirname(target), { recursive: true });
  const handle = await open(target, 'wx');
  let received = 0;
  try {
    for await (const chunk of req) {
      received += chunk.length;
      if (received > expectedBytes) throw new Error('upload body exceeds declared file size');
      await handle.write(chunk);
    }
    if (received !== expectedBytes) {
      throw new Error(`upload body size mismatch: expected ${expectedBytes}, received ${received}`);
    }
    await handle.sync();
  } catch (cause) {
    await handle.close().catch(() => {});
    await rm(target, { force: true }).catch(() => {});
    throw cause;
  }
  await handle.close();
}

async function ownedSends(sessionRoot, expectedSessionId) {
  let entries;
  try {
    entries = await readdir(sessionRoot, { withFileTypes: true });
  } catch (cause) {
    if (cause?.code === 'ENOENT') return [];
    throw cause;
  }
  const owned = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '.staging') continue;
    const directory = join(sessionRoot, entry.name);
    try {
      const marker = JSON.parse(await readFile(join(directory, OWNER_FILE), 'utf8'));
      if (marker?.owner === name && marker?.version === 1
        && (expectedSessionId === undefined || marker.sessionId === expectedSessionId)) {
        owned.push({
          directory,
          bytes: Number.isSafeInteger(marker.totalBytes) && marker.totalBytes >= 0
            ? marker.totalBytes
            : 0,
          files: Array.isArray(marker.files) ? marker.files.length : 0,
        });
      }
    } catch {
      // Unknown content is not ours and must survive cleanup.
    }
  }
  return owned;
}

function sessionAttachmentsRoot(cwd, sessionId) {
  return join(cwd, '.dsh', 'tmp', 'attachments', sessionDirectoryName(sessionId));
}

function workspaceAttachmentsRoot(cwd) {
  return join(cwd, '.dsh', 'tmp', 'attachments');
}

async function workspaceOwnedSends(root) {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (cause) {
    if (cause?.code === 'ENOENT') return { sessionDirectories: 0, sends: [] };
    throw cause;
  }
  const sends = [];
  let sessionDirectories = 0;
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '.staging') continue;
    const sessionRoot = join(root, entry.name);
    ensureInside(root, sessionRoot);
    const owned = await ownedSends(sessionRoot);
    if (owned.length === 0) continue;
    sessionDirectories += 1;
    sends.push(...owned);
  }
  return { sessionDirectories, sends };
}

function usageOf(owned) {
  return {
    sends: owned.length,
    files: owned.reduce((sum, row) => sum + row.files, 0),
    bytes: owned.reduce((sum, row) => sum + row.bytes, 0),
  };
}

export function apply(ctx, config = {}) {
  const limits = { ...DEFAULT_LIMITS, ...(config.limits ?? {}) };
  const batches = new Map();

  const abortBatch = async (batch) => {
    batches.delete(batch.id);
    await rm(batch.stagingRoot, { force: true, recursive: true });
  };

  const route = async (req, res) => {
    const trustedHosts = sourceTrustedHosts(ctx);
    if (!trustedRequest(req, trustedHosts)) {
      error(res, 403, 'forbidden', 'request failed the DSH Host/Origin trust fence');
      return;
    }
    const url = new URL(req.url ?? '/', 'http://dsh.internal');
    const suffix = url.pathname.slice(API_ROOT.length);
    try {
      if (req.method === 'GET' && suffix === '/health') {
        json(res, 200, { ok: true, plugin: name, protocol: 1 });
        return;
      }

      if (req.method === 'GET' && suffix === '/screenshot') {
        const query = new URL(req.url ?? '/', 'http://dsh.internal');
        const mode = query.searchParams.get('mode') ?? 'full';
        const handle = query.searchParams.get('handle') ?? '';
        if (!['full', 'region', 'window'].includes(mode)) {
          error(res, 400, 'bad-request', `unknown screenshot mode: ${mode}`);
          return;
        }
        if (handle !== '' && !/^\d+$/.test(handle)) {
          error(res, 400, 'bad-request', 'invalid window handle');
          return;
        }
        if (mode === 'window' && handle === '') {
          try {
            const windows = await listWindows();
            json(res, 200, { ok: true, windows });
          } catch (cause) {
            const detail = cause instanceof Error ? cause.message : String(cause);
            error(res, 500, 'screenshot-failed', `window enumeration failed: ${detail}`);
          }
          return;
        }
        let outPath;
        try {
          outPath = await captureScreen({ mode, handle });
          const data = await readFile(outPath);
          const stamp = new Date().toISOString().replace(/[:.]/g, '-');
          json(res, 200, {
            ok: true,
            screenshot: {
              name: `screenshot-${mode}-${stamp}.png`,
              mime: 'image/png',
              size: data.length,
              base64: data.toString('base64'),
            },
          });
        } catch (cause) {
          const detail = cause instanceof Error ? cause.message : String(cause);
          error(res, 500, 'screenshot-failed', `desktop screenshot failed: ${detail}`);
        } finally {
          if (outPath !== undefined) {
            await rm(outPath, { force: true }).catch(() => {});
          }
        }
        return;
      }

      if (req.method === 'GET' && suffix === '/image') {
        const query = new URL(req.url ?? '/', 'http://dsh.internal');
        const sessionId = query.searchParams.get('sessionId') ?? '';
        const rel = query.searchParams.get('rel') ?? '';
        const md = query.searchParams.get('md') ?? '';
        if (sessionId === '' || rel === '') {
          error(res, 400, 'bad-request', 'sessionId and rel are required');
          return;
        }
        const { cwd } = currentSession(ctx, sessionId);
        const normalize = value => value.replaceAll('\\', '/').replace(/^\.\//, '').replace(/^\/+/, '');
        const relNorm = normalize(rel);
        if (relNorm === '' || relNorm.includes('\0')) {
          error(res, 400, 'bad-request', 'invalid image path');
          return;
        }
        const mdNorm = normalize(md);
        const base = mdNorm === '' || !mdNorm.includes('/') ? '' : dirname(mdNorm);
        const candidates = [];
        candidates.push(resolve(cwd, ...relNorm.split('/')));
        if (base !== '') candidates.push(resolve(cwd, base, ...relNorm.split('/')));
        let found;
        for (const candidate of candidates) {
          try {
            await access(candidate);
            ensureInside(cwd, candidate);
            found = candidate;
            break;
          } catch {
            // keep looking
          }
        }
        if (found === undefined) {
          const imageName = basename(relNorm);
          if (imageName !== '' && imageName !== '.' && imageName !== '..') {
            const matches = await findByName(cwd, imageName, 3, 20000);
            found = matches[0];
          }
        }
        if (found === undefined) {
          error(res, 404, 'image-not-found', `image not found: ${rel}`);
          return;
        }
        const imageMime = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.gif': 'image/gif',
          '.webp': 'image/webp',
          '.svg': 'image/svg+xml',
          '.bmp': 'image/bmp',
          '.ico': 'image/x-icon',
          '.avif': 'image/avif',
        }[extname(found).toLowerCase()];
        if (imageMime === undefined) {
          error(res, 404, 'not-image', `resolved file is not an image: ${found}`);
          return;
        }
        const data = await readFile(found);
        res.writeHead(200, {
          'cache-control': 'no-store',
          'content-length': data.length,
          'content-type': imageMime,
        });
        res.end(data);
        return;
      }

      if (req.method === 'POST' && suffix === '/batches') {
        const input = await readJson(req);
        const { cwd } = currentSession(ctx, input.sessionId);
        await access(cwd);
        const mapped = mapFiles(input.files, limits);
        const id = randomUUID();
        const sessionKey = sessionDirectoryName(input.sessionId);
        const attachmentsRoot = join(cwd, '.dsh', 'tmp', 'attachments');
        const stagingRoot = join(attachmentsRoot, '.staging', id);
        ensureInside(attachmentsRoot, stagingRoot);
        await mkdir(stagingRoot, { recursive: true });
        const batch = {
          id,
          sessionId: input.sessionId,
          sessionKey,
          cwd,
          attachmentsRoot,
          stagingRoot,
          files: mapped.rows,
          totalBytes: mapped.totalBytes,
          uploaded: new Set(),
          activeUploads: 0,
          createdAt: new Date().toISOString(),
        };
        batches.set(id, batch);
        json(res, 201, {
          ok: true,
          batchId: id,
          files: batch.files.map(file => ({ index: file.index, actualPath: file.actualPath })),
        });
        return;
      }

      const fileMatch = /^\/batches\/([^/]+)\/files\/(\d+)$/.exec(suffix);
      if (req.method === 'PUT' && fileMatch !== null) {
        const batch = batches.get(fileMatch[1]);
        if (batch === undefined) throw new Error('unknown or expired upload batch');
        currentSession(ctx, batch.sessionId);
        const index = Number(fileMatch[2]);
        const file = batch.files[index];
        if (file === undefined) throw new Error(`unknown file index ${index}`);
        if (batch.uploaded.has(index)) throw new Error(`file index ${index} was already uploaded`);
        if (batch.activeUploads >= limits.maxConcurrentUploads) {
          error(res, 429, 'too-many-uploads', 'too many concurrent attachment uploads');
          return;
        }
        const declared = Number(header(req.headers, 'content-length'));
        if (!Number.isSafeInteger(declared) || declared !== file.size) {
          throw new Error(`Content-Length must equal declared file size ${file.size}`);
        }
        const target = resolve(batch.stagingRoot, file.actualPath);
        ensureInside(batch.stagingRoot, target);
        batch.activeUploads += 1;
        try {
          await writeRequest(req, target, file.size);
          batch.uploaded.add(index);
        } finally {
          batch.activeUploads -= 1;
        }
        json(res, 200, { ok: true, index });
        return;
      }

      const commitMatch = /^\/batches\/([^/]+)\/commit$/.exec(suffix);
      if (req.method === 'POST' && commitMatch !== null) {
        const batch = batches.get(commitMatch[1]);
        if (batch === undefined) throw new Error('unknown or expired upload batch');
        currentSession(ctx, batch.sessionId);
        if (batch.activeUploads !== 0) throw new Error('uploads are still in progress');
        if (batch.uploaded.size !== batch.files.length) {
          throw new Error(`batch is incomplete: ${batch.uploaded.size}/${batch.files.length} files uploaded`);
        }
        const sendId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
        const sessionRoot = join(batch.attachmentsRoot, batch.sessionKey);
        const finalRoot = join(sessionRoot, sendId);
        ensureInside(batch.attachmentsRoot, finalRoot);
        const marker = {
          owner: name,
          version: 1,
          sessionId: batch.sessionId,
          createdAt: batch.createdAt,
          committedAt: new Date().toISOString(),
          totalBytes: batch.totalBytes,
          files: batch.files.map(({ index, originalPath, actualPath, size, type, lastModified }) => ({
            index, originalPath, actualPath, size, type, lastModified,
          })),
        };
        await writeFile(join(batch.stagingRoot, OWNER_FILE), `${JSON.stringify(marker, null, 2)}\n`, { flag: 'wx' });
        await mkdir(sessionRoot, { recursive: true });
        await rename(batch.stagingRoot, finalRoot);
        batches.delete(batch.id);
        json(res, 200, {
          ok: true,
          root: finalRoot,
          manifest: join(finalRoot, OWNER_FILE),
          files: batch.files.map(file => ({
            originalPath: file.originalPath,
            actualPath: file.actualPath,
            absolutePath: join(finalRoot, ...file.actualPath.split('/')),
            size: file.size,
          })),
        });
        return;
      }

      const abortMatch = /^\/batches\/([^/]+)$/.exec(suffix);
      if (req.method === 'DELETE' && abortMatch !== null) {
        const batch = batches.get(abortMatch[1]);
        if (batch !== undefined) await abortBatch(batch);
        json(res, 200, { ok: true });
        return;
      }

      if (req.method === 'POST' && suffix === '/usage/session') {
        const input = await readJson(req);
        const { cwd } = currentSession(ctx, input.sessionId);
        const owned = await ownedSends(sessionAttachmentsRoot(cwd, input.sessionId), input.sessionId);
        json(res, 200, {
          ok: true,
          ...usageOf(owned),
        });
        return;
      }

      if (req.method === 'POST' && suffix === '/usage/workspace') {
        const input = await readJson(req);
        const { cwd } = currentSession(ctx, input.sessionId);
        const owned = await workspaceOwnedSends(workspaceAttachmentsRoot(cwd));
        json(res, 200, {
          ok: true,
          sessionDirectories: owned.sessionDirectories,
          ...usageOf(owned.sends),
        });
        return;
      }

      if (req.method === 'POST' && suffix === '/cleanup/session') {
        const input = await readJson(req);
        const { cwd } = currentSession(ctx, input.sessionId);
        const root = sessionAttachmentsRoot(cwd, input.sessionId);
        const owned = await ownedSends(root, input.sessionId);
        for (const row of owned) {
          ensureInside(root, row.directory);
          await rm(row.directory, { force: true, recursive: true });
        }
        json(res, 200, {
          ok: true,
          deletedSends: owned.length,
          deletedFiles: owned.reduce((sum, row) => sum + row.files, 0),
          deletedBytes: owned.reduce((sum, row) => sum + row.bytes, 0),
        });
        return;
      }

      if (req.method === 'POST' && suffix === '/cleanup/workspace') {
        const input = await readJson(req);
        const { cwd } = currentSession(ctx, input.sessionId);
        const root = workspaceAttachmentsRoot(cwd);
        const owned = await workspaceOwnedSends(root);
        for (const row of owned.sends) {
          ensureInside(root, row.directory);
          await rm(row.directory, { force: true, recursive: true });
        }
        json(res, 200, {
          ok: true,
          deletedSessionDirectories: owned.sessionDirectories,
          deletedSends: owned.sends.length,
          deletedFiles: owned.sends.reduce((sum, row) => sum + row.files, 0),
          deletedBytes: owned.sends.reduce((sum, row) => sum + row.bytes, 0),
        });
        return;
      }

      if (req.method === 'POST' && suffix === '/recognize') {
        const input = await readJson(req);
        const imageBase64 = typeof input.imageBase64 === 'string' ? input.imageBase64 : '';
        const mimeType = typeof input.mimeType === 'string' && input.mimeType !== '' ? input.mimeType : 'image/png';
        const prompt = typeof input.prompt === 'string' && input.prompt !== '' ? input.prompt : DEFAULT_VISION_PROMPT;
        if (imageBase64 === '') {
          error(res, 400, 'bad-request', 'imageBase64 is required');
          return;
        }
        const credentials = ctx.get('credentials');
        let apiKey = '';
        if (credentials !== undefined) {
          const hit = await credentials.resolve('DEEPSEEK_API_KEY');
          apiKey = hit && hit.value ? String(hit.value) : '';
        }
        if (apiKey === '') {
          error(res, 500, 'vision-config', 'DEEPSEEK_API_KEY credential is not configured');
          return;
        }
        const upstream = await fetch(`${VISION_API_BASE}/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: VISION_MODEL,
            messages: [{
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
              ],
            }],
            max_tokens: VISION_MAX_TOKENS,
          }),
        });
        const payload = await upstream.json();
        const text = payload && Array.isArray(payload.choices) && payload.choices[0]?.message
          ? String(payload.choices[0].message.content ?? '')
          : '';
        if (!upstream.ok || text === '') {
          const detail = typeof payload?.error?.message === 'string' ? payload.error.message : String(upstream.status);
          error(res, 502, 'vision-upstream', `DeepSeek vision failed: ${detail}`);
          return;
        }
        json(res, 200, { ok: true, text });
        return;
      }

      error(res, 404, 'not-found', 'unknown attachment endpoint');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      error(res, 400, 'attachment-request-failed', message);
    }
  };

  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: API_ROOT, handler: route }),
    'dsh-drop-preview: upload route',
  );
  ctx.effect(() => {
    const interval = setInterval(() => {
      const cutoff = Date.now() - 60 * 60 * 1000;
      for (const batch of batches.values()) {
        if (batch.activeUploads !== 0 || Date.parse(batch.createdAt) >= cutoff) continue;
        void abortBatch(batch).catch(cause => ctx.logger.warn(cause));
      }
    }, 10 * 60 * 1000);
    interval.unref?.();
    return () => clearInterval(interval);
    }, 'dsh-drop-preview: abandoned batch TTL');
  ctx.effect(() => async () => {
    const active = [...batches.values()];
    batches.clear();
    await Promise.all(active.map(batch => rm(batch.stagingRoot, { force: true, recursive: true })));
  }, 'dsh-drop-preview: staging cleanup');
}
