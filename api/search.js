export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const term = String(req.query.q || '').trim().slice(0, 100);
  if (!term) return res.status(200).json({ results: [] });
  try {
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('term', term);
    url.searchParams.set('entity', 'song');
    url.searchParams.set('limit', '24');
    url.searchParams.set('country', 'US');
    const upstream = await fetch(url, { headers: { 'User-Agent': 'AuraTune/1.0' } });
    const raw = await upstream.text();
    if (!upstream.ok) return res.status(502).json({ error: `Music catalog returned ${upstream.status}` });
    let data;
    try { data = JSON.parse(raw); } catch { return res.status(502).json({ error: 'Music catalog returned an unreadable response' }); }
    const results = (data.results || []).map(t => ({
      id: String(t.trackId), title: t.trackName, artist: t.artistName,
      album: t.collectionName || '', artwork: (t.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
      previewUrl: t.previewUrl || '', trackUrl: t.trackViewUrl || '',
      duration: t.trackTimeMillis || 0
    }));
    res.status(200).json({ results });
  } catch (e) {
    res.status(500).json({ error: 'Search is temporarily unavailable. Please try again.' });
  }
}
