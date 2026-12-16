/* AuraTune — stable client application */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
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
let authBusy = false;

const fmt = (seconds) => {
  const n = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  return `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
};
const storageKey = () => `auratune:${user?.id || 'guest'}:liked`;
function getLiked() {
  try { const value = JSON.parse(localStorage.getItem(storageKey()) || '[]'); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function setLiked(items) {
  try { localStorage.setItem(storageKey(), JSON.stringify(items)); }
  catch { toast('Could not save your liked songs in this browser.'); }
}
function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3200);
}
function setAuthMessage(message, isError = false) {
  $('#authMessage').textContent = message;
  $('#authMessage').style.color = isError ? '#ffaaa8' : '';
}
function openAuth(message = '') {
  $('#authModal').hidden = false;
  $('#closeAuth').hidden = !user;
  if (message) setAuthMessage(message);
  if (!authBusy) setTimeout(() => $('#authEmail')?.focus(), 0);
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
    audio.load();
    currentTrack = null;
    queue = [];
    queueIndex = -1;
    $('#playerTitle').textContent = 'Nothing playing';
    $('#playerArtist').textContent = 'Sign in to listen';
    $('#playerCover').textContent = '♪';
    $('#playerCover').style.backgroundImage = '';
    $('#playBtn').textContent = '▶';
    openAuth('Sign in or create an account to use AuraTune.');
  } else {
    $('#authModal').hidden = true;
    $('#authNote').textContent = `Signed in as ${user.email}. Your music space is ready.`;
  }
}

async function initAuth() {
  openAuth('Connecting securely to your account…');
  // Keep the submit button clickable while configuration is loading; the form
  // handler explains clearly if Supabase has not finished initializing yet.
  $('#authSubmit').disabled = false;
  $('#authSubmit').textContent = authMode === 'signup' ? 'Create account' : 'Sign in';
  try {
    const response = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    const raw = await response.text();
    let config;
    try { config = JSON.parse(raw); }
    catch { throw new Error(`Authentication setup returned an invalid response (HTTP ${response.status}).`); }
    if (!response.ok) throw new Error(config.error || `Authentication setup failed (HTTP ${response.status}).`);
    if (!config.supabaseUrl || !config.supabasePublishableKey) {
      throw new Error('Supabase is not configured. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Vercel Environment Variables, then redeploy.');
    }
    if (!window.supabase?.createClient) throw new Error('Supabase client library did not load. Refresh the page or check the network connection.');
    supabase = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    setUser(data.session?.user || null);
    supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user || null));
    $('#authSubmit').disabled = false;
    $('#authSubmit').textContent = authMode === 'signup' ? 'Create account' : 'Sign in';
  } catch (error) {
    console.error('AuraTune authentication initialization:', error);
    $('#authSubmit').disabled = false;
    $('#authSubmit').textContent = authMode === 'signup' ? 'Create account' : 'Sign in';
    openAuth('Authentication setup needs attention.');
    setAuthMessage(error.message || 'Could not connect to authentication.', true);
  }
}

function showResults(items, term) {
  const root = $('#searchResults');
  $('#resultsTitle').textContent = items.length ? `Results for “${term}”` : `No results for “${term}”`;
  root.replaceChildren();
  if (!items.length) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = 'No matching tracks found. Try another artist or song title.';
    root.append(p);
    return;
  }
  for (const track of items) {
    const card = document.createElement('article');
    card.className = 'result-card';
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = track.artwork || '';
    image.onerror = () => { image.style.visibility = 'hidden'; };
    const info = document.createElement('div');
    info.className = 'result-info';
    const title = document.createElement('b');
    title.textContent = track.title || 'Untitled';
    const artist = document.createElement('small');
    artist.textContent = track.artist || 'Unknown artist';
    info.append(title, artist);
    const button = document.createElement('button');
    button.className = 'result-play';
    button.type = 'button';
    button.textContent = track.previewUrl ? '▶' : '–';
    button.title = track.previewUrl ? 'Play preview' : 'Preview unavailable';
    button.disabled = !track.previewUrl;
    button.dataset.playTrack = track.id;
    card.append(image, info, button);
    root.append(card);
  }
}
async function search(term) {
  if (!requireUser('Sign in or create an account to search the music catalog.')) return;
  term = String(term || '').trim();
  if (!term) {
    $('#resultsTitle').textContent = 'Try a search';
    $('#searchResults').innerHTML = '<p class="muted">Enter a song or artist to search.</p>';
    return;
  }
  const requestId = ++searchRequest;
  $('#pageSearch').value = term;
  $('#globalSearch').value = term;
  const inline = $('#inlineSearch');
  if (inline) inline.value = term;
  $('#resultsTitle').textContent = 'Searching…';
  $('#searchResults').innerHTML = '<p class="muted">Searching the music catalog…</p>';
  try {
    const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error(`Search service returned an invalid response (HTTP ${response.status}).`); }
    if (!response.ok) throw new Error(data.error || `Search failed (HTTP ${response.status}).`);
    if (requestId !== searchRequest) return;
    results = Array.isArray(data.results) ? data.results : [];
    showResults(results, term);
  } catch (error) {
    if (requestId !== searchRequest) return;
    $('#resultsTitle').textContent = 'Search unavailable';
    $('#searchResults').replaceChildren();
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = error.message || 'Search is temporarily unavailable. Please try again.';
    $('#searchResults').append(p);
  }
}
function requireUser(message = 'Please sign in to use this feature.') {
  if (user) return true;
  openAuth(message);
  return false;
}
function enqueueAndPlay(track) {
  if (!requireUser('Create an account or sign in before listening.')) return;
  if (!track?.previewUrl) { toast('A playable preview is not available for this track.'); return; }
  const existing = queue.findIndex((item) => String(item.id) === String(track.id));
  if (existing >= 0) queueIndex = existing;
  else { queue.push(track); queueIndex = queue.length - 1; }
  playTrack(track);
}
async function playTrack(track) {
  if (!requireUser('Sign in to listen to music.')) return;
  if (!track?.previewUrl) { toast('A playable preview is not available for this track.'); return; }
  currentTrack = track;
  $('#playerTitle').textContent = track.title || 'Unknown track';
  $('#playerArtist').textContent = track.artist || 'Unknown artist';
  $('#playerCover').textContent = '';
  $('#playerCover').style.backgroundImage = track.artwork ? `url("${track.artwork}")` : '';
  $('#playerCover').style.backgroundSize = 'cover';
  $('#playerCover').style.backgroundPosition = 'center';
  $('#likeBtn').textContent = getLiked().some((item) => String(item.id) === String(track.id)) ? '♥' : '♡';
  audio.pause();
  audio.src = track.previewUrl;
  audio.load();
  try {
    await audio.play();
    setPlayState();
  } catch (error) {
    console.warn('Preview playback failed:', error);
    setPlayState();
    toast('This preview could not be played. Try another track.');
  }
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

const homeMarkup = $('#content').innerHTML;
function bindHome() {
  $$('[data-go-search]').forEach((button) => button.addEventListener('click', () => navigate('search')));
  $$('[data-query]').forEach((button) => button.addEventListener('click', () => {
    navigate('search');
    $('#pageSearch').value = button.dataset.query;
    search(button.dataset.query);
  }));
}
function navigate(nextPage, addHistory = true) {
  if (!requireUser()) return;
  page = nextPage;
  if (addHistory) {
    historyStack = historyStack.slice(0, historyIndex + 1);
    historyStack.push(page);
    historyIndex = historyStack.length - 1;
  }
  $$('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.view === page));
  const content = $('#content');
  if (page === 'home') { content.innerHTML = homeMarkup; bindHome(); return; }
  if (page === 'search') {
    content.innerHTML = `<div class="eyebrow">EXPLORE THE SOUND</div><h1>Search<span class="accent-dot">.</span></h1><p class="lead">Find songs, artists and albums.</p><form class="page-search-inline" id="inlineSearchForm"><input id="inlineSearch" placeholder="Search songs or artists…" autocomplete="off" aria-label="Search songs or artists"><button type="submit">Search</button></form><p class="muted">Results appear in the panel on the right.</p>`;
    $('#inlineSearchForm').addEventListener('submit', (event) => { event.preventDefault(); search($('#inlineSearch').value); });
    $('#inlineSearch').focus();
    return;
  }
  if (page === 'library' || page === 'liked') { renderLikedPage(); return; }
  if (page === 'playlists') {
    content.innerHTML = `<div class="eyebrow">YOUR COLLECTION</div><h1>Playlists<span class="accent-dot">.</span></h1><p class="lead">Choose a mood to discover music.</p><div class="quick-grid playlist-grid">${['Midnight Dreams','Chill Vibes','Night Drive','Focus Mode'].map((name, i) => `<button class="quick-card" data-mood="${name}"><span class="quick-art art-${['one','two','three','four'][i]}">0${i + 1}</span><b>${name}</b><small>Find tracks for this mood</small></button>`).join('')}</div>`;
    return;
  }
  if (page === 'discover') {
    content.innerHTML = `<div class="eyebrow">FIND YOUR NEXT FAVORITE</div><h1>Discover<span class="accent-dot">.</span></h1><p class="lead">Explore music by artist or mood.</p><div class="quick-grid">${[['The Weeknd','After hours'],['Billie Eilish','Soft focus'],['Daft Punk','Night drive'],['Lana Del Rey','Blue hour']].map(([query, label], i) => `<button class="quick-card" data-discover="${query}"><span class="quick-art art-${['one','two','three','four'][i]}">0${i + 1}</span><b>${label}</b><small>${query}</small></button>`).join('')}</div>`;
  }
}
function renderLikedPage() {
  const liked = getLiked();
  $('#content').innerHTML = `<div class="eyebrow">YOUR PERSONAL COLLECTION</div><h1>${page === 'liked' ? 'Liked Songs' : 'Your Library'}<span class="accent-dot">.</span></h1><p class="lead">Tracks you have saved on this device.</p><div id="likedList" class="library-list"></div>`;
  const list = $('#likedList');
  if (!liked.length) {
    list.innerHTML = '<p class="muted">No liked songs yet. Search for music and press ♡ to save a track.</p>';
    return;
  }
  liked.forEach((track) => {
    const row = document.createElement('article');
    row.className = 'result-card library-track';
    const img = document.createElement('img'); img.src = track.artwork || ''; img.alt = '';
    const info = document.createElement('div'); info.className = 'result-info';
    const title = document.createElement('b'); title.textContent = track.title || 'Untitled';
    const artist = document.createElement('small'); artist.textContent = track.artist || 'Unknown artist';
    info.append(title, artist);
    const play = document.createElement('button');
    play.className = 'result-play'; play.type = 'button'; play.textContent = track.previewUrl ? '▶' : '–';
    play.disabled = !track.previewUrl;
    play.addEventListener('click', () => enqueueAndPlay(track));
    row.append(img, info, play); list.append(row);
  });
}

// Search inputs: both the top bar and the right-hand search panel work.
$('#searchForm').addEventListener('submit', (event) => { event.preventDefault(); search($('#pageSearch').value); });
$('#pageSearch').addEventListener('input', () => {
  clearTimeout(searchTimer);
  const value = $('#pageSearch').value;
  searchTimer = setTimeout(() => { if (value.trim().length >= 2) search(value); }, 450);
});
$('#globalSearch').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); search(event.currentTarget.value); }
});
$$('.nav-item').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.view)));
$$('.playlist-link').forEach((button) => button.addEventListener('click', () => {
  if (!requireUser()) return;
  navigate('search');
  $('#inlineSearch').value = button.textContent.trim();
  search(button.textContent.trim());
}));
$('#backBtn').addEventListener('click', () => {
  if (!requireUser()) return;
  if (historyIndex > 0) { historyIndex--; navigate(historyStack[historyIndex], false); }
});
$('#forwardBtn').addEventListener('click', () => {
  if (!requireUser()) return;
  if (historyIndex < historyStack.length - 1) { historyIndex++; navigate(historyStack[historyIndex], false); }
});

// Delegated actions keep buttons working after page content is re-rendered.
document.addEventListener('click', (event) => {
  const playButton = event.target.closest('[data-play-track]');
  if (playButton) {
    const track = results.find((item) => String(item.id) === String(playButton.dataset.playTrack));
    if (track) enqueueAndPlay(track);
    return;
  }
  const moodButton = event.target.closest('[data-mood]');
  const discoverButton = event.target.closest('[data-discover]');
  const query = moodButton?.dataset.mood || discoverButton?.dataset.discover;
  if (query) {
    if (!requireUser()) return;
    if (page !== 'search') navigate('search');
    const inline = $('#inlineSearch');
    if (inline) inline.value = query;
    $('#pageSearch').value = query;
    search(query);
  }
});

$('#playBtn').addEventListener('click', async () => {
  if (!requireUser('Sign in before listening.')) return;
  if (!currentTrack || !audio.src) { toast('Search for a track and press its play button first.'); return; }
  if (audio.paused) {
    try { await audio.play(); }
    catch { toast('Playback could not start. Try selecting the track again.'); }
  } else audio.pause();
  setPlayState();
});
$('#nextBtn').addEventListener('click', playNext);
$('#prevBtn').addEventListener('click', playPrevious);
$('#shuffleBtn').addEventListener('click', () => {
  if (!requireUser()) return;
  shuffle = !shuffle;
  $('#shuffleBtn').classList.toggle('control-active', shuffle);
  toast(shuffle ? 'Shuffle on' : 'Shuffle off');
});
$('#repeatBtn').addEventListener('click', () => {
  if (!requireUser()) return;
  repeatOne = !repeatOne;
  $('#repeatBtn').classList.toggle('control-active', repeatOne);
  toast(repeatOne ? 'Repeat current preview on' : 'Repeat off');
});
$('#queueBtn').addEventListener('click', () => {
  if (!requireUser()) return;
  toast(queue.length ? `Queue: ${queue.map((track) => track.title).join(' • ')}` : 'Your queue is empty.');
});
$('#likeBtn').addEventListener('click', () => {
  if (!requireUser('Sign in to save tracks.')) return;
  if (!currentTrack) { toast('Play or choose a track first.'); return; }
  const liked = getLiked();
  const exists = liked.some((item) => String(item.id) === String(currentTrack.id));
  setLiked(exists ? liked.filter((item) => String(item.id) !== String(currentTrack.id)) : [...liked, currentTrack]);
  $('#likeBtn').textContent = exists ? '♡' : '♥';
  toast(exists ? 'Removed from Liked Songs.' : 'Added to Liked Songs.');
  if (page === 'liked' || page === 'library') renderLikedPage();
});

audio.addEventListener('timeupdate', () => {
  $('#currentTime').textContent = fmt(audio.currentTime);
  $('#duration').textContent = fmt(audio.duration || 0);
  $('#seek').value = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
});
audio.addEventListener('loadedmetadata', () => { $('#duration').textContent = fmt(audio.duration); });
audio.addEventListener('ended', () => {
  if (repeatOne) { audio.currentTime = 0; audio.play().catch(() => setPlayState()); }
  else if (queue.length > 1) playNext();
  else setPlayState();
});
audio.addEventListener('pause', setPlayState);
audio.addEventListener('play', setPlayState);
audio.addEventListener('error', () => { setPlayState(); if (currentTrack) toast('This audio preview is unavailable. Try another track.'); });
$('#seek').addEventListener('input', (event) => { if (audio.duration) audio.currentTime = audio.duration * Number(event.target.value) / 100; });
$('#volume').addEventListener('input', (event) => { audio.volume = Number(event.target.value); });
audio.volume = 0.8;

$('#accountBtn').addEventListener('click', async () => {
  if (!user) { openAuth(); return; }
  if (!window.confirm(`You are signed in as ${user.email}. Sign out?`)) return;
  const { error } = await supabase.auth.signOut();
  if (error) toast(error.message);
  else toast('You have signed out.');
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
  event.stopPropagation();
  const email = $('#authEmail').value.trim();
  const password = $('#authPassword').value;
  if (!email || !password) {
    setAuthMessage('Enter your email and password to continue.', true);
    return;
  }
  if (!supabase) {
    setAuthMessage('AuraTune is still connecting, or Supabase is not configured. Wait a moment and try again; if this continues, check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Vercel.', true);
    return;
  }
  const button = $('#authSubmit');
  authBusy = true;
  button.disabled = true;
  button.textContent = 'Please wait…';
  setAuthMessage('');
  try {
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/` } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    const signedInUser = result.data?.user || result.data?.session?.user || null;
    if (authMode === 'signup' && !result.data?.session) {
      setAuthMessage('Account created. Check your email, confirm your address, then return and choose Sign in.');
    } else if (signedInUser) {
      setUser(signedInUser);
      setAuthMessage('You are signed in.');
      toast('Welcome to AuraTune.');
    } else {
      setAuthMessage('The request completed, but no active session was returned. Check your email confirmation settings.', true);
    }
  } catch (error) {
    setAuthMessage(error.message || 'Authentication failed. Please try again.', true);
  } finally {
    authBusy = false;
    button.disabled = false;
    button.textContent = authMode === 'signup' ? 'Create account' : 'Sign in';
  }
});

// Keep the initial auth gate visible until Supabase has confirmed a session.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !user) {
    event.preventDefault();
    openAuth('Please sign in or create an account to use AuraTune.');
  }
});

bindHome();
initAuth();
