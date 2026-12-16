/* AuraTune integrations: public config is safe for browser use only. */
(async function(){
  const $ = s => document.querySelector(s);
  let supabase = null, user = null;
  try {
    const cfg = await fetch('/api/config').then(r=>r.ok?r.json():{});
    if (window.supabase && cfg.supabaseUrl && cfg.supabasePublishableKey) {
      supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey);
      const {data} = await supabase.auth.getSession(); user = data.session?.user || null;
      updateAuth();
      supabase.auth.onAuthStateChange((_event, session)=>{user=session?.user||null;updateAuth();});
    }
  } catch(e){ console.warn('AuraTune config unavailable',e); }
  function updateAuth(){ const b=$('#authOpen'); if(b){b.textContent=user?(user.email||'U').slice(0,1).toUpperCase():'D';b.title=user?.email||'Sign in';} const out=$('#authSignOut'); if(out)out.style.display=user?'inline-block':'none'; }
  $('#authOpen')?.addEventListener('click',()=>$('#authModal').classList.add('open'));
  $('#authClose')?.addEventListener('click',()=>$('#authModal').classList.remove('open'));
  $('#authModal')?.addEventListener('click',e=>{if(e.target.id==='authModal')e.currentTarget.classList.remove('open')});
  async function auth(mode){
    if(!supabase){toast('Supabase is not configured. Add Vercel environment variables.');return;}
    const email=$('#authEmail').value.trim(),password=$('#authPassword').value;
    if(!email||password.length<6){toast('Enter an email and a password of at least 6 characters.');return;}
    const result=mode==='signup'?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});
    if(result.error){toast(result.error.message);return;}
    user=result.data.user||null;updateAuth();toast(mode==='signup'?'Account created. Check your email if confirmation is enabled.':'Signed in successfully.');
  }
  $('#authSignIn')?.addEventListener('click',()=>auth('signin'));
  $('#authSignUp')?.addEventListener('click',()=>auth('signup'));
  $('#authSignOut')?.addEventListener('click',async()=>{await supabase?.auth.signOut();user=null;updateAuth();toast('Signed out.');});

  // Replace demo search with Spotify catalog search when configured.
  const originalSearch=window.renderSearch;
  async function spotifySearch(q){
    if(!q.trim())return;
    const target=$('#searchResults'); if(!target)return;
    target.innerHTML='<p class="muted">Searching Spotify…</p>';
    try{
      const r=await fetch('/api/spotify/search?q='+encodeURIComponent(q));
      const data=await r.json(); if(!r.ok)throw new Error(data.error||'Spotify search failed');
      const items=data.tracks?.items||[];
      if(!items.length){target.innerHTML='<p class="muted">No Spotify results. Try another search.</p>';return;}
      target.innerHTML=items.map(t=>{const img=t.album?.images?.[1]?.url||t.album?.images?.[0]?.url||'';const artist=t.artists?.map(a=>a.name).join(', ')||'Unknown artist';const duration=Math.floor(t.duration_ms/60000)+':'+String(Math.floor(t.duration_ms/1000)%60).padStart(2,'0');const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));return `<div class="track-row spotify-result"><div class="queue-thumb" style="background:#202027;overflow:hidden">${img?`<img src="${safe(img)}" alt="" style="width:100%;height:100%;object-fit:cover">`:'♫'}</div><div class="row-meta"><strong>${safe(t.name)}</strong><small>${safe(artist)} · ${safe(t.album?.name||'')}</small></div><span class="queue-time">${duration}</span><a class="row-play" href="${safe(t.external_urls?.spotify||'#')}" target="_blank" rel="noopener">↗</a></div>`}).join('');
    }catch(e){target.innerHTML=`<p class="muted">${String(e.message).replace(/[<>]/g,'')}</p>`;}
  }
  let timer;
  ['#pageSearch','#globalSearch'].forEach(sel=>$(sel)?.addEventListener('input',e=>{const q=e.target.value;clearTimeout(timer);timer=setTimeout(()=>spotifySearch(q),450)}));
  // Expose an opt-in helper for later database persistence.
  window.AuraTuneCloud={get client(){return supabase},get user(){return user}};
})();
