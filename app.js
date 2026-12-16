const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const audio = $('#audio');
let supabase = null;
let user = null;
let authMode = 'signup';
let currentTrack = null;
let results = [];
let queue = [];
let queueIndex = -1;
let searchTimer = null;
let searchRequest = 0;
let repeatOne = false;
let shuffle = false;
let page = 'home';
let historyStack = ['home'];
let historyIndex = 0;

const fmt = (n) => {
  if (!Number.isFinite(n) || n < 0) n = 0;
  return `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
};
const storageKey = () => `auratune:${user?.id || 'guest'}:liked`;
const getLiked = () => { try { return JSON.parse(localStorage.getItem(storageKey()) || '[]'); } catch { return []; } };
const setLiked = (items) => localStorage.setItem(storageKey(), JSON.stringify(items));

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3000);
}
function setAuthMessage(message, isError = false) {
  $('#authMessage').textContent = message;
  $('#authMessage').style.color = isError ? '#ffaaa8' : '';
}
function openAuth(message = '') {
  setAuthMessage(message);
  $('#authModal').hidden = false;
  $('#closeAuth').hidden = !!(!user);
  $('#authEmail').focus();
}
function closeAuth() {
  if (!user) return;
  $('#authModal').hidden = true;
}
function setUser(sessionUser) {
  user = sessionUser || null;
  $('#accountBtn').textContent = user ? (user.email?.slice(0, 1).toUpperCase() || '●') : '◎';
  $('#accountBtn').title = user ? `Signed in: ${user.email}` : 'Sign in';
  $('#closeAuth').hidden = !user;
  if (!user) {
    audio.pause();
    audio.removeAttribute('src');
    currentTrack = null;
    $('#playerTitle').textContent = 'Nothing playing';
    $('#playerArtist').textContent = 'Sign in to listen';
    $('#playBtn').textContent = '▶';
    openAuth('Sign in or create an account to use AuraTune.');
  } else {
    $('#authModal').hidden = true;
    $('#authNote').textContent = `Signed in as ${user.email}. Your music space is ready.`;
  }
}

async function initAuth() {
  // Keep the sign-in gate visible while checking the saved session.
  openAuth('Checking your account…');
  try {
    const response = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    const raw = await response.text();
    let config;
    try { config = JSON.parse(raw); } catch { throw new Error('The authentication configuration endpoint did not return JSON.'); }
    if (!response.ok) throw new Error(config.error || `Configuration error (${response.status}).`);
    if (!config.supabaseUrl || !config.supabasePublishableKey || !window.supabase?.createClient) {
      throw new Error('Supabase is not configured. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Vercel Environment Variables, then redeploy.');
    }
    supabase = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    setUser(data.session?.user || null);
    supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user || null));
  } catch (error) {
    console.error('AuraTune auth initialization:', error);
    openAuth(error.message || 'Could not connect to authentication.');
    $('#authSubmit').disabled = true;
  }
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function requireUser(message = 'Please sign in to use this feature.') {
  if (user) return true;
  openAuth(message);
  return false;
}
function showResults(items, term) {
  const root = $('#searchResults');
  $('#resultsTitle').textContent = items.length ? `Results for “${term}”` : `No results for “${term}”`;
  root.replaceChildren();
  if (!items.length) {
    const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'No matching tracks found. Try another artist or song title.'; root.append(p); return;
  }
  for (const track of items) {
    const card = document.createElement('article'); card.className = 'result-card';
    const image = document.createElement('img'); image.alt = ''; image.loading = 'lazy'; image.src = track.artwork || ''; image.onerror = () => { image.style.visibility = 'hidden'; };
    const info = document.createElement('div'); info.className = 'result-info';
    const title = document.createElement('b'); title.textContent = track.title || 'Untitled';
    const artist = document.createElement('small'); artist.textContent = track.artist || 'Unknown artist';
    info.append(title, artist);
    const button = document.createElement('button'); button.className = 'result-play'; button.type = 'button'; button.textContent = '▶'; button.title = 'Play preview';
    button.addEventListener('click', () => { if (!requireUser('Create an account or sign in before listening.')) return; enqueueAndPlay(track); });
    card.append(image, info, button); root.append(card);
  }
}
async function search(term) {
  if (!requireUser('Sign in or create an account to search the music catalog.')) return;
  term = String(term || '').trim();
  if (!term) { $('#resultsTitle').textContent = 'Try a search'; $('#searchResults').innerHTML = '<p class="muted">Enter a song or artist to search.</p>'; return; }
  const requestId = ++searchRequest;
  $('#pageSearch').value = term; $('#globalSearch').value = term;
  $('#resultsTitle').textContent = 'Searching…';
  $('#searchResults').innerHTML = '<p class="muted">Searching the music catalog…</p>';
  try {
    const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { headers: { Accept: 'application/json' } });
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); } catch { throw new Error(`The search service returned an invalid response (HTTP ${response.status}). Check the Vercel Function logs.`); }
    if (!response.ok) throw new Error(data.error || `Search failed (HTTP ${response.status}).`);
    if (requestId !== searchRequest) return;
    results = Array.isArray(data.results) ? data.results : [];
    showResults(results, term);
  } catch (error) {
    if (requestId !== searchRequest) return;
    $('#resultsTitle').textContent = 'Search unavailable';
    $('#searchResults').replaceChildren();
    const p = document.createElement('p'); p.className = 'muted'; p.textContent = error.message || 'Search is temporarily unavailable.'; $('#searchResults').append(p);
  }
}
function enqueueAndPlay(track) {
  const found = queue.findIndex((item) => item.id === track.id);
  if (found >= 0) queueIndex = found;
  else { queue.push(track); queueIndex = queue.length - 1; }
  playTrack(track);
}
async function playTrack(track) {
  if (!requireUser('Sign in to listen to music.')) return;
  if (!track?.previewUrl) { toast('A playable preview is not available for this track. Try another result.'); return; }
  currentTrack = track;
  $('#playerTitle').textContent = track.title || 'Unknown track';
  $('#playerArtist').textContent = track.artist || 'Unknown artist';
  $('#playerCover').textContent = '';
  $('#playerCover').style.backgroundImage = track.artwork ? `url("${track.artwork}")` : '';
  $('#playerCover').style.backgroundSize = 'cover';
  $('#playerCover').style.backgroundPosition = 'center';
  $('#likeBtn').textContent = getLiked().some((item) => item.id === track.id) ? '♥' : '♡';
  audio.pause(); audio.src = track.previewUrl; audio.load();
  try { await audio.play(); setPlayState(); }
  catch (error) { console.warn('Preview playback failed:', error); toast('This preview could not be played. Try another track.'); setPlayState(); }
}
function setPlayState() { $('#playBtn').textContent = audio.paused ? '▶' : 'Ⅱ'; }
function playNext() {
  if (!requireUser()) return;
  if (!queue.length) { toast('Your queue is empty. Search for a track first.'); return; }
  if (shuffle && queue.length > 1) {
    let next = queueIndex;
    while (next === queueIndex) next = Math.floor(Math.random() * queue.length);
    queueIndex = next;
  } else queueIndex = (queueIndex + 1) % queue.length;
  playTrack(queue[queueIndex]);
}
function playPrevious() {
  if (!requireUser()) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  if (!queue.length) { toast('Your queue is empty.'); return; }
  queueIndex = (queueIndex - 1 + queue.length) % queue.length;
  playTrack(queue[queueIndex]);
}
function navigate(nextPage, addHistory = true) {
  if (!requireUser()) return;
  page = nextPage;
  if (addHistory) { historyStack = historyStack.slice(0, historyIndex + 1); historyStack.push(page); historyIndex++; }
  $$('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.view === page));
  const content = $('#content');
  if (page === 'home') { content.innerHTML = homeMarkup; bindHome(); return; }
  if (page === 'search') {
    content.innerHTML = `<div class="eyebrow">EXPLORE THE SOUND</div><h1>Search<span class="accent-dot">.</span></h1><p class="lead">Find songs, artists and albums.</p><div class="page-search-inline"><input id="inlineSearch" placeholder="Search songs or artists…" autocomplete="off"><button id="inlineSearchBtn" type="button">Search</button></div><p class="muted">Results appear in the panel on the right.</p>`;
    $('#inlineSearchBtn').addEventListener('click', () => search($('#inlineSearch').value));
    $('#inlineSearch').addEventListener('keydown', (event) => { if (event.key === 'Enter') search(event.currentTarget.value); });
    $('#inlineSearch').focus(); return;
  }
  if (page === 'library' || page === 'liked') { renderLikedPage(); return; }
  if (page === 'playlists') {
    content.innerHTML = `<div class="eyebrow">YOUR COLLECTION</div><h1>Playlists<span class="accent-dot">.</span></h1><p class="lead">Choose a mood to discover music.</p><div class="quick-grid playlist-grid">${['Midnight Dreams','Chill Vibes','Night Drive','Focus Mode'].map((name, i) => `<button class="quick-card" data-playlist-query="${name}"><span class="quick-art art-${['one','two','three','four'][i]}">0${i + 1}</span><b>${name}</b><small>Find tracks for this mood</small></button>`).join('')}</div>`;
    $$('[data-playlist-query]').forEach((button) => button.addEventListener('click', () => { $('#pageSearch').value = button.dataset.playlistQuery; search(button.dataset.playlistQuery); })); return;
  }
  if (page === 'discover') {
    content.innerHTML = `<div class="eyebrow">FIND YOUR NEXT FAVORITE</div><h1>Discover<span class="accent-dot">.</span></h1><p class="lead">Explore music by artist or mood.</p><div class="quick-grid">${[['The Weeknd','After hours'],['Billie Eilish','Soft focus'],['Daft Punk','Night drive'],['Lana Del Rey','Blue hour']].map(([query, label], i) => `<button class="quick-card" data-discover-query="${query}"><span class="quick-art art-${['one','two','three','four'][i]}">0${i + 1}</span><b>${label}</b><small>${query}</small></button>`).join('')}</div>`;
    $$('[data-discover-query]').forEach((button) => button.addEventListener('click', () => { $('#pageSearch').value = button.dataset.discoverQuery; search(button.dataset.discoverQuery); })); return;
  }
}
function renderLikedPage() {
  const liked = getLiked();
  $('#content').innerHTML = `<div class="eyebrow">YOUR PERSONAL COLLECTION</div><h1>${page === 'liked' ? 'Liked Songs' : 'Your Library'}<span class="accent-dot">.</span></h1><p class="lead">Tracks you have saved on this device.</p><div id="likedList" class="library-list"></div>`;
  const list = $('#likedList');
  if (!liked.length) { list.innerHTML = '<p class="muted">No liked songs yet. Search for music and press ♡ to save a track.</p>'; return; }
  liked.forEach((track) => {
    const row = document.createElement('article'); row.className = 'result-card library-track';
    const img = document.createElement('img'); img.src = track.artwork || ''; img.alt = '';
    const info = document.createElement('div'); info.className = 'result-info';
    const title = document.createElement('b'); title.textContent = track.title;
    const artist = document.createElement('small'); artist.textContent = track.artist;
    info.append(title, artist);
    const play = document.createElement('button'); play.className = 'result-play'; play.textContent = '▶'; play.addEventListener('click', () => enqueueAndPlay(track));
    row.append(img, info, play); list.append(row);
  });
}
const homeMarkup = $('#content').innerHTML;
function bindHome() {
  $$('[data-go-search]').forEach((button) => button.addEventListener('click', () => navigate('search')));
  $$('[data-query]').forEach((button) => button.addEventListener('click', () => { navigate('search'); $('#pageSearch').value = button.dataset.query; search(button.dataset.query); }));
}

$('#searchForm').addEventListener('submit', (event) => { event.preventDefault(); search($('#pageSearch').value); });
$('#pageSearch').addEventListener('input', () => {
  clearTimeout(searchTimer); const value = $('#pageSearch').value;
  searchTimer = setTimeout(() => { if (value.trim().length > 1) search(value); }, 500);
});
$('#globalSearch').addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); search(event.currentTarget.value); } });
$$('.nav-item').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.view)));
$$('.playlist-link').forEach((button) => button.addEventListener('click', () => { if (!requireUser()) return; navigate('search'); $('#pageSearch').value = button.textContent; search(button.textContent); }));
$('#backBtn').addEventListener('click', () => { if (!requireUser()) return; if (historyIndex > 0) { historyIndex--; navigate(historyStack[historyIndex], false); } });
$('#forwardBtn').addEventListener('click', () => { if (!requireUser()) return; if (historyIndex < historyStack.length - 1) { historyIndex++; navigate(historyStack[historyIndex], false); } });
$('#playBtn').addEventListener('click', async () => {
  if (!requireUser('Sign in before listening.')) return;
  if (!currentTrack) { toast('Search for a track and press its play button first.'); return; }
  if (audio.paused) { try { await audio.play(); } catch { toast('Playback could not start.'); } } else audio.pause();
  setPlayState();
});
$('#nextBtn').addEventListener('click', playNext);
$('#prevBtn').addEventListener('click', playPrevious);
$('#shuffleBtn').addEventListener('click', () => { if (!requireUser()) return; shuffle = !shuffle; $('#shuffleBtn').classList.toggle('control-active', shuffle); toast(shuffle ? 'Shuffle on' : 'Shuffle off'); });
$('#repeatBtn').addEventListener('click', () => { if (!requireUser()) return; repeatOne = !repeatOne; $('#repeatBtn').classList.toggle('control-active', repeatOne); toast(repeatOne ? 'Repeat current preview on' : 'Repeat off'); });
$('#queueBtn').addEventListener('click', () => { if (!requireUser()) return; toast(queue.length ? `Queue: ${queue.map((track) => track.title).join(' • ')}` : 'Your queue is empty.'); });
$('#likeBtn').addEventListener('click', () => {
  if (!requireUser('Sign in to save tracks.')) return;
  if (!currentTrack) { toast('Play or choose a track first.'); return; }
  const liked = getLiked(); const exists = liked.some((item) => item.id === currentTrack.id);
  setLiked(exists ? liked.filter((item) => item.id !== currentTrack.id) : [...liked, currentTrack]);
  $('#likeBtn').textContent = exists ? '♡' : '♥'; toast(exists ? 'Removed from Liked Songs.' : 'Added to Liked Songs.');
});
audio.addEventListener('timeupdate', () => { $('#currentTime').textContent = fmt(audio.currentTime); $('#duration').textContent = fmt(audio.duration || 30); $('#seek').value = audio.duration ? audio.currentTime / audio.duration * 100 : 0; });
audio.addEventListener('loadedmetadata', () => { $('#duration').textContent = fmt(audio.duration); });
audio.addEventListener('ended', () => { if (repeatOne) { audio.currentTime = 0; audio.play().catch(() => setPlayState()); } else playNext(); });
audio.addEventListener('pause', setPlayState); audio.addEventListener('play', setPlayState);
audio.addEventListener('error', () => { setPlayState(); toast('This audio preview is unavailable. Try another track.'); });
$('#seek').addEventListener('input', (event) => { if (audio.duration) audio.currentTime = audio.duration * Number(event.target.value) / 100; });
$('#volume').addEventListener('input', (event) => { audio.volume = Number(event.target.value); });
audio.volume = 0.8;
$('#accountBtn').addEventListener('click', async () => {
  if (!user) { openAuth(); return; }
  const doSignOut = window.confirm(`You are signed in as ${user.email}. Sign out?`);
  if (!doSignOut) return;
  const { error } = await supabase.auth.signOut();
  if (error) toast(error.message); else toast('You have signed out.');
});
$('#premiumBtn').addEventListener('click', () => toast('Premium features are not available yet.'));
$('#closeAuth').addEventListener('click', closeAuth);
$('#authModal').addEventListener('click', (event) => { if (event.target === $('#authModal')) closeAuth(); });
$('#switchAuth').addEventListener('click', () => {
  authMode = authMode === 'signup' ? 'signin' : 'signup';
  $('#authTitle').textContent = authMode === 'signup' ? 'Your sound starts here.' : 'Welcome back.';
  $('#authDescription').textContent = authMode === 'signup' ? 'Create your account to unlock your personal music space.' : 'Sign in to continue to your music.';
  $('#authSubmit').textContent = authMode === 'signup' ? 'Create account' : 'Sign in';
  $('#switchAuth').innerHTML = authMode === 'signup' ? 'Already have an account? <b>Sign in</b>' : 'New to AuraTune? <b>Create account</b>';
  $('#authPassword').setAttribute('autocomplete', authMode === 'signup' ? 'new-password' : 'current-password');
  setAuthMessage('');
});
$('#authForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!supabase) { setAuthMessage('Authentication is not connected. Check your Supabase environment variables in Vercel.', true); return; }
  const email = $('#authEmail').value.trim(); const password = $('#authPassword').value; const button = $('#authSubmit');
  button.disabled = true; button.textContent = 'Please wait…'; setAuthMessage('');
  try {
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    if (authMode === 'signup' && !result.data.session) {
      setAuthMessage('Account created. Check your email, confirm the address, then return here and sign in.');
    } else {
      setUser(result.data.user || result.data.session?.user);
      setAuthMessage('You are signed in.');
      toast('Welcome to AuraTune.');
    }
  } catch (error) { setAuthMessage(error.message || 'Authentication failed.', true); }
  finally { button.disabled = false; button.textContent = authMode === 'signup' ? 'Create account' : 'Sign in'; }
});

bindHome();
initAuth();
