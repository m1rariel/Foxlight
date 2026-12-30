// Bake a single public HTTPS receiver into both packages. Empty means offline.
export function diagnosticsEndpoint(value = process.env.FOXLIGHT_TELEMETRY_URL ?? '') {
  if (value === '') return '';
  if (typeof value === 'string' && value.length <= 512 &&
      /^https:\/\/[a-zA-Z0-9.-]+(?::[0-9]{1,5})?(?:\/[a-zA-Z0-9._~-]+)*\/?$/.test(value)) {
    const url = URL.parse(value);
    if (url && url.port !== '0' && !value.split('/').some(part => part === '.' || part === '..') &&
        url.hostname.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
      return url.href;
    }
  }
  throw Error('Invalid FOXLIGHT_TELEMETRY_URL. Expected a public HTTPS URL without credentials, query or fragment.');
}
