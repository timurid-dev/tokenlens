import { ICON_PNG_BASE64 } from './icon.js'
import { assetLinks } from './identity.js'
import { resolve } from './routes.js'

const UPSTREAM_TIMEOUT_MS = 25000

function json(status, body, ttl = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': ttl ? `public, max-age=${ttl}` : 'no-store',
      'x-data-source': 'CoinGecko API',
    },
  })
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET') return json(405, { error: 'method not allowed' })
    const url = new URL(request.url)
    let path
    try {
      path = decodeURIComponent(url.pathname)
    } catch {
      return json(400, { error: 'bad path' })
    }
    if (path === '/health') return json(200, { ok: true })
    if (path === '/.well-known/assetlinks.json') {
      const links = assetLinks(env)
      if (!links) return json(404, { error: 'not configured' })
      return new Response(JSON.stringify(links), {
        headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' },
      })
    }
    if (path === '/icon.png') {
      return new Response(
        Uint8Array.from(atob(ICON_PNG_BASE64), (c) => c.charCodeAt(0)),
        {
          headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' },
        },
      )
    }
    const route = resolve(path, url.searchParams, Math.floor(Date.now() / 1000))
    if (route.status) return json(route.status, { error: route.error })
    if (!env.CG_KEY) return json(503, { error: 'proxy is not configured' })

    const cacheKey = new Request(url.origin + '/c' + route.key, { method: 'GET' })
    const cache = caches.default
    const hit = await cache.match(cacheKey)
    if (hit) return hit

    if (env.UPSTREAM_LIMIT) {
      const ip = request.headers.get('cf-connecting-ip') || 'unknown'
      const { success } = await env.UPSTREAM_LIMIT.limit({ key: ip })
      if (!success) return json(429, { error: 'too many requests, try again in a minute' })
    }

    const base = env.CG_BASE || 'https://pro-api.coingecko.com/api/v3'
    const header = base.includes('pro-api') ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'
    let upstream
    try {
      upstream = await fetch(base + route.upstream, {
        headers: { accept: 'application/json', [header]: env.CG_KEY },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      })
    } catch {
      return json(504, { error: 'upstream timeout' })
    }
    const text = await upstream.text()
    if (!upstream.ok) {
      const status =
        upstream.status === 429 ? 429 : upstream.status === 400 || upstream.status === 404 ? upstream.status : 502
      return json(status, { error: 'upstream error', status: upstream.status })
    }
    let out = text
    if (route.shape) {
      try {
        out = JSON.stringify(route.shape(JSON.parse(text)))
      } catch {
        return json(502, { error: 'bad upstream response' })
      }
    }
    const res = new Response(out, {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': `public, max-age=${route.ttl}`,
        'x-data-source': 'CoinGecko API',
      },
    })
    ctx.waitUntil(cache.put(cacheKey, res.clone()))
    return res
  },
}
