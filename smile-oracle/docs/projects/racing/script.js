const MQTT_BROKER = 'wss://broker.hivemq.com:8443/mqtt';
const TOPIC_PREFIX = 'two-rivers-oracle/race';
const TOPIC_STATE = `${TOPIC_PREFIX}/state`;
const TOPIC_EVENTS = `${TOPIC_PREFIX}/events`;
const TOPIC_HOF = `${TOPIC_PREFIX}/hall_of_fame`;

// Elements
const oracleNameInput = document.getElementById('oracleName');
const joinBtn = document.getElementById('joinBtn');
const setupArea = document.getElementById('setupArea');
const gameArea = document.getElementById('gameArea');
const readyBtn = document.getElementById('readyBtn');
const playerCountDisplay = document.getElementById('playerCount');
const tracksContainer = document.getElementById('tracks');
const raceStatus = document.getElementById('raceStatus');
const gameInstructions = document.getElementById('gameInstructions');

const hofName = document.getElementById('hofName');
const hofTime = document.getElementById('hofTime');

const connStatus = document.getElementById('connectionStatus');
const connText = document.getElementById('connectionText');

const winnerModal = document.getElementById('winnerModal');
const winnerText = document.getElementById('winnerText');
const winnerTimeDisplay = document.getElementById('winnerTimeDisplay');
const playAgainBtn = document.getElementById('playAgainBtn');

// State
let client = null;
let myPlayerId = 'player_' + Math.random().toString(36).substr(2, 9);
let myName = '';
let isReady = false;
let gameState = 'waiting'; // waiting, countdown, racing, finished
let players = {}; // { id: { name, progress, isReady, color } }
let raceStartTime = 0;
let highestRecord = null; // { name, time }

// Colors for avatars
const playerColors = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#2dd4bf', '#38bdf8', '#818cf8', '#c084fc', '#f472b6'];
const getAvatarColor = (index) => playerColors[index % playerColors.length];

// Network/MQTT Setup
function connectMQTT() {
    client = mqtt.connect(MQTT_BROKER);

    client.on('connect', () => {
        connStatus.className = 'status-indicator connected';
        connText.innerText = 'Connected to Nexus';

        client.subscribe(TOPIC_STATE);
        client.subscribe(TOPIC_EVENTS);
        client.subscribe(TOPIC_HOF);
    });

    client.on('message', (topic, message) => {
        const payload = message.toString();
        let data;
        try { data = JSON.parse(payload); } catch (e) { return; }

        if (topic === TOPIC_STATE) {
            handleStateUpdate(data);
        } else if (topic === TOPIC_EVENTS) {
            handleEventUpdate(data);
        } else if (topic === TOPIC_HOF) {
            handleHoffUpdate(data);
        }
    });

    client.on('error', (err) => {
        console.error('MQTT Error:', err);
    });

    client.on('close', () => {
        connStatus.className = 'status-indicator disconnected';
        connText.innerText = 'Disconnected';
    });
}

// Event Handlers
function handleStateUpdate(data) {
    if (data.action === 'update_player') {
        const p = data.player;
        if (!players[p.id]) {
            players[p.id] = { ...p, color: getAvatarColor(Object.keys(players).length) };
        } else {
            players[p.id] = { ...players[p.id], ...p };
        }
        renderTracks();
        updatePlayerCount();
        checkReadyState();
    }
}

function handleEventUpdate(data) {
    if (data.type === 'start_countdown') {
        startCountdown();
    } else if (data.type === 'race_finished') {
        endRace(data.winnerId, data.winnerName, data.time);
    } else if (data.type === 'reset') {
        resetGameLocally();
    }
}

function handleHoffUpdate(data) {
    if (data.name && data.time) {
        highestRecord = data;
        hofName.innerText = data.name;
        hofTime.innerText = (data.time / 1000).toFixed(2) + 's';
    }
}

// Actions
function broadcastState() {
    if (!client || !client.connected) return;
    const pData = {
        id: myPlayerId,
        name: myName,
        progress: players[myPlayerId]?.progress || 0,
        isReady: players[myPlayerId]?.isReady || false
    };
    client.publish(TOPIC_STATE, JSON.stringify({ action: 'update_player', player: pData }), { qos: 0, retain: false });
}

function joinRace() {
    myName = oracleNameInput.value.trim();
    if (!myName) return;

    setupArea.classList.add('hidden');
    gameArea.classList.remove('hidden');

    players[myPlayerId] = { id: myPlayerId, name: myName, progress: 0, isReady: false, color: getAvatarColor(Object.keys(players).length) };
    broadcastState();
}

function toggleReady() {
    isReady = !isReady;
    players[myPlayerId].isReady = isReady;
    readyBtn.classList.toggle('ready-state');
    readyBtn.innerText = isReady ? 'Waiting...' : 'I\'m Ready';
    broadcastState();
    checkReadyState();
}

function checkReadyState() {
    if (gameState !== 'waiting') return;

    const pList = Object.values(players);
    if (pList.length === 0) return;

    const readyPlayers = pList.filter(p => p.isReady);

    // If everyone currently in the lobby is ready
    if (readyPlayers.length === pList.length) {
        // Broadcast start countdown. 
        // Everyone (including sender) will receive this and call startCountdown()
        client.publish(TOPIC_EVENTS, JSON.stringify({ type: 'start_countdown' }));
    }
}

function startCountdown() {
    if (gameState !== 'waiting') return;
    gameState = 'countdown';
    readyBtn.classList.add('hidden');

    let count = 3;
    raceStatus.style.color = 'var(--text-primary)';

    const countInterval = setInterval(() => {
        if (count > 0) {
            raceStatus.innerHTML = `Starting in <span style="color: var(--accent-glow); font-size: 1.5rem;">${count}</span>`;
            count--;
        } else {
            clearInterval(countInterval);
            raceStatus.innerHTML = '<span style="color: var(--win-color); font-size: 1.5em; text-shadow: 0 0 10px var(--win-color);">GO!</span>';
            startGame();
        }
    }, 1000);
}

function startGame() {
    gameState = 'racing';
    raceStartTime = Date.now();
    gameInstructions.classList.remove('hidden');
    raceStatus.classList.add('hidden');
}

function handleInput(e) {
    if (e.code === 'Space' && gameState === 'racing') {
        e.preventDefault();
        // Increment progress (requires approx 50 taps to reach 100)
        let myProgress = players[myPlayerId].progress;
        myProgress += 2;

        if (myProgress >= 100) {
            myProgress = 100;
            finishRace();
        }

        players[myPlayerId].progress = myProgress;
        broadcastState();
        renderTracks();
    }
}

function finishRace() {
    if (gameState !== 'racing') return;
    gameState = 'finished';

    const timeTaken = Date.now() - raceStartTime;

    // Broadcast win
    client.publish(TOPIC_EVENTS, JSON.stringify({
        type: 'race_finished',
        winnerId: myPlayerId,
        winnerName: myName,
        time: timeTaken
    }));

    // Update Hall of fame if faster
    if (!highestRecord || timeTaken < highestRecord.time) {
        client.publish(TOPIC_HOF, JSON.stringify({
            name: myName,
            time: timeTaken
        }), { retain: true }); // Retain flag is crucial here
    }
}

function endRace(winnerId, winnerName, timeStr) {
    gameState = 'finished';
    gameInstructions.classList.add('hidden');

    winnerText.innerText = winnerName;
    winnerTimeDisplay.innerText = `Time: ${(timeStr / 1000).toFixed(2)}s`;
    winnerModal.classList.remove('hidden');
}

function playAgain() {
    winnerModal.classList.add('hidden');
    // The player who clicks play again proposes a reset
    client.publish(TOPIC_EVENTS, JSON.stringify({ type: 'reset' }));
}

function resetGameLocally() {
    gameState = 'waiting';
    isReady = false;
    readyBtn.classList.remove('hidden', 'ready-state');
    readyBtn.innerText = 'I\'m Ready';
    gameInstructions.classList.add('hidden');
    raceStatus.classList.remove('hidden');
    raceStatus.style.color = '#fbbf24';
    raceStatus.innerText = 'Waiting for players to ready up...';

    Object.keys(players).forEach(id => {
        players[id].progress = 0;
        players[id].isReady = false;
    });

    broadcastState();
    renderTracks();
}

// UI Updates
function updatePlayerCount() {
    playerCountDisplay.innerText = Object.keys(players).length;
}

function renderTracks() {
    tracksContainer.innerHTML = '';

    Object.values(players).forEach(p => {
        const track = document.createElement('div');
        track.className = 'player-track';

        const avatar = document.createElement('div');
        avatar.className = `player-avatar ${p.id === myPlayerId ? 'me' : ''}`;
        avatar.style.left = `${Math.min(p.progress, 100)}%`;
        if (p.id !== myPlayerId) {
            avatar.style.backgroundColor = p.color;
            avatar.style.boxShadow = `0 0 15px ${p.color}`;
        }

        const nameTag = document.createElement('div');
        nameTag.className = 'player-name-tag';
        nameTag.innerText = p.name + (p.isReady && gameState === 'waiting' ? ' (Ready)' : '');

        avatar.appendChild(nameTag);
        track.appendChild(avatar);
        tracksContainer.appendChild(track);
    });
}

// Setup Event Listeners
oracleNameInput.addEventListener('input', (e) => {
    joinBtn.disabled = e.target.value.trim().length === 0;
});

oracleNameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !joinBtn.disabled) {
        joinRace();
    }
});

joinBtn.addEventListener('click', joinRace);
readyBtn.addEventListener('click', toggleReady);
window.addEventListener('keydown', handleInput);
playAgainBtn.addEventListener('click', playAgain);

// Init
connectMQTT();
