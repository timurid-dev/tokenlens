export function assetLinks(env) {
  const certs = String(env.APP_CERTS || '')
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(c))
  if (!env.APP_PACKAGE || certs.length === 0) return null
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: env.APP_PACKAGE, sha256_cert_fingerprints: certs },
    },
  ]
}
