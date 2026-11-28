// Thin, typed layer over @forge/bridge.
import { invoke, requestJira, router, view } from '@forge/bridge';
import type { Result } from '@shared/domain/contract';
import { setDateLocale } from './components/ui';

export class AppError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** Invokes a resolver handler and unwraps its Result envelope. */
export async function call<T>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  let r: Result<T>;
  try {
    r = (await invoke(name, payload)) as Result<T>;
  } catch (e) {
    throw new AppError('invoke-failed', `The Clashflow backend did not respond (${e instanceof Error ? e.message : String(e)}).`);
  }
  if (!r || typeof r !== 'object') throw new AppError('bad-response', 'Unexpected response from the Clashflow backend.');
  if (!r.ok) throw new AppError(r.error.code, r.error.message);
  return r.data;
}

/** Retries transient failures (rate limits, timeouts) with backoff. */
export async function callWithRetry<T>(name: string, payload: Record<string, unknown>, attempts = 3): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await call<T>(name, payload);
    } catch (e) {
      last = e;
      const code = e instanceof AppError ? e.code : '';
      const transient = code === 'rate-limited' || code === 'invoke-failed' || code.startsWith('http-5');
      if (!transient || i === attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw last;
}

export interface ForgeViewContext {
  siteUrl?: string;
  locale?: string;
  extension?: {
    project?: { id: string; key: string };
    issue?: { id: string; key: string };
  };
}

export async function getContext(): Promise<ForgeViewContext> {
  const ctx = (await view.getContext()) as ForgeViewContext;
  setDateLocale(ctx.locale);
  return ctx;
}

export function enableTheme(): void {
  void view.theme.enable().catch(() => undefined);
}

export function jqlUrl(jql: string): string {
  return `/issues/?jql=${encodeURIComponent(jql)}`;
}

export function openJql(jql: string): void {
  void router.open(jqlUrl(jql));
}

export function openIssue(key: string): void {
  void router.open(`/browse/${key}`);
}

export function openUrl(url: string): void {
  void router.open(url);
}

// ---------------------------------------------------------------------------
// Attachments (Spike A primary path: browser multipart; fallback A2: backend)
// ---------------------------------------------------------------------------

let uploadMode: 'browser' | 'backend' = (sessionStorage.getItem('clashflow.uploadMode') as 'browser' | 'backend' | null) ?? 'browser';

export function currentUploadMode(): string {
  return uploadMode;
}

async function uploadViaBrowser(issueKey: string, fileName: string, mimeType: string, bytes: Uint8Array): Promise<string> {
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart], { type: mimeType }), fileName);
  const res = await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`, {
    method: 'POST',
    headers: { 'X-Atlassian-Token': 'no-check' },
    body: form,
  });
  if (!res.ok) throw new AppError(`http-${res.status}`, `Attachment upload failed (${res.status}).`);
  const json = (await res.json()) as Array<{ id: string }>;
  const id = json[0]?.id;
  if (!id) throw new AppError('upload', 'Attachment upload returned no id.');
  return id;
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function uploadViaBackend(issueKey: string, fileName: string, mimeType: string, bytes: Uint8Array): Promise<string> {
  let data = bytes;
  let name = fileName;
  let type = mimeType;
  if (data.byteLength > 350_000 && mimeType.startsWith('image/')) {
    data = await downscaleImage(bytes, mimeType, 1600, 340_000);
    name = fileName.replace(/\.(png|jpe?g)$/i, '.jpg');
    type = 'image/jpeg';
  }
  if (data.byteLength > 350_000) throw new AppError('too-large', `${fileName} is too large for the fallback upload path.`);
  const r = await callWithRetry<{ id: string }>('uploadAttachment', { issueKey, fileName: name, mimeType: type, base64: toBase64(data) });
  return r.id;
}

export async function uploadAttachment(issueKey: string, fileName: string, mimeType: string, bytes: Uint8Array): Promise<string> {
  if (uploadMode === 'browser') {
    try {
      return await uploadViaBrowser(issueKey, fileName, mimeType, bytes);
    } catch (e) {
      if (e instanceof AppError && (e.code === 'http-403' || e.code === 'http-404')) throw e;
      uploadMode = 'backend';
      sessionStorage.setItem('clashflow.uploadMode', 'backend');
    }
  }
  return uploadViaBackend(issueKey, fileName, mimeType, bytes);
}

/** Downloads an attachment's bytes (redirect=false avoids the media CDN and its CSP). */
export async function fetchAttachment(id: string): Promise<Uint8Array> {
  const res = await requestJira(`/rest/api/3/attachment/content/${encodeURIComponent(id)}?redirect=false`);
  if (!res.ok) throw new AppError(`http-${res.status}`, `Could not download attachment ${id} (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

export function mimeOf(bytes: Uint8Array): string {
  return bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : 'image/png';
}

async function loadBitmap(bytes: Uint8Array, mimeType: string): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([bytes as BlobPart], { type: mimeType }));
}

async function canvasJpeg(bmp: ImageBitmap, maxW: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxW / bmp.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas not available');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', quality));
}

export async function downscaleImage(bytes: Uint8Array, mimeType: string, maxW: number, maxBytes: number): Promise<Uint8Array> {
  const bmp = await loadBitmap(bytes, mimeType);
  for (const [w, q] of [[maxW, 0.85], [maxW * 0.75, 0.75], [maxW * 0.5, 0.7], [maxW * 0.35, 0.6]] as const) {
    const blob = await canvasJpeg(bmp, w, q);
    if (blob.size <= maxBytes) return new Uint8Array(await blob.arrayBuffer());
  }
  throw new Error('Image could not be made small enough');
}

/** ≤ ~30 KB JPEG data URL used as the KVS thumbnail (Spike C fallback). */
export async function thumbnailDataUrl(bytes: Uint8Array): Promise<string> {
  const small = await downscaleImage(bytes, mimeOf(bytes), 360, 28_000);
  return `data:image/jpeg;base64,${toBase64(small)}`;
}

export function downloadBlob(data: Uint8Array | string, fileName: string, mimeType: string): void {
  const blob = new Blob([data as BlobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Runs tasks with bounded concurrency. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!, i);
      }
    }),
  );
  return out;
}
