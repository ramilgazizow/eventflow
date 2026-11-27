import {handleKaiRequest,isKaiRequest} from './kai-schedule';

declare const SITE_FILES: Record<string,[contentType:string, base64:string]>;

export default {
  async fetch(request: Request) {
    const path = new URL(request.url).pathname;
    if (isKaiRequest(path)) return handleKaiRequest(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', {status: 405});
    const asset = Object.hasOwn(SITE_FILES, path === '/' ? '/index.html' : path)
      ? SITE_FILES[path === '/' ? '/index.html' : path] : null;
    if (!asset) return new Response('Not found', {status: 404});
    const [contentType, bytes] = asset;
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(bytes), byte => byte.charCodeAt(0)), {
      headers: {
        'content-type': contentType,
        'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      },
    });
  },
};
