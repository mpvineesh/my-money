const NAV_API_ORIGIN = 'https://api.mfapi.in';

export async function fetchNavProviderData(path, fetchImpl = fetch) {
  const isSchemeList = path === 'schemes';
  const match = /^(\d{1,10})(\/latest)?$/.exec(path);
  if (!isSchemeList && !match) {
    throw new Error('Invalid mutual fund NAV request.');
  }

  const providerPath = isSchemeList
    ? '/mf'
    : `/mf/${match[1]}${match[2] || ''}`;
  const response = await fetchImpl(`${NAV_API_ORIGIN}${providerPath}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`NAV provider returned HTTP ${response.status}.`);
  }

  const data = await response.json();
  if (isSchemeList && !Array.isArray(data)) {
    throw new Error('NAV provider returned an invalid scheme list.');
  }
  if (!isSchemeList && (!data || !Array.isArray(data.data))) {
    throw new Error('NAV provider returned invalid NAV data.');
  }

  return data;
}
