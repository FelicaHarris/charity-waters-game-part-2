// Game configuration and state variables
const DIFFICULTY_CONFIG = {
  easy: {
    label: 'Easy',
    timeLimit: 30,
    spawnRate: 1000,
    winScore: 20
  },
  hard: {
    label: 'Hard',
    timeLimit: 20,
    spawnRate: 700,
    winScore: 24
  }
};

const SFX_VOLUME = 0.75;

let currentCans = 0;         // Current number of items collected
let gameActive = false;      // Tracks if game is currently running
let spawnInterval;          // Holds the interval for spawning items
let countdownInterval;      // Holds the interval for the game timer
let currentDifficulty = 'easy';
let timeLeft = DIFFICULTY_CONFIG.easy.timeLimit; // Seconds remaining in the current round
let audioContext;

// Returns active settings based on selected difficulty
function getCurrentSettings() {
  return DIFFICULTY_CONFIG[currentDifficulty];
}

// Updates the instruction line based on selected mode
function updateInstructions() {
  const settings = getCurrentSettings();
  const instructionText = `Mode: ${settings.label} — Collect ${settings.winScore} cans in ${settings.timeLimit} seconds!`;
  document.getElementById('game-instructions').textContent = instructionText;
}

function ensureAudioContext() {
  if (!audioContext) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    audioContext = new AudioCtx();
  }

  if (audioContext.state === 'suspended') {
    audioContext.resume();
  }

  return audioContext;
}

function playTone({
  frequency,
  endFrequency,
  type = 'sine',
  startTime,
  duration,
  attack = 0.01,
  startGain,
  endGain
}) {
  const context = ensureAudioContext();
  if (!context) return;

  const oscillator = context.createOscillator();
  const gainNode = context.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startTime);
  if (typeof endFrequency === 'number') {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(endFrequency, 1), startTime + duration);
  }

  const adjustedStartGain = Math.max(startGain * SFX_VOLUME, 0.0001);
  const adjustedEndGain = Math.max(endGain * SFX_VOLUME, 0.0001);

  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.linearRampToValueAtTime(adjustedStartGain, startTime + attack);
  gainNode.gain.exponentialRampToValueAtTime(adjustedEndGain, startTime + duration);

  oscillator.connect(gainNode);
  gainNode.connect(context.destination);

  oscillator.start(startTime);
  oscillator.stop(startTime + duration);
}

function playMissSound() {
  const context = ensureAudioContext();
  if (!context) return;

  const now = context.currentTime;
  playTone({ frequency: 320, endFrequency: 175, type: 'square', startTime: now, duration: 0.16, attack: 0.004, startGain: 0.22, endGain: 0.001 });
  playTone({ frequency: 420, endFrequency: 205, type: 'triangle', startTime: now + 0.03, duration: 0.2, attack: 0.006, startGain: 0.16, endGain: 0.001 });
  playTone({ frequency: 920, endFrequency: 690, type: 'sawtooth', startTime: now + 0.06, duration: 0.08, attack: 0.002, startGain: 0.08, endGain: 0.001 });
}

function playWinSound() {
  const context = ensureAudioContext();
  if (!context) return;

  const now = context.currentTime;
  playTone({ frequency: 120, endFrequency: 95, type: 'sine', startTime: now, duration: 0.1, attack: 0.002, startGain: 0.32, endGain: 0.001 });
  playTone({ frequency: 760, endFrequency: 1020, type: 'triangle', startTime: now + 0.045, duration: 0.12, attack: 0.003, startGain: 0.16, endGain: 0.001 });
  playTone({ frequency: 1350, endFrequency: 980, type: 'triangle', startTime: now + 0.14, duration: 0.18, attack: 0.005, startGain: 0.1, endGain: 0.001 });
}

// Removes any confetti currently shown on the page
function clearConfetti() {
  const existingConfetti = document.querySelector('.confetti-overlay');
  if (existingConfetti) {
    existingConfetti.remove();
  }
}

// Creates a simple confetti rain animation for winning rounds
function showConfetti() {
  clearConfetti();

  const confettiOverlay = document.createElement('div');
  confettiOverlay.className = 'confetti-overlay';

  const confettiColors = ['#FFC907', '#2E9DF7', '#4FCB53', '#FF902A', '#F5402C'];

  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.backgroundColor = confettiColors[Math.floor(Math.random() * confettiColors.length)];
    piece.style.animationDelay = `${Math.random() * 1.5}s`;
    piece.style.animationDuration = `${2.4 + Math.random() * 1.6}s`;
    piece.style.transform = `rotate(${Math.floor(Math.random() * 360)}deg)`;
    confettiOverlay.appendChild(piece);
  }

  document.body.appendChild(confettiOverlay);
}

// Creates the 3x3 game grid where items will appear
function createGrid() {
  const grid = document.querySelector('.game-grid');
  grid.innerHTML = ''; // Clear any existing grid cells
  for (let i = 0; i < 9; i++) {
    const cell = document.createElement('div');
    cell.className = 'grid-cell'; // Each cell represents a grid square
    grid.appendChild(cell);
  }
}

// Ensure the grid is created when the page loads
createGrid();

// Spawns a new item in a random grid cell
function spawnWaterCan() {
  if (!gameActive) return; // Stop if the game is not active
  const cells = document.querySelectorAll('.grid-cell');
  
  // Fill every square with a water drop decoy first
  cells.forEach(cell => {
    cell.innerHTML = '<div class="water-drop" aria-hidden="true"></div>';
  });

  // Select a random cell from the grid to place the water can
  const randomCell = cells[Math.floor(Math.random() * cells.length)];

  // Replace one random square with the real water can target
  randomCell.innerHTML = `
    <div class="water-can-wrapper">
      <div class="water-can"></div>
    </div>
  `;
}

// Updates the visible score and timer values
function updateStats() {
  const settings = getCurrentSettings();
  document.getElementById('current-cans').textContent = currentCans;
  document.getElementById('timer').textContent = timeLeft;
  document.getElementById('current-mode').textContent = settings.label;
}

// Handles clicks on water cans using event delegation on the grid
function handleGridClick(event) {
  if (!gameActive) return;

  const clickedCan = event.target.closest('.water-can');
  if (!clickedCan) return;

  currentCans += 1;
  updateStats();

  // Remove the clicked can so each can can only be counted once
  const wrapper = clickedCan.closest('.water-can-wrapper');
  if (wrapper) {
    wrapper.remove();
  }
}

// Starts and manages the 30-second game countdown
function startTimer() {
  const settings = getCurrentSettings();

  countdownInterval = setInterval(() => {
    timeLeft -= 1;
    updateStats();

    if (timeLeft <= 0) {
      endGame();
      const achievements = document.getElementById('achievements');

      if (currentCans >= settings.winScore) {
        achievements.textContent = `You win (${settings.label})! Final Score: ${currentCans}`;
        playWinSound();
        showConfetti();
      } else {
        achievements.textContent = `👎 ${settings.label} mode missed target (${settings.winScore}). Final Score: ${currentCans}`;
        playMissSound();
      }
    }
  }, 1000);
}

// Initializes and starts a new game
function startGame() {
  if (gameActive) return; // Prevent starting a new game if one is already active

  ensureAudioContext();

  currentDifficulty = document.getElementById('difficulty-mode').value;
  const settings = getCurrentSettings();

  currentCans = 0;
  timeLeft = settings.timeLimit;
  document.getElementById('achievements').textContent = '';
  document.getElementById('difficulty-mode').disabled = true;
  clearConfetti();
  updateStats();
  updateInstructions();

  gameActive = true;
  createGrid(); // Set up the game grid
  spawnInterval = setInterval(spawnWaterCan, settings.spawnRate); // Spawn water cans based on selected difficulty
  spawnWaterCan(); // Show the first can immediately
  startTimer();
}

// Resets the board and score so the player controls when to start again
function resetGame() {
  endGame();
  currentCans = 0;
  const settings = getCurrentSettings();
  timeLeft = settings.timeLimit;
  document.getElementById('achievements').textContent = 'Game reset. Press Start Game when ready.';
  clearConfetti();
  updateStats();
  updateInstructions();
  createGrid();
}

function endGame() {
  gameActive = false; // Mark the game as inactive
  clearInterval(spawnInterval); // Stop spawning water cans
  clearInterval(countdownInterval); // Stop the game timer
  document.getElementById('difficulty-mode').disabled = false;

  // Clear any remaining cans from the board
  const cells = document.querySelectorAll('.grid-cell');
  cells.forEach(cell => (cell.innerHTML = ''));
}

document.querySelector('.game-grid').addEventListener('click', handleGridClick);

// Set up click handler for the start button
document.getElementById('start-game').addEventListener('click', startGame);
document.getElementById('reset-game').addEventListener('click', resetGame);
document.getElementById('difficulty-mode').addEventListener('change', event => {
  currentDifficulty = event.target.value;
  timeLeft = getCurrentSettings().timeLimit;
  updateStats();
  updateInstructions();
});

updateInstructions();
