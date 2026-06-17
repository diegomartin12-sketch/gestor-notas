const STORAGE_KEY = 'notes-manager-v1';

const noteInput = document.getElementById('noteInput');
const noteTitleInput = document.getElementById('noteTitleInput');
const noteDateInput = document.getElementById('noteDate');
const noteTimeInput = document.getElementById('noteTime');
const noteImageInput = document.getElementById('noteImageInput');
const noteVideoInput = document.getElementById('noteVideoInput');
const saveBtn = document.getElementById('saveBtn');
const clearBtn = document.getElementById('clearBtn');
const themeToggle = document.getElementById('themeToggle');
const notesList = document.getElementById('notesList');
const countBadge = document.getElementById('countBadge');
const helperText = document.getElementById('helperText');
const imagePreview = document.getElementById('imagePreview');
const videoPreview = document.getElementById('videoPreview');
const mediaModal = document.getElementById('mediaModal');
const mediaModalContent = document.getElementById('mediaModalContent');
const mediaModalTitle = document.getElementById('mediaModalTitle');
const closeMediaBtn = document.getElementById('closeMediaBtn');
const zoomInBtn = document.getElementById('zoomInBtn');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const openGameBtn = document.getElementById('openGameBtn');
const installBtn = document.getElementById('installBtn');
const gameModal = document.getElementById('gameModal');
const closeGameBtn = document.getElementById('closeGameBtn');
const gameCanvas = document.getElementById('spaceCanvas');

let notes = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
let editingId = null;
let deferredPrompt = null;
let currentImageUrl = '';
let currentVideoUrl = '';
let currentMediaType = '';
let currentMediaUrl = '';
let mediaZoom = 1;
let gameTimer = null;
let gameKeyHandlersBound = false;
const THEME_KEY = 'notes-theme-arcade';

function formatDate(date) {
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(date));
}

function formatShortDate(date, time) {
  if (!date) return '';
  const dateObj = new Date(`${date}${time ? `T${time}` : ''}`);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: time ? '2-digit' : undefined,
    minute: time ? '2-digit' : undefined
  }).format(dateObj);
}

function saveNotes() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

function ensureNotificationPermission() {
  if (!('Notification' in window)) {
    helperText.textContent = 'Las notificaciones no están disponibles en este navegador.';
    return;
  }

  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {
      helperText.textContent = 'Puedes activar las notificaciones desde el navegador cuando quieras.';
    });
  }
}

function playReminderTone() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;

  const audioContext = new AudioContextClass();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();

  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(440, audioContext.currentTime + 0.35);
  gainNode.gain.setValueAtTime(0.02, audioContext.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.45);

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.45);
}

function showReminder(note) {
  const title = note.title ? `Recordatorio: ${note.title}` : 'Recordatorio de nota';
  const body = note.text ? note.text : 'Ha llegado la hora marcada en esta nota.';

  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: 'icons/icon.svg' });
  }

  playReminderTone();
  window.alert(`${title}\n\n${body}`);
}

function checkDueNotes() {
  const now = new Date();

  notes.forEach((note) => {
    if (!note.date || note.notifiedAt) return;

    const noteDateTime = new Date(`${note.date}T${note.time || '00:00:00'}`);
    const isDue = now >= noteDateTime && now < new Date(noteDateTime.getTime() + 60000);

    if (isDue) {
      note.notifiedAt = now.toISOString();
      showReminder(note);
      saveNotes();
      renderNotes();
    }
  });
}

function applyTheme() {
  const enabled = localStorage.getItem(THEME_KEY) === 'true';
  document.body.classList.toggle('theme-arcade', enabled);
  themeToggle.setAttribute('aria-pressed', String(enabled));
  themeToggle.textContent = enabled ? 'Modo clásico' : 'Modo arcade';
}

function updateMediaPreview() {
  imagePreview.innerHTML = currentImageUrl
    ? `<button class="media-preview-button" type="button" data-media-open="image" data-media-url="${currentImageUrl}">
         <img src="${currentImageUrl}" alt="Vista previa de la imagen" />
       </button>`
    : '<p class="media-placeholder">Añade una imagen para verla aquí.</p>';

  videoPreview.innerHTML = currentVideoUrl
    ? `<button class="media-preview-button" type="button" data-media-open="video" data-media-url="${currentVideoUrl}">
         <video controls src="${currentVideoUrl}"></video>
       </button>`
    : '<p class="media-placeholder">Añade un video para verlo aquí.</p>';
}

function openMediaModal(type, url, title) {
  currentMediaType = type;
  currentMediaUrl = url;
  mediaZoom = 1;
  mediaModalTitle.textContent = title || (type === 'image' ? 'Imagen' : 'Video');
  mediaModalContent.innerHTML = '';

  if (type === 'image') {
    const image = document.createElement('img');
    image.src = url;
    image.alt = title || 'Imagen ampliada';
    image.style.transform = `scale(${mediaZoom})`;
    mediaModalContent.appendChild(image);
  } else {
    const video = document.createElement('video');
    video.src = url;
    video.controls = true;
    video.autoplay = true;
    video.style.transform = `scale(${mediaZoom})`;
    mediaModalContent.appendChild(video);
  }

  mediaModal.classList.add('is-open');
  mediaModal.setAttribute('aria-hidden', 'false');
}

function closeMediaModal() {
  const activeMedia = mediaModalContent.querySelector('video');
  if (activeMedia) {
    activeMedia.pause();
  }

  currentMediaType = '';
  currentMediaUrl = '';
  mediaZoom = 1;
  mediaModal.classList.remove('is-open');
  mediaModal.setAttribute('aria-hidden', 'true');
  mediaModalContent.innerHTML = '';
}

function updateMediaZoom(delta) {
  mediaZoom = Math.min(2.5, Math.max(1, mediaZoom + delta));
  const mediaElement = mediaModalContent.querySelector('img, video');
  if (mediaElement) {
    mediaElement.style.transform = `scale(${mediaZoom})`;
  }
}

function resetForm() {
  noteTitleInput.value = '';
  noteInput.value = '';
  noteDateInput.value = '';
  noteTimeInput.value = '';
  noteImageInput.value = '';
  noteVideoInput.value = '';
  currentImageUrl = '';
  currentVideoUrl = '';
  updateMediaPreview();
  editingId = null;
  saveBtn.textContent = 'Guardar nota';
  helperText.textContent = 'Puedes editar o borrar cualquier nota de la lista.';
}

function renderNotes() {
  countBadge.textContent = `${notes.length} ${notes.length === 1 ? 'nota' : 'notas'}`;

  if (!notes.length) {
    notesList.innerHTML = `
      <li class="empty-state">
        <div>
          <strong>Aún no hay notas.</strong>
          <p>Escribe una idea y guárdala para verla aquí.</p>
        </div>
      </li>
    `;
    return;
  }

  notesList.innerHTML = notes
    .slice()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((note) => {
      const noteDate = note.date ? `<span>Fecha: ${formatShortDate(note.date, note.time)}</span>` : '';
      const media = [
        note.imageUrl
          ? `<div class="note-media"><button class="note-media-button" type="button" data-media-open="image" data-media-url="${note.imageUrl}" data-media-title="${escapeHtml(note.title || 'Imagen de la nota')}"><img src="${note.imageUrl}" alt="Imagen de la nota" /></button></div>`
          : '',
        note.videoUrl
          ? `<div class="note-media"><button class="note-media-button" type="button" data-media-open="video" data-media-url="${note.videoUrl}" data-media-title="${escapeHtml(note.title || 'Video de la nota')}"><video controls src="${note.videoUrl}"></video></button></div>`
          : ''
      ].filter(Boolean).join('');

      return `
        <li class="note-card" data-id="${note.id}">
          <div class="note-meta">
            <span>${formatDate(note.createdAt)}</span>
            <span>${note.updatedAt ? 'Editada' : 'Nueva'}</span>
          </div>
          ${noteDate ? `<div class="note-meta"><span>${noteDate}</span></div>` : ''}
          ${note.title ? `<h3 class="note-title">${escapeHtml(note.title)}</h3>` : ''}
          ${note.text ? `<p class="note-text">${escapeHtml(note.text)}</p>` : ''}
          ${media ? `<div class="note-media">${media}</div>` : ''}
          <div class="note-actions">
            <button class="action-btn" data-action="edit" data-id="${note.id}" type="button">Editar</button>
            <button class="action-btn--danger" data-action="delete" data-id="${note.id}" type="button">Borrar</button>
          </div>
        </li>
      `;
    })
    .join('');
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

async function handleMediaUpload(type, event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    const fileUrl = await readFileAsDataUrl(file);

    if (type === 'image') {
      currentImageUrl = fileUrl;
      helperText.textContent = 'Imagen lista para guardar.';
    } else {
      currentVideoUrl = fileUrl;
      helperText.textContent = 'Video listo para guardar.';
    }

    updateMediaPreview();
  } catch (error) {
    helperText.textContent = 'No se pudo cargar el archivo. Inténtalo de nuevo.';
  }
}

async function addOrUpdateNote() {
  const title = noteTitleInput.value.trim();
  const text = noteInput.value.trim();
  const existingNote = editingId ? notes.find((item) => item.id === editingId) : null;
  const imageUrl = currentImageUrl || existingNote?.imageUrl || null;
  const videoUrl = currentVideoUrl || existingNote?.videoUrl || null;

  if (!text && !imageUrl && !videoUrl) {
    helperText.textContent = 'Escribe algo o añade una imagen o video antes de guardar.';
    noteInput.focus();
    return;
  }

  if (editingId) {
    notes = notes.map((note) =>
      note.id === editingId
        ? {
            ...note,
            title,
            text,
            date: noteDateInput.value || null,
            time: noteTimeInput.value || null,
            imageUrl,
            videoUrl,
            updatedAt: new Date().toISOString()
          }
        : note
    );
    helperText.textContent = 'Nota actualizada correctamente.';
  } else {
    notes.unshift({
      id: crypto.randomUUID(),
      title,
      text,
      date: noteDateInput.value || null,
      time: noteTimeInput.value || null,
      imageUrl,
      videoUrl,
      createdAt: new Date().toISOString(),
      updatedAt: null
    });
    helperText.textContent = 'Nota guardada correctamente.';
  }

  saveNotes();
  renderNotes();
  resetForm();
}

function handleListClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const { action, id } = button.dataset;

  if (action === 'delete') {
    notes = notes.filter((note) => note.id !== id);
    if (editingId === id) {
      resetForm();
    }
    saveNotes();
    renderNotes();
    helperText.textContent = 'Nota borrada.';
    return;
  }

  if (action === 'edit') {
    const note = notes.find((item) => item.id === id);
    if (!note) return;

    editingId = id;
    noteTitleInput.value = note.title || '';
    noteInput.value = note.text;
    noteDateInput.value = note.date || '';
    noteTimeInput.value = note.time || '';
    currentImageUrl = note.imageUrl || '';
    currentVideoUrl = note.videoUrl || '';
    updateMediaPreview();
    saveBtn.textContent = 'Actualizar nota';
    helperText.textContent = 'Edita la nota y guarda los cambios.';
    noteInput.focus();
  }
}

saveBtn.addEventListener('click', addOrUpdateNote);

closeMediaBtn.addEventListener('click', closeMediaModal);
zoomInBtn.addEventListener('click', () => updateMediaZoom(0.25));
zoomOutBtn.addEventListener('click', () => updateMediaZoom(-0.25));

mediaModal.addEventListener('click', (event) => {
  if (event.target === mediaModal) {
    closeMediaModal();
  }
});

installBtn.addEventListener('click', async () => {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    installBtn.textContent = 'App instalada';
    installBtn.disabled = true;
    helperText.textContent = 'La aplicación quedó preparada como acceso directo.';
    return;
  }

  helperText.textContent = 'Si tu navegador permite instalación, usa el menú de la app o el botón de instalar de la barra de direcciones.';
});

clearBtn.addEventListener('click', () => {
  resetForm();
  noteInput.focus();
});

noteImageInput.addEventListener('change', (event) => handleMediaUpload('image', event));
noteVideoInput.addEventListener('change', (event) => handleMediaUpload('video', event));

themeToggle.addEventListener('click', () => {
  const enabled = !document.body.classList.contains('theme-arcade');
  document.body.classList.toggle('theme-arcade', enabled);
  localStorage.setItem(THEME_KEY, String(enabled));
  themeToggle.setAttribute('aria-pressed', String(enabled));
  themeToggle.textContent = enabled ? 'Modo clásico' : 'Modo arcade';
});

notesList.addEventListener('click', (event) => {
  const mediaButton = event.target.closest('[data-media-open]');
  if (mediaButton) {
    openMediaModal(
      mediaButton.dataset.mediaOpen,
      mediaButton.dataset.mediaUrl,
      mediaButton.dataset.mediaTitle || ''
    );
    return;
  }

  handleListClick(event);
});

imagePreview.addEventListener('click', (event) => {
  const button = event.target.closest('[data-media-open]');
  if (button) {
    openMediaModal(button.dataset.mediaOpen, button.dataset.mediaUrl, button.dataset.mediaTitle || '');
  }
});

videoPreview.addEventListener('click', (event) => {
  const button = event.target.closest('[data-media-open]');
  if (button) {
    openMediaModal(button.dataset.mediaOpen, button.dataset.mediaUrl, button.dataset.mediaTitle || '');
  }
});

noteInput.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    addOrUpdateNote();
  }
});

function closeSpaceInvaders() {
  gameModal.classList.remove('is-open');
  gameModal.setAttribute('aria-hidden', 'true');
  if (gameTimer) {
    clearInterval(gameTimer);
    gameTimer = null;
  }
}

function startSpaceInvaders() {
  const ctx = gameCanvas.getContext('2d');
  const keys = { ArrowLeft: false, ArrowRight: false, ' ': false };
  let shipX = gameCanvas.width / 2 - 18;
  let bullets = [];
  let enemyBullets = [];
  let gameWon = false;
  let score = 0;
  let lives = 3;
  let hitCooldown = 0;

  const enemies = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 6 }, (_, col) => ({
      x: 35 + col * 56,
      y: 30 + row * 32,
      alive: true
    }))
  ).flat();

  let enemyDirection = 1;
  let enemyStep = 0;

  function drawBackground() {
    ctx.clearRect(0, 0, gameCanvas.width, gameCanvas.height);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.15)';
    for (let y = 0; y < gameCanvas.height; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(gameCanvas.width, y);
      ctx.stroke();
    }
  }

  function drawShip() {
    ctx.fillStyle = '#8b5cf6';
    ctx.fillRect(shipX, gameCanvas.height - 28, 36, 10);
    ctx.fillRect(shipX + 12, gameCanvas.height - 40, 12, 18);
  }

  function drawBullets() {
    ctx.fillStyle = '#f0abfc';
    bullets.forEach((bullet) => ctx.fillRect(bullet.x, bullet.y, 3, 10));
    ctx.fillStyle = '#fb7185';
    enemyBullets.forEach((bullet) => ctx.fillRect(bullet.x, bullet.y, 4, 10));
  }

  function drawEnemies() {
    enemies.forEach((enemy) => {
      if (!enemy.alive) return;
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(enemy.x, enemy.y, 18, 12);
      ctx.fillRect(enemy.x + 4, enemy.y - 5, 10, 6);
    });
  }

  function drawScore() {
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '12px "Press Start 2P", monospace';
    ctx.fillText(`PUNTOS ${score}`, 12, 18);
    ctx.fillText(`VIDAS ${lives}`, 12, 36);
    ctx.fillText(`BALAS ${bullets.length}/7`, 12, 54);
  }

  function drawGameOver(message) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
    ctx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);
    ctx.fillStyle = '#f5f3ff';
    ctx.font = '14px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(message, gameCanvas.width / 2, gameCanvas.height / 2 - 8);
    ctx.font = '10px "Press Start 2P", monospace';
    ctx.fillText('Pulsa Esc para salir', gameCanvas.width / 2, gameCanvas.height / 2 + 24);
    ctx.textAlign = 'left';
  }

  function update() {
    if (gameWon) return;

    if (keys.ArrowLeft) shipX = Math.max(6, shipX - 5);
    if (keys.ArrowRight) shipX = Math.min(gameCanvas.width - 42, shipX + 5);

    if (keys[' '] && performance.now() - (update.lastShot || 0) > 250 && bullets.length < 7) {
      bullets.push({ x: shipX + 16, y: gameCanvas.height - 42 });
      update.lastShot = performance.now();
    }

    bullets = bullets.filter((bullet) => {
      bullet.y -= 8;
      return bullet.y > 0;
    });

    enemyStep += 1;
    if (enemyStep % 18 === 0) {
      const edgeReached = enemies.some((enemy) => enemy.alive && (enemy.x + 18 + enemyDirection * 8 > gameCanvas.width - 8 || enemy.x + enemyDirection * 8 < 6));
      if (edgeReached) {
        enemyDirection *= -1;
        enemies.forEach((enemy) => {
          if (enemy.alive) enemy.y += 14;
        });
      } else {
        enemies.forEach((enemy) => {
          if (enemy.alive) enemy.x += enemyDirection * 8;
        });
      }
    }

    if (Math.random() < 0.03) {
      const shooter = enemies.filter((enemy) => enemy.alive).sort(() => Math.random() - 0.5)[0];
      if (shooter) enemyBullets.push({ x: shooter.x + 8, y: shooter.y + 10 });
    }

    enemyBullets = enemyBullets.filter((bullet) => {
      bullet.y += 4;
      return bullet.y < gameCanvas.height;
    });

    bullets.forEach((bullet) => {
      enemies.forEach((enemy) => {
        if (!enemy.alive) return;
        if (bullet.x >= enemy.x && bullet.x <= enemy.x + 18 && bullet.y >= enemy.y && bullet.y <= enemy.y + 12) {
          enemy.alive = false;
          bullet.y = -100;
          score += 10;
        }
      });
    });

    bullets = bullets.filter((bullet) => bullet.y > 0);

    const shipHit = enemyBullets.some((bullet) => bullet.x >= shipX && bullet.x <= shipX + 36 && bullet.y >= gameCanvas.height - 40 && bullet.y <= gameCanvas.height - 8);
    if (shipHit && performance.now() - hitCooldown > 900) {
      lives -= 1;
      hitCooldown = performance.now();
      enemyBullets = [];
      shipX = gameCanvas.width / 2 - 18;
    }

    if (lives <= 0 || enemies.some((enemy) => enemy.alive && enemy.y > gameCanvas.height - 48)) {
      drawGameOver('GAME OVER');
      gameWon = true;
      return;
    }

    if (enemies.every((enemy) => !enemy.alive)) {
      drawGameOver('¡VICTORIA!');
      gameWon = true;
      return;
    }

    drawBackground();
    drawEnemies();
    drawBullets();
    drawShip();
    drawScore();
  }

  function loop() {
    update();
    if (gameWon) {
      clearInterval(gameTimer);
      gameTimer = null;
      return;
    }
  }

  function onKeyDown(event) {
    const target = event.target;
    const isTypingField = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

    if (!gameModal.classList.contains('is-open') || isTypingField) return;

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === ' ' || event.code === 'Space') {
      keys[event.key === ' ' || event.code === 'Space' ? ' ' : event.key] = true;
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    const target = event.target;
    const isTypingField = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

    if (!gameModal.classList.contains('is-open') || isTypingField) return;

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === ' ' || event.code === 'Space') {
      keys[event.key === ' ' || event.code === 'Space' ? ' ' : event.key] = false;
    }
  }

  if (!gameKeyHandlersBound) {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    gameKeyHandlersBound = true;
  }

  clearInterval(gameTimer);
  drawBackground();
  drawEnemies();
  drawBullets();
  drawShip();
  drawScore();
  gameTimer = setInterval(loop, 1000 / 30);
}

openGameBtn.addEventListener('click', () => {
  gameModal.classList.add('is-open');
  gameModal.setAttribute('aria-hidden', 'false');
  startSpaceInvaders();
});

closeGameBtn.addEventListener('click', closeSpaceInvaders);

gameModal.addEventListener('click', (event) => {
  if (event.target === gameModal) {
    closeSpaceInvaders();
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && mediaModal.classList.contains('is-open')) {
    closeMediaModal();
  }

  if (event.key === 'Escape' && gameModal.classList.contains('is-open')) {
    closeSpaceInvaders();
  }
});

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  installBtn.disabled = false;
  installBtn.textContent = 'Instalar app';
  helperText.textContent = 'Puedes instalar esta web como app en tu ordenador o móvil.';
});

window.addEventListener('appinstalled', () => {
  installBtn.textContent = 'App instalada';
  installBtn.disabled = true;
  helperText.textContent = 'La app ya está disponible como acceso directo.';
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {
    helperText.textContent = 'La app seguirá funcionando en la web, aunque la instalación no quede cacheada.';
  });
}

ensureNotificationPermission();
setInterval(checkDueNotes, 30000);
checkDueNotes();
updateMediaPreview();
applyTheme();
renderNotes();
