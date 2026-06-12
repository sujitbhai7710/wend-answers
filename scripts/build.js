#!/usr/bin/env node
/**
 * Build Script for Wend Answers Today
 * Fetches game data from the Worker API and generates static HTML pages
 * Used by GitHub Actions for daily rebuilds
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

const API_BASE = process.env.API_BASE || 'https://wend-answers-api.wend-answers.workers.dev';
const OUTPUT_DIR = path.join(__dirname, '..', 'frontend');

// ===================================
// HTTP Helper
// ===================================
function fetchJSON(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, { headers: { 'Accept': 'application/json' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error(`Failed to parse JSON from ${url}: ${e.message}`));
        }
      });
    }).on('error', reject);
  });
}

// ===================================
// Data Fetching
// ===================================
async function fetchGameData() {
  console.log('Fetching game data from API...');

  try {
    const [todayData, recentData] = await Promise.all([
      fetchJSON(`${API_BASE}/api/games/today`),
      fetchJSON(`${API_BASE}/api/games/recent`),
    ]);

    console.log(`Today's game: ${todayData.date}, ${todayData.solutionWords?.length || 0} words`);
    console.log(`Recent games: ${recentData.games?.length || 0}`);

    return { today: todayData, recent: recentData };
  } catch (error) {
    console.error('Failed to fetch game data:', error.message);
    throw error;
  }
}

async function fetchArchiveData(page = 1, limit = 100) {
  try {
    const data = await fetchJSON(`${API_BASE}/api/games/archive?page=${page}&limit=${limit}`);
    return data;
  } catch (error) {
    console.error('Failed to fetch archive data:', error.message);
    return { games: [], pagination: { total: 0, totalPages: 0 } };
  }
}

// ===================================
// Generate game-data.json for static fallback
// ===================================
async function generateStaticData() {
  console.log('Generating static data files...');

  try {
    const gameData = await fetchGameData();
    
    // Save today's data
    fs.writeFileSync(
      path.join(OUTPUT_DIR, 'data-today.json'),
      JSON.stringify(gameData.today, null, 2)
    );

    // Save recent data
    fs.writeFileSync(
      path.join(OUTPUT_DIR, 'data-recent.json'),
      JSON.stringify(gameData.recent, null, 2)
    );

    // Save archive data
    const archiveData = await fetchArchiveData();
    fs.writeFileSync(
      path.join(OUTPUT_DIR, 'data-archive.json'),
      JSON.stringify(archiveData, null, 2)
    );

    console.log('Static data files generated successfully!');
  } catch (error) {
    console.error('Warning: Could not generate static data:', error.message);
    console.log('Continuing build with API-fetched data at runtime...');
  }
}

// ===================================
// Generate sitemap.xml
// ===================================
async function generateSitemap() {
  console.log('Generating sitemap.xml...');

  const baseUrl = 'https://wendanswerstoday.online';
  const today = new Date().toISOString().split('T')[0];

  let urls = [
    { loc: baseUrl, changefreq: 'daily', priority: '1.0' },
    { loc: `${baseUrl}/today`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/archive`, changefreq: 'daily', priority: '0.8' },
    { loc: `${baseUrl}/how-to-play`, changefreq: 'monthly', priority: '0.5' },
    { loc: `${baseUrl}/about`, changefreq: 'monthly', priority: '0.3' },
  ];

  // Add archive pages
  try {
    const archiveData = await fetchArchiveData();
    if (archiveData.games) {
      archiveData.games.forEach(game => {
        urls.push({
          loc: `${baseUrl}/archive/${game.date}`,
          changefreq: 'yearly',
          priority: '0.6',
          lastmod: game.date,
        });
      });
    }
  } catch (error) {
    console.error('Warning: Could not fetch archive for sitemap:', error.message);
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod || today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

  fs.writeFileSync(path.join(OUTPUT_DIR, 'sitemap.xml'), sitemap);
  console.log('sitemap.xml generated!');
}

// ===================================
// Generate robots.txt
// ===================================
function generateRobots() {
  console.log('Generating robots.txt...');

  const robots = `User-agent: *
Allow: /

Sitemap: https://wendanswerstoday.online/sitemap.xml

# Disallow admin API endpoints
Disallow: /api/admin/
`;

  fs.writeFileSync(path.join(OUTPUT_DIR, 'robots.txt'), robots);
  console.log('robots.txt generated!');
}

// ===================================
// Main
// ===================================
async function main() {
  console.log('=== Wend Answers Today - Build Script ===');
  console.log(`API Base: ${API_BASE}`);
  console.log(`Output: ${OUTPUT_DIR}`);
  console.log('');

  await generateStaticData();
  await generateSitemap();
  generateRobots();

  console.log('');
  console.log('=== Build Complete ===');
}

main().catch(error => {
  console.error('Build failed:', error);
  process.exit(1);
});
