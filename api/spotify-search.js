let cachedToken=null, tokenExpiry=0;
async function getToken(){
  if(cachedToken && Date.now()<tokenExpiry-60000)return cachedToken;
  const id=process.env.SPOTIFY_CLIENT_ID, secret=process.env.SPOTIFY_CLIENT_SECRET;
  if(!id||!secret)throw new Error('Spotify API is not configured on Vercel.');
  const auth=Buffer.from(`${id}:${secret}`).toString('base64');
  const r=await fetch('https://accounts.spotify.com/api/token',{method:'POST',headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
  const d=await r.json(); if(!r.ok)throw new Error(d.error_description||'Could not authenticate with Spotify.');
  cachedToken=d.access_token;tokenExpiry=Date.now()+d.expires_in*1000;return cachedToken;
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','s-maxage=60, stale-while-revalidate=300');
  const q=String(req.query.q||'').trim(); if(!q)return res.status(400).json({error:'Missing search query.'});
  try{const token=await getToken();const url=new URL('https://api.spotify.com/v1/search');url.searchParams.set('q',q);url.searchParams.set('type','track');url.searchParams.set('limit','20');
    const r=await fetch(url,{headers:{Authorization:`Bearer ${token}`}});const data=await r.json();if(!r.ok)return res.status(r.status).json({error:data.error?.message||'Spotify request failed.'});return res.status(200).json(data);
  }catch(e){return res.status(500).json({error:e.message||'Unexpected server error.'});}
}
