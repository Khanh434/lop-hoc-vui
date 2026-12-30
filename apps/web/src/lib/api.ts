export const SERVER_BASE =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'tauri:' || window.location.hostname === 'tauri.localhost')
    ? 'http://127.0.0.1:3001'
    : '';

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${SERVER_BASE}${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const internals = (window as unknown as {
    __TAURI_INTERNALS__?: { invoke: (c: string, a?: Record<string, unknown>) => Promise<T> };
  }).__TAURI_INTERNALS__;
  if (!internals) {
    throw new Error('Không ở trong môi trường Tauri');
  }
  return internals.invoke(cmd, args);
}

export async function saveTextFileCrossPlatform(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8;'
): Promise<string> {
  if (isTauriEnv()) {
    return tauriInvoke<string>('save_text_file', { filename, content });
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
