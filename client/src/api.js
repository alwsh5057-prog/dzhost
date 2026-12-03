export async function api(method, path, body) {
  const isForm = body instanceof FormData;
  const r = await fetch('/api' + path, { method, credentials: 'same-origin',
    headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(data.error || 'حدث خطأ'); e.status = r.status; throw e; }
  return data;
}
