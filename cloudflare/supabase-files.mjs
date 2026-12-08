// Server-only adapter for the private PDF review bucket.
export function supabaseFiles(env) {
  const bucket = env.SHOP_SUPABASE_FILES_BUCKET;
  const origin = env.SHOP_AUTH_URL?.replace(/\/$/, '');
  const key = env.SHOP_AUTH_SERVICE_ROLE_KEY;
  if (!/^[a-z0-9][a-z0-9-]{2,62}$/.test(bucket || '') ||
      !/^https:\/\/[a-z0-9]{10,40}\.supabase\.co$/.test(origin || '') ||
      !key) return null;

  const base = origin + '/storage/v1';
  const headers = { apikey: key, Authorization: 'Bearer ' + key };
  function request(path, options = {}) {
    return fetch(base + path, {
      ...options,
      headers: { ...headers, ...options.headers },
      // Never forward the service credential to a redirect target.
      redirect: 'manual',
      signal: AbortSignal.timeout(20000)
    });
  }

  async function isPrivate() {
    const response = await request('/bucket/' + bucket);
    if (!response.ok) {
      await response.body?.cancel();
      return false;
    }
    return (await response.json()).public === false;
  }

  async function get(path) {
    const response = await request('/object/authenticated/' + bucket + '/' + path);
    const length = response.headers.get('Content-Length');
    if (!response.ok || length === null || !/^\d+$/.test(length) || !response.body) {
      await response.body?.cancel();
      return null;
    }
    return { size: Number(length), body: response.body };
  }

  return {
    isPrivate,
    get,
    async put(path, data) {
      const response = await request('/object/' + bucket + '/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/pdf', 'x-upsert': 'true' },
        body: data
      });
      await response.body?.cancel();
      if (!response.ok) throw Error('Private file upload failed');
    },
    async head(path) {
      const file = await get(path);
      if (!file) return null;
      await file.body.cancel();
      return { size: file.size };
    }
  };
}
