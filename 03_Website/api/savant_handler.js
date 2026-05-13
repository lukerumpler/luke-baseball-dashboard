// api/savant.js  — Vercel serverless function
// Proxies Baseball Savant CSV leaderboard requests server-side (no CORS issues)
// Usage: /api/savant?endpoint=expected_statistics&year=2026
//        /api/savant?endpoint=statcast_leaderboard&year=2026
//        /api/savant?endpoint=bat-tracking&year=2026
//        /api/savant?endpoint=sprint_speed&year=2026
//        /api/savant?endpoint=oaa&year=2026

const https = require('https');

const ENDPOINTS = {
  expected_statistics: (y) =>
    `https://baseballsavant.mlb.com/leaderboard/expected_statistics?type=batter&year=${y}&position=&team=&min=1&csv=true`,
  statcast_leaderboard: (y) =>
    `https://baseballsavant.mlb.com/statcast_leaderboard?year=${y}&abs=0&player_type=batter&min_pa=1&csv=true`,
  'bat-tracking': (y) =>
    `https://baseballsavant.mlb.com/leaderboard/bat-tracking?attackZone=&batSide=&contactType=&count=&csv=true&handedness=&minSwings=1&minGroupSwings=1&pitchType=&seasonStart=${y}&seasonEnd=${y}&team=&type=batter`,
  sprint_speed: (y) =>
    `https://baseballsavant.mlb.com/sprint_speed_leaderboard?year=${y}&position=&team=&min=0&csv=true`,
  oaa: (y) =>
    `https://baseballsavant.mlb.com/leaderboard/outs_above_average?type=Batter&year=${y}&team=&range=year&min=1&pos=&roles=&viz=Show&csv=true`,
};

function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const options = {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        Referer: 'https://baseballsavant.mlb.com/',
      },
    };
    https
      .get(url, options, (res) => {
        // Follow redirects
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchUrl(res.headers.location).then(resolve).catch(reject);
        }
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve({ status: res.statusCode, body: data }));
      })
      .on('error', reject);
  });
}

module.exports = async (req, res) => {
  const { endpoint, year } = req.query;
  const y = year || '2026';

  if (!endpoint || !ENDPOINTS[endpoint]) {
    res.status(400).json({ error: 'Invalid endpoint. Use: ' + Object.keys(ENDPOINTS).join(', ') });
    return;
  }

  const url = ENDPOINTS[endpoint](y);

  try {
    const result = await fetchUrl(url);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate'); // Cache 1 hour on Vercel edge
    res.status(result.status).send(result.body);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
