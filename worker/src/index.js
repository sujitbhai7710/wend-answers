/**
 * Wend Answers API - Cloudflare Worker
 * Serves game data from D1 database with protected admin endpoints
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const WORD_COLORS = [
  '#e74c3c', // Red
  '#9b59b6', // Purple
  '#3498db', // Blue
  '#27ae60', // Green
  '#e67e22', // Orange
  '#1abc9c', // Teal
  '#f39c12', // Yellow
  '#e91e63', // Pink
];

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS,
    },
  });
}

function errorResponse(message, status = 400) {
  return jsonResponse({ error: message }, status);
}

function verifyAdminToken(request, env) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader) return false;
  const token = authHeader.replace('Bearer ', '');
  return token === env.ADMIN_SECRET;
}

/**
 * Parse LinkedIn Wend game data from the page HTML/API
 * Extracts grid letters, holes, and solution words
 */
function parseWendGameFromHTML(html) {
  // Extract cell data from HTML
  const cellRegex = /data-cell-idx="(\d+)"[^>]*(?:data-cell-is-hole="true")?[^>]*>[\s\S]*?<span[^>]*>([A-Z]?)<\/span>/g;
  const cells = {};
  let match;
  while ((match = cellRegex.exec(html)) !== null) {
    const idx = parseInt(match[1]);
    const isHole = html.substring(html.lastIndexOf('data-cell-idx', match.index), match.index).includes('data-cell-is-hole');
    cells[idx] = { letter: match[2], isHole };
  }
  return cells;
}

/**
 * Fetch game data from LinkedIn's internal API
 */
async function fetchWendGameData(env) {
  try {
    // LinkedIn Wend game page - the game data is embedded in the page
    const response = await fetch('https://www.linkedin.com/games/wend/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch LinkedIn page: ${response.status}`);
    }

    const html = await response.text();

    // Try to extract game data from the page's embedded JSON/JavaScript
    // The game data is typically in a script tag or embedded in React props
    const gameDataMatch = html.match(/"wendGamePuzzle":\s*(\{[^}]+\})/);
    const lettersMatch = html.match(/"puzzleLetters":\s*\[([^\]]+)\]/);
    const solutionMatch = html.match(/"solutionWords":\s*\[([^\]]+)\]/);
    const gridRowsMatch = html.match(/"gridRows":\s*(\d+)/);
    const gridColsMatch = html.match(/"gridCols":\s*(\d+)/);

    if (!lettersMatch) {
      throw new Error('Could not extract game data from LinkedIn page');
    }

    const puzzleLetters = JSON.parse(`[${lettersMatch[1]}]`);
    const gridRows = gridRowsMatch ? parseInt(gridRowsMatch[1]) : 6;
    const gridCols = gridColsMatch ? parseInt(gridColsMatch[1]) : 6;

    // Extract holes (empty cells)
    const holes = [];
    for (let i = 0; i < puzzleLetters.length; i++) {
      if (puzzleLetters[i] === '') {
        holes.push(i);
      }
    }

    // Extract solution words from sequencing indices
    const solutionWords = [];
    if (solutionMatch) {
      // Parse the solution words with their sequencing indices
      const wordBlocks = solutionMatch[0].match(/\{[^}]+\}/g) || [];
      for (let i = 0; i < wordBlocks.length; i++) {
        const indicesMatch = wordBlocks[i].match(/"sequencingIndex":\s*\[([^\]]+)\]/);
        if (indicesMatch) {
          const indices = JSON.parse(`[${indicesMatch[1]}]`);
          const word = indices.map(idx => puzzleLetters[idx]).join('');
          solutionWords.push({
            word,
            path: indices,
            color: WORD_COLORS[i % WORD_COLORS.length],
            sort_order: i,
          });
        }
      }
    }

    return {
      puzzleLetters,
      holes,
      solutionWords,
      gridRows,
      gridCols,
    };
  } catch (error) {
    console.error('Error fetching Wend game data:', error);
    throw error;
  }
}

/**
 * Get today's date string in IST (UTC+5:30)
 */
function getTodayIST() {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffset);
  return istTime.toISOString().split('T')[0];
}

/**
 * Calculate puzzle number based on date
 * Wend game started around June 2025
 */
function getPuzzleNumber(dateStr) {
  const startDate = new Date('2025-06-12');
  const currentDate = new Date(dateStr);
  const diffTime = currentDate - startDate;
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return diffDays + 1;
}

/**
 * Fetch and store today's game data
 */
async function fetchAndStoreGame(env) {
  const today = getTodayIST();
  const puzzleNumber = getPuzzleNumber(today);

  // Check if already exists
  const existing = await env.DB.prepare('SELECT id FROM games WHERE date = ?').bind(today).first();
  if (existing) {
    return { message: 'Game already exists for today', date: today, puzzleNumber };
  }

  // Fetch game data from LinkedIn
  const gameData = await fetchWendGameData(env);

  // Insert game
  const result = await env.DB.prepare(
    'INSERT INTO games (date, puzzle_number, grid_rows, grid_cols, puzzle_letters, holes) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(
    today,
    puzzleNumber,
    gameData.gridRows,
    gameData.gridCols,
    JSON.stringify(gameData.puzzleLetters),
    JSON.stringify(gameData.holes)
  ).run();

  const gameId = result.meta.last_row_id;

  // Insert words
  for (const word of gameData.solutionWords) {
    await env.DB.prepare(
      'INSERT INTO words (game_id, word, path, color, sort_order) VALUES (?, ?, ?, ?, ?)'
    ).bind(gameId, word.word, JSON.stringify(word.path), word.color, word.sort_order).run();
  }

  return {
    message: 'Game fetched and stored successfully',
    date: today,
    puzzleNumber,
    wordCount: gameData.solutionWords.length,
  };
}

/**
 * Format game data for API response
 */
async function formatGameData(game, env) {
  const words = await env.DB.prepare(
    'SELECT word, path, color, sort_order FROM words WHERE game_id = ? ORDER BY sort_order'
  ).bind(game.id).all();

  return {
    date: game.date,
    puzzleNumber: game.puzzle_number,
    gridRows: game.grid_rows,
    gridCols: game.grid_cols,
    puzzleLetters: JSON.parse(game.puzzle_letters),
    holes: JSON.parse(game.holes),
    solutionWords: words.results.map(w => ({
      word: w.word,
      path: JSON.parse(w.path),
      color: w.color,
    })),
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    try {
      // === PUBLIC API ENDPOINTS ===

      // GET /api/games/today - Today's game
      if (path === '/api/games/today' && request.method === 'GET') {
        const today = getTodayIST();
        const game = await env.DB.prepare(
          'SELECT * FROM games WHERE date = ?'
        ).bind(today).first();

        if (!game) {
          return errorResponse('No game found for today', 404);
        }

        return jsonResponse(await formatGameData(game, env));
      }

      // GET /api/games/date/:date - Game by date
      const dateMatch = path.match(/^\/api\/games\/date\/(\d{4}-\d{2}-\d{2})$/);
      if (dateMatch && request.method === 'GET') {
        const date = dateMatch[1];
        const game = await env.DB.prepare(
          'SELECT * FROM games WHERE date = ?'
        ).bind(date).first();

        if (!game) {
          return errorResponse('No game found for this date', 404);
        }

        return jsonResponse(await formatGameData(game, env));
      }

      // GET /api/games/recent - Recent games (last 10)
      if (path === '/api/games/recent' && request.method === 'GET') {
        const games = await env.DB.prepare(
          'SELECT * FROM games ORDER BY date DESC LIMIT 10'
        ).all();

        const result = [];
        for (const game of games.results) {
          const words = await env.DB.prepare(
            'SELECT word, color FROM words WHERE game_id = ? ORDER BY sort_order'
          ).bind(game.id).all();

          result.push({
            date: game.date,
            puzzleNumber: game.puzzle_number,
            gridRows: game.grid_rows,
            gridCols: game.grid_cols,
            words: words.results.map(w => ({ word: w.word, color: w.color })),
          });
        }

        return jsonResponse({ games: result });
      }

      // GET /api/games/archive - All games (paginated)
      if (path === '/api/games/archive' && request.method === 'GET') {
        const page = parseInt(url.searchParams.get('page') || '1');
        const limit = parseInt(url.searchParams.get('limit') || '30');
        const offset = (page - 1) * limit;

        const [games, countResult] = await Promise.all([
          env.DB.prepare(
            'SELECT * FROM games ORDER BY date DESC LIMIT ? OFFSET ?'
          ).bind(limit, offset).all(),
          env.DB.prepare('SELECT COUNT(*) as total FROM games').first(),
        ]);

        const result = [];
        for (const game of games.results) {
          const words = await env.DB.prepare(
            'SELECT word, color FROM words WHERE game_id = ? ORDER BY sort_order'
          ).bind(game.id).all();

          result.push({
            date: game.date,
            puzzleNumber: game.puzzle_number,
            words: words.results.map(w => ({ word: w.word, color: w.color })),
          });
        }

        return jsonResponse({
          games: result,
          pagination: {
            page,
            limit,
            total: countResult.total,
            totalPages: Math.ceil(countResult.total / limit),
          },
        });
      }

      // GET /api/games/search - Search games by word
      if (path === '/api/games/search' && request.method === 'GET') {
        const query = url.searchParams.get('q');
        if (!query) {
          return errorResponse('Search query parameter "q" is required');
        }

        const games = await env.DB.prepare(
          `SELECT DISTINCT g.* FROM games g 
           JOIN words w ON w.game_id = g.id 
           WHERE w.word LIKE ? 
           ORDER BY g.date DESC LIMIT 20`
        ).bind(`%${query}%`).all();

        const result = [];
        for (const game of games.results) {
          const words = await env.DB.prepare(
            'SELECT word, color FROM words WHERE game_id = ? ORDER BY sort_order'
          ).bind(game.id).all();

          result.push({
            date: game.date,
            puzzleNumber: game.puzzle_number,
            words: words.results.map(w => ({ word: w.word, color: w.color })),
          });
        }

        return jsonResponse({ games: result });
      }

      // === ADMIN API ENDPOINTS (Protected) ===

      // POST /api/admin/fetch-game - Fetch today's game from LinkedIn
      if (path === '/api/admin/fetch-game' && request.method === 'POST') {
        if (!verifyAdminToken(request, env)) {
          return errorResponse('Unauthorized', 401);
        }

        const result = await fetchAndStoreGame(env);
        return jsonResponse(result);
      }

      // POST /api/admin/add-game - Manually add a game
      if (path === '/api/admin/add-game' && request.method === 'POST') {
        if (!verifyAdminToken(request, env)) {
          return errorResponse('Unauthorized', 401);
        }

        const body = await request.json();
        const { date, puzzleLetters, holes, solutionWords, gridRows, gridCols } = body;

        if (!date || !puzzleLetters || !solutionWords) {
          return errorResponse('Missing required fields: date, puzzleLetters, solutionWords');
        }

        const puzzleNumber = body.puzzleNumber || getPuzzleNumber(date);

        // Insert game
        const result = await env.DB.prepare(
          'INSERT OR REPLACE INTO games (date, puzzle_number, grid_rows, grid_cols, puzzle_letters, holes) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(
          date,
          puzzleNumber,
          gridRows || 6,
          gridCols || 6,
          JSON.stringify(puzzleLetters),
          JSON.stringify(holes || [])
        ).run();

        const gameId = result.meta.last_row_id;

        // Delete existing words for this game
        await env.DB.prepare('DELETE FROM words WHERE game_id = ?').bind(gameId).run();

        // Insert words
        for (let i = 0; i < solutionWords.length; i++) {
          const w = solutionWords[i];
          await env.DB.prepare(
            'INSERT INTO words (game_id, word, path, color, sort_order) VALUES (?, ?, ?, ?, ?)'
          ).bind(
            gameId,
            w.word,
            JSON.stringify(w.path || []),
            w.color || WORD_COLORS[i % WORD_COLORS.length],
            i
          ).run();
        }

        return jsonResponse({
          message: 'Game added successfully',
          date,
          puzzleNumber,
          wordCount: solutionWords.length,
        });
      }

      // POST /api/admin/trigger-build - Trigger GitHub Actions build
      if (path === '/api/admin/trigger-build' && request.method === 'POST') {
        if (!verifyAdminToken(request, env)) {
          return errorResponse('Unauthorized', 401);
        }

        const githubToken = env.GITHUB_TOKEN;
        const repoOwner = env.GITHUB_REPO_OWNER || 'wend-answers';
        const repoName = env.GITHUB_REPO_NAME || 'wend-answers';

        const triggerResponse = await fetch(
          `https://api.github.com/repos/${repoOwner}/${repoName}/dispatches`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${githubToken}`,
              'Accept': 'application/vnd.github.v3+json',
              'User-Agent': 'wend-answers-worker',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              event_type: 'daily_update',
              client_payload: {
                date: getTodayIST(),
                triggered_by: 'cron',
              },
            }),
          }
        );

        if (!triggerResponse.ok) {
          const errorText = await triggerResponse.text();
          throw new Error(`GitHub dispatch failed: ${triggerResponse.status} - ${errorText}`);
        }

        return jsonResponse({ message: 'Build triggered successfully', date: getTodayIST() });
      }

      // === HEALTH CHECK ===
      if (path === '/api/health') {
        const dbCheck = await env.DB.prepare('SELECT 1 as ok').first();
        return jsonResponse({
          status: 'healthy',
          database: dbCheck?.ok === 1 ? 'connected' : 'error',
          timestamp: new Date().toISOString(),
        });
      }

      // 404 for unknown routes
      return errorResponse('Not found', 404);

    } catch (error) {
      console.error('Worker error:', error);
      return errorResponse(`Internal server error: ${error.message}`, 500);
    }
  },

  /**
   * Cron handler - runs at 1:31 PM IST daily
   * Fetches new game data and triggers GitHub Actions build
   */
  async scheduled(event, env, ctx) {
    console.log('Cron triggered at:', new Date().toISOString());

    try {
      // Step 1: Fetch and store today's game data
      const fetchResult = await fetchAndStoreGame(env);
      console.log('Fetch result:', fetchResult);

      // Step 2: Trigger GitHub Actions to rebuild the Pages site
      const githubToken = env.GITHUB_TOKEN;
      const repoOwner = env.GITHUB_REPO_OWNER;
      const repoName = env.GITHUB_REPO_NAME;

      if (githubToken && repoOwner && repoName) {
        const triggerResponse = await fetch(
          `https://api.github.com/repos/${repoOwner}/${repoName}/dispatches`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${githubToken}`,
              'Accept': 'application/vnd.github.v3+json',
              'User-Agent': 'wend-answers-worker',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              event_type: 'daily_update',
              client_payload: {
                date: getTodayIST(),
                triggered_by: 'cron',
              },
            }),
          }
        );

        if (!triggerResponse.ok) {
          console.error('GitHub dispatch failed:', triggerResponse.status);
        } else {
          console.log('GitHub Actions build triggered successfully');
        }
      } else {
        console.log('GitHub integration not configured, skipping build trigger');
      }

    } catch (error) {
      console.error('Cron error:', error);
    }
  },
};
