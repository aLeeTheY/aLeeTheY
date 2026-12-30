const fs = require('fs');

const REPO = process.env.REPO;
const GITHUB_TOKEN = process.env.TRAFFIC_TOKEN;

if (!GITHUB_TOKEN || !REPO) {
  console.error('Error: TRAFFIC_TOKEN and REPO environment variables must be set.');
  process.exit(1);
}

const METRICS_FILE = 'visits_history.json';
const TOTAL_FILE = 'visits_total.json';

async function getLast14DaysTraffic() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/traffic/views`, {
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${GITHUB_TOKEN}`,
      'User-Agent': 'visitor-counter'
    }
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Failed to fetch traffic data: ${res.status} ${res.statusText}\n${errorText}`);
  }

  const data = await res.json();
  return data.views.map(item => ({
    date: item.timestamp.slice(0, 10),
    count: item.count,
    uniques: item.uniques
  }));
}

function readMetrics() {
  if (fs.existsSync(METRICS_FILE)) {
    const raw = fs.readFileSync(METRICS_FILE, 'utf-8');
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    } catch (e) {
      console.error(`${METRICS_FILE} is not valid JSON. Starting fresh.`);
    }
  }
  return [];
}

function mergeMetrics(existing, fetched) {
  const byDate = {};
  existing.forEach(entry => { byDate[entry.date] = entry; });
  fetched.forEach(entry => { byDate[entry.date] = entry; });
  return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
}

(async () => {
  try {
    const fetched = await getLast14DaysTraffic();
    const existing = readMetrics();
    const merged = mergeMetrics(existing, fetched);

    fs.writeFileSync(METRICS_FILE, JSON.stringify(merged, null, 2));
    console.log(`${METRICS_FILE} updated with ${merged.length} days`);

    const totalVisitors = merged.reduce((s, d) => s + (d.count || 0), 0);
    const totalUniqueVisitors = merged.reduce((s, d) => s + (d.uniques || 0), 0);

    fs.writeFileSync(
      TOTAL_FILE,
      JSON.stringify({ totalVisitors, totalUniqueVisitors }, null, 2)
    );
    console.log(`${TOTAL_FILE} updated: ${totalVisitors} views, ${totalUniqueVisitors} uniques`);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
})();
