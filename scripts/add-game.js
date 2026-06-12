#!/usr/bin/env node
/**
 * Fetch current Wend game data from LinkedIn and add it to the database via API
 * This can be run manually or as part of the daily cron
 */

const https = require('https');

const API_BASE = process.env.API_BASE || 'https://wend-answers-api.wend-answers.workers.dev';
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'change-me-admin-secret';

// Current game data extracted from LinkedIn Wend (June 13, 2026)
const CURRENT_GAME = {
  date: '2026-06-13',
  puzzleNumber: 1,
  gridRows: 6,
  gridCols: 6,
  puzzleLetters: ['H','S','','','O','H','T','I','','','R','P','E','W','O','Z','I','M','B','A','N','H','I','I','A','L','','','P','R','H','P','','','S','H'],
  holes: [2, 3, 8, 9, 26, 27, 32, 33],
  solutionWords: [
    { word: 'HIP', path: [21, 22, 28], color: '#27ae60' },
    { word: 'WISH', path: [13, 7, 1, 0], color: '#9b59b6' },
    { word: 'SHRIMP', path: [34, 35, 29, 23, 17, 11], color: '#e67e22' },
    { word: 'HORIZON', path: [5, 4, 10, 16, 15, 14, 20], color: '#3498db' },
    { word: 'ALPHABET', path: [19, 25, 31, 30, 24, 18, 12, 6], color: '#e74c3c' },
  ]
};

// Previous game data (June 12, 2026) - sample
const PREV_GAME = {
  date: '2026-06-12',
  puzzleNumber: 0,
  gridRows: 6,
  gridCols: 6,
  puzzleLetters: ['F','L','A','M','E','S','C','R','O','W','N','D','B','I','T','E','A','R','P','L','U','M','B','S','H','A','Z','E','L','S','G','R','I','P','E','D'],
  holes: [],
  solutionWords: [
    { word: 'CROWN', path: [7,8,9,10,11], color: '#9b59b6' },
    { word: 'FLAME', path: [0,1,2,3,4], color: '#e74c3c' },
    { word: 'BITER', path: [12,13,14,15,16], color: '#e67e22' },
    { word: 'PLUMB', path: [18,19,20,21,22], color: '#3498db' },
    { word: 'GRIPED', path: [30,31,32,33,34,35], color: '#27ae60' },
  ]
};

function postJSON(url, data, token) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      port: 443,
      path: urlObj.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);
    req.write(JSON.stringify(data));
    req.end();
  });
}

async function addGame(game) {
  console.log(`Adding game for ${game.date}...`);
  try {
    const result = await postJSON(`${API_BASE}/api/admin/add-game`, game, ADMIN_SECRET);
    console.log(`  Status: ${result.status}`);
    console.log(`  Response:`, result.data);
    return result;
  } catch (error) {
    console.error(`  Error adding game for ${game.date}:`, error.message);
    return { status: 500, data: { error: error.message } };
  }
}

async function main() {
  console.log('=== Adding Wend Game Data ===\n');

  // Add previous games
  await addGame(PREV_GAME);

  // Add current game
  await addGame(CURRENT_GAME);

  console.log('\n=== Done ===');
}

main().catch(console.error);
