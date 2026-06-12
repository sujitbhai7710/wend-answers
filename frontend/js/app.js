/**
 * Wend Answers Today - Frontend JavaScript
 * Handles game grid rendering, API calls, and UI interactions
 */

// API Base URL - uses the Worker API directly
// Pages Functions with service binding will also proxy /api/* routes
const API_BASE = 'https://wend-answers-api.wendapi.workers.dev/api';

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

/**
 * Format date for display
 */
function formatDate(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateShort(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Get today's date string
 */
function getTodayStr() {
  const now = new Date();
  // Convert to IST (UTC+5:30)
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + (istOffset + now.getTimezoneOffset() * 60000));
  return istTime.toISOString().split('T')[0];
}

/**
 * Render the Wend game grid
 */
function renderGrid(container, puzzleLetters, holes, gridCols, solutionWords) {
  container.innerHTML = '';
  container.style.gridTemplateColumns = `repeat(${gridCols}, 1fr)`;

  const holesSet = new Set(holes);
  const solvedCells = {}; // cell index -> color

  // Map solution words to cells
  if (solutionWords) {
    solutionWords.forEach((word, idx) => {
      const color = word.color || WORD_COLORS[idx % WORD_COLORS.length];
      word.path.forEach(cellIdx => {
        if (!solvedCells[cellIdx]) {
          solvedCells[cellIdx] = color;
        }
      });
    });
  }

  puzzleLetters.forEach((letter, idx) => {
    const cell = document.createElement('div');
    cell.className = 'wend-cell';

    if (holesSet.has(idx) || letter === '') {
      cell.classList.add('hole-cell');
      cell.setAttribute('data-cell-is-hole', 'true');
    } else {
      cell.classList.add('letter-cell');
      const span = document.createElement('span');
      span.className = 'cell-letter';
      span.textContent = letter;
      cell.appendChild(span);

      // Apply solved color if available
      if (solvedCells[idx]) {
        cell.classList.add('solved');
        cell.style.background = solvedCells[idx];
      }
    }

    cell.setAttribute('data-cell-idx', idx);
    container.appendChild(cell);
  });
}

/**
 * Render word chips in the hero card
 */
function renderWordChips(container, solutionWords) {
  container.innerHTML = '';
  if (!solutionWords) return;

  solutionWords.forEach((word, idx) => {
    const chip = document.createElement('span');
    chip.className = 'hero-clue-chip';
    chip.style.background = word.color || WORD_COLORS[idx % WORD_COLORS.length];
    chip.style.color = 'white';
    chip.textContent = `${word.word}`;
    container.appendChild(chip);
  });
}

/**
 * Render answer words list
 */
function renderAnswerWords(container, solutionWords) {
  container.innerHTML = '';
  if (!solutionWords) return;

  solutionWords.forEach((word, idx) => {
    const color = word.color || WORD_COLORS[idx % WORD_COLORS.length];
    const wordDiv = document.createElement('div');
    wordDiv.className = 'answer-word';
    wordDiv.style.borderLeftColor = color;

    // Letter bubbles
    const lettersDiv = document.createElement('div');
    lettersDiv.style.display = 'flex';
    lettersDiv.style.gap = '3px';

    word.word.split('').forEach(letter => {
      const bubble = document.createElement('span');
      bubble.className = 'answer-word-letter';
      bubble.style.background = color;
      bubble.textContent = letter;
      lettersDiv.appendChild(bubble);
    });

    wordDiv.appendChild(lettersDiv);

    // Word text
    const textSpan = document.createElement('span');
    textSpan.className = 'answer-word-text';
    textSpan.textContent = word.word;
    wordDiv.appendChild(textSpan);

    // Checkmark
    const check = document.createElement('span');
    check.className = 'answer-word-check';
    check.innerHTML = '&#10003;';
    wordDiv.appendChild(check);

    container.appendChild(wordDiv);
  });
}

/**
 * Render recent archive cards
 */
function renderRecentCards(container, games) {
  container.innerHTML = '';
  if (!games || games.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted); text-align:center;">No recent puzzles available yet.</p>';
    return;
  }

  games.forEach(game => {
    const card = document.createElement('a');
    card.href = `/archive/${game.date}`;
    card.className = 'archive-card';

    const header = document.createElement('div');
    header.className = 'archive-card-header';
    header.innerHTML = `
      <span class="archive-card-number">#${game.puzzleNumber}</span>
      <span class="archive-card-date">${formatDateShort(game.date)}</span>
    `;

    const clues = document.createElement('div');
    clues.className = 'archive-card-clues';
    if (game.words) {
      game.words.slice(0, 3).forEach(w => {
        const pill = document.createElement('span');
        pill.className = 'archive-clue-pill';
        pill.textContent = w.word;
        if (w.color) {
          pill.style.background = w.color;
          pill.style.color = 'white';
        }
        clues.appendChild(pill);
      });
    }

    const link = document.createElement('div');
    link.className = 'archive-card-link';
    link.textContent = 'View Answer \u2192';

    card.appendChild(header);
    card.appendChild(clues);
    card.appendChild(link);
    container.appendChild(card);
  });
}

/**
 * Load and render today's game data on the homepage
 */
async function loadHomePage() {
  try {
    const response = await fetch(`${API_BASE}/games/today`);
    const data = await response.json();

    if (response.ok) {
      // Set date
      const heroDate = document.getElementById('hero-date');
      if (heroDate) heroDate.textContent = formatDate(data.date);

      // Render grid
      const grid = document.getElementById('wend-grid');
      if (grid) {
        renderGrid(grid, data.puzzleLetters, data.holes, data.gridCols, data.solutionWords);
      }

      // Render word chips
      const chips = document.getElementById('word-chips');
      if (chips) {
        renderWordChips(chips, data.solutionWords);
      }

      // Render answer words
      const answerWords = document.getElementById('answer-words');
      if (answerWords) {
        renderAnswerWords(answerWords, data.solutionWords);
      }

      // Update last updated date
      const lastUpdated = document.getElementById('last-updated-date');
      if (lastUpdated) lastUpdated.textContent = formatDate(data.date);
    }
  } catch (error) {
    console.error('Failed to load today\'s game:', error);
  }

  // Load recent games
  try {
    const response = await fetch(`${API_BASE}/games/recent`);
    const data = await response.json();

    if (response.ok) {
      const recentCards = document.getElementById('recent-cards');
      if (recentCards) {
        renderRecentCards(recentCards, data.games);
      }
    }
  } catch (error) {
    console.error('Failed to load recent games:', error);
  }
}

/**
 * Load today's answer page
 */
async function loadTodayPage() {
  try {
    const response = await fetch(`${API_BASE}/games/today`);
    const data = await response.json();

    if (response.ok) {
      // Update page title and meta
      document.title = `LinkedIn Wend Answer Today (${formatDate(data.date)}) - Wend Answers Today`;

      // Set date
      const dateLabel = document.querySelector('.date-label');
      if (dateLabel) dateLabel.textContent = formatDate(data.date);

      // Render grid
      const grid = document.getElementById('wend-grid');
      if (grid) {
        renderGrid(grid, data.puzzleLetters, data.holes, data.gridCols, data.solutionWords);
      }

      // Render answer words
      const answerWords = document.getElementById('answer-words');
      if (answerWords) {
        renderAnswerWords(answerWords, data.solutionWords);
      }

      // Render explanations
      const explanations = document.getElementById('word-explanations');
      if (explanations && data.solutionWords) {
        explanations.innerHTML = '';
        data.solutionWords.forEach((word, idx) => {
          const color = word.color || WORD_COLORS[idx % WORD_COLORS.length];
          const div = document.createElement('div');
          div.className = 'word-explanation';
          div.style.borderLeftColor = color;
          div.innerHTML = `
            <h4 style="color:${color}">${word.word}</h4>
            <p>Path through grid: ${word.path.map(i => {
              const letter = data.puzzleLetters[i];
              return `<strong>${letter}</strong>(${i % data.gridCols + 1},${Math.floor(i / data.gridCols) + 1})`;
            }).join(' \u2192 ')}</p>
          `;
          explanations.appendChild(div);
        });
      }

      // Update structured data with today's info
      const ldJson = document.getElementById('today-ld-json');
      if (ldJson) {
        const structuredData = {
          "@context": "https://schema.org",
          "@type": "Article",
          "headline": `LinkedIn Wend Answer Today - ${formatDate(data.date)}`,
          "description": `LinkedIn Wend answers for ${formatDate(data.date)}, puzzle #${data.puzzleNumber}. Words: ${data.solutionWords.map(w => w.word).join(', ')}.`,
          "datePublished": data.date,
          "dateModified": data.date,
          "author": {
            "@type": "Organization",
            "name": "Wend Answers Today"
          },
          "publisher": {
            "@type": "Organization",
            "name": "Wend Answers Today",
            "logo": {
              "@type": "ImageObject",
              "url": "https://wendanswerstoday.online/favicon.png"
            }
          }
        };
        ldJson.textContent = JSON.stringify(structuredData);
      }
    }
  } catch (error) {
    console.error('Failed to load today\'s game:', error);
  }
}

/**
 * Load archive page
 */
async function loadArchivePage(page = 1) {
  try {
    const response = await fetch(`${API_BASE}/games/archive?page=${page}&limit=30`);
    const data = await response.json();

    if (response.ok) {
      const archiveList = document.getElementById('archive-list');
      if (archiveList) {
        archiveList.innerHTML = '';
        data.games.forEach(game => {
          const item = document.createElement('a');
          item.href = `/archive/${game.date}`;
          item.className = 'archive-list-item';

          const numberDiv = document.createElement('div');
          numberDiv.className = 'archive-item-number';
          numberDiv.textContent = `#${game.puzzleNumber}`;

          const wordsDiv = document.createElement('div');
          wordsDiv.className = 'archive-item-words';
          if (game.words) {
            game.words.forEach(w => {
              const pill = document.createElement('span');
              pill.className = 'archive-word-pill';
              pill.style.background = w.color || WORD_COLORS[0];
              pill.textContent = w.word;
              wordsDiv.appendChild(pill);
            });
          }

          const arrow = document.createElement('div');
          arrow.className = 'archive-item-arrow';
          arrow.innerHTML = '\u2192';

          item.appendChild(numberDiv);
          item.appendChild(wordsDiv);
          item.appendChild(arrow);
          archiveList.appendChild(item);
        });
      }

      // Pagination
      const pagination = document.getElementById('pagination');
      if (pagination && data.pagination) {
        pagination.innerHTML = '';
        for (let i = 1; i <= data.pagination.totalPages; i++) {
          const link = document.createElement(i === page ? 'span' : 'a');
          link.textContent = i;
          if (i === page) {
            link.className = 'active';
          } else {
            link.href = `/archive?page=${i}`;
          }
          pagination.appendChild(link);
        }
      }
    }
  } catch (error) {
    console.error('Failed to load archive:', error);
  }
}

/**
 * Load a specific date's game
 */
async function loadGameByDate(date) {
  try {
    const response = await fetch(`${API_BASE}/games/date/${date}`);
    const data = await response.json();

    if (response.ok) {
      // Update page elements
      document.title = `LinkedIn Wend Answer - ${formatDate(data.date)} - Wend Answers Today`;

      const dateLabel = document.querySelector('.date-label');
      if (dateLabel) dateLabel.textContent = formatDate(data.date);

      const grid = document.getElementById('wend-grid');
      if (grid) {
        renderGrid(grid, data.puzzleLetters, data.holes, data.gridCols, data.solutionWords);
      }

      const answerWords = document.getElementById('answer-words');
      if (answerWords) {
        renderAnswerWords(answerWords, data.solutionWords);
      }
    }
  } catch (error) {
    console.error('Failed to load game:', error);
  }
}

// ===================================
// FAQ Accordion
// ===================================
function initFAQ() {
  document.querySelectorAll('.faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.contains('open');

      // Close all
      document.querySelectorAll('.faq-item').forEach(i => i.classList.remove('open'));

      // Toggle current
      if (!isOpen) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      } else {
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  });
}

// ===================================
// Mobile Menu
// ===================================
function initMobileMenu() {
  const btn = document.getElementById('mobile-menu-btn');
  const menu = document.getElementById('mobile-menu');
  if (btn && menu) {
    btn.addEventListener('click', () => {
      menu.classList.toggle('open');
      const svg = btn.querySelector('svg');
      if (svg) {
        svg.innerHTML = menu.classList.contains('open')
          ? '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'
          : '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>';
      }
    });

    menu.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => {
        menu.classList.remove('open');
      });
    });
  }
}

// ===================================
// Initialization
// ===================================
document.addEventListener('DOMContentLoaded', () => {
  initFAQ();
  initMobileMenu();

  // Determine which page we're on and load appropriate data
  const path = window.location.pathname;

  if (path === '/' || path === '/index.html') {
    loadHomePage();
  } else if (path === '/today' || path === '/today.html') {
    loadTodayPage();
  } else if (path === '/archive' || path === '/archive.html') {
    const params = new URLSearchParams(window.location.search);
    const page = parseInt(params.get('page') || '1');
    loadArchivePage(page);
  } else if (path.startsWith('/archive/') && path.length > 9) {
    const date = path.split('/archive/')[1].replace('.html', '');
    loadGameByDate(date);
  }
});
