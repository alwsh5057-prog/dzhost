const API = 'https://discord.com/api/v10';
async function call(token, method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: `Bot ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'DZHost (https://dzhost.local, 1.0)' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(data.message || `Discord HTTP ${r.status}`);
    e.status = r.status; e.discord = data; throw e;
  }
  return data;
}
export const discord = {
  getMe: (token) => call(token, 'GET', '/users/@me'),
  getApp: (token) => call(token, 'GET', '/oauth2/applications/@me'),
  // username and/or avatar (data URI). Discord limits username changes (about 2 per hour).
  patchMe: (token, patch) => call(token, 'PATCH', '/users/@me', patch),
};
export function inviteUrl(appId, permissions = '8') {
  const p = new URLSearchParams({ client_id: appId, scope: 'bot applications.commands', permissions });
  return `https://discord.com/oauth2/authorize?${p}`;
}
