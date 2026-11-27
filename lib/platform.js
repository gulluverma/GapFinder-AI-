import { createClient } from '@supabase/supabase-js';
import worker from '../dist/server/index.js';

const ACCESS='gf_access', REFRESH='gf_refresh';
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
function client(admin=false){
  const url=process.env.SUPABASE_URL,key=process.env[admin?'SUPABASE_SERVICE_ROLE_KEY':'SUPABASE_ANON_KEY'];
  if(!url||!key)throw Object.assign(new Error('Supabase runtime configuration is missing.'),{status:503});
  return createClient(url,key,options);
}
const response=(body,status=200,headers={})=>Response.json(body,{status,headers:{'cache-control':'no-store',...headers}});
function cookies(req){const result={};for(const field of (req.headers.get('cookie')||'').split(';')){const [name,...value]=field.trim().split('=');if(name)result[name]=value.join('=')}return result;}
function sessionHeaders(req,session){
  const h=new Headers({'cache-control':'no-store'});
  const secure=(process.env.APP_URL||new URL(req.url).origin).startsWith('https:')?'; Secure':'';
  const suffix='; Path=/; HttpOnly; SameSite=Lax'+secure;
  h.append('set-cookie',ACCESS+'='+(session?.access_token||'')+suffix+'; Max-Age='+ (session?Math.max(60,session.expires_in||3600):0));
  h.append('set-cookie',REFRESH+'='+(session?.refresh_token||'')+suffix+'; Max-Age='+ (session?2592000:0));
  return h;
}
function withSession(req,r,session){if(!session)return r;const h=new Headers(r.headers);for(const value of sessionHeaders(req,session).getSetCookie())h.append('set-cookie',value);return new Response(r.body,{status:r.status,headers:h});}
function badOrigin(req){const origin=req.headers.get('origin');return origin&&origin!==(process.env.APP_URL||new URL(req.url).origin).replace(/\/$/,'');}
async function identity(req){
  const c=cookies(req),s=client(),access=c[ACCESS],refresh=c[REFRESH];
  if(access){const {data,error}=await s.auth.getUser(access);if(!error&&data.user)return {user:data.user,session:null};}
  if(refresh){const {data,error}=await s.auth.refreshSession({refresh_token:refresh});if(!error&&data.session){
    const verified=await s.auth.getUser(data.session.access_token);
    if(!verified.error&&verified.data.user)return {user:verified.data.user,session:data.session};
  }}
  return null;
}
// R2-compatible adapter over Supabase Postgres using server-only credentials.
// Optimistic revision checks prevent overwriting concurrently changed records.
export function stateAdapter(db,userId){
  let readRevision=null;
  const key='student/'+encodeURIComponent(userId)+'.json';
  const requireKey=k=>{if(k!==key)throw Object.assign(new Error('Unauthorized record'),{status:403})};
  return {
    async get(k){requireKey(k);const {data,error}=await db.from('student_state').select('state,revision').eq('user_id',userId).maybeSingle();if(error)throw new Error('Database read failed');readRevision=data?.revision??null;return data?{json:async()=>data.state}:null},
    async put(k,json){requireKey(k);const state=JSON.parse(json);const values={state,updated_at:new Date().toISOString()};
      if(readRevision===null){const {error}=await db.from('student_state').insert({user_id:userId,...values,revision:0});if(error)throw Object.assign(new Error('Database write conflict or failure. Refresh and retry.'),{status:409});readRevision=0;}
      else{const {data,error}=await db.from('student_state').update({...values,revision:readRevision+1}).eq('user_id',userId).eq('revision',readRevision).select('revision').maybeSingle();if(error||!data)throw Object.assign(new Error('Database changed. Refresh and retry.'),{status:409});readRevision=data.revision;}
    }
  };
}
const loginPage=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GapFinder AI · Sign in</title><style>
*{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;background:#f4f5fc;color:#20223d;margin:0;min-height:100vh;display:grid;place-items:center;padding:20px}.shell{display:grid;grid-template-columns:1fr 1fr;max-width:900px;background:white;border:1px solid #e4e6f0;border-radius:20px;overflow:hidden;box-shadow:0 20px 60px #25205618}.intro{background:#29245f;color:white;padding:42px;display:flex;flex-direction:column;justify-content:center}.intro h1{font-size:36px;line-height:1.15;margin:14px 0}.intro p{color:#d9d7fa}.panel{padding:36px}.logo{font-weight:800;color:#5546d9;letter-spacing:-.5px}h2{margin:20px 0 5px}label{display:block;font-size:14px;font-weight:650;margin:14px 0}input{display:block;width:100%;padding:12px;margin-top:6px;border:1px solid #dce0ee;border-radius:9px;font:inherit}button{width:100%;padding:12px;background:#5546d9;border:0;color:white;font:650 15px system-ui;border-radius:9px;cursor:pointer;margin:6px 0}.secondary{background:#edebff;color:#5546d9}.muted{color:#747b90;font-size:14px}#message{margin-top:12px;color:#5546d9;min-height:24px}@media(max-width:650px){.shell{grid-template-columns:1fr}.intro,.panel{padding:25px}.intro h1{font-size:27px}}
</style></head><body><div class="shell"><section class="intro"><div style="font-weight:800">◎ GapFinder AI</div><h1>Find what you don't know.</h1><p>Diagnose your knowledge gaps, focus your revision and measure your progress with evidence from your study material.</p><p>Independent technical assessment project</p></section><section class="panel"><div class="logo">YOUR STUDENT WORKSPACE</div><h2>Welcome</h2><p class="muted">Sign in using your student or evaluator account.</p><form id="login"><label>Email<input id="email" type="email" autocomplete="email" required></label><label>Password<input id="password" type="password" autocomplete="current-password" required minlength="8"></label><button type="submit">Sign in</button><button class="secondary" type="button" id="register">Create account</button></form><div role="status" id="message"></div><p class="muted">Evaluator access requires a provisioned demo account.</p></section></div><script>
const submit=async mode=>{let f=document.getElementById('login');if(!f.reportValidity())return;let m=document.getElementById('message');m.textContent='Please wait…';try{let r=await fetch('/api/auth/'+mode,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:document.getElementById('email').value,password:document.getElementById('password').value})});let d=await r.json();if(!r.ok)throw Error(d.error);if(d.session)location.replace('/');else m.textContent=d.message||'Check your email to confirm your account before signing in.'}catch(e){m.textContent=e.message}};
document.getElementById('login').onsubmit=e=>{e.preventDefault();submit('login')};document.getElementById('register').onclick=()=>submit('register');
</script></body></html>`;
export async function home(req){
  try{const id=await identity(req);if(id)return withSession(req,await worker.fetch(req,{}),id.session);}catch{}
  return new Response(loginPage,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});
}
export async function auth(req,mode){
  if(req.method!=='POST'||badOrigin(req))return response({error:'Request not allowed.'},403);
  if(mode==='logout'){
    try{const c=cookies(req),s=client();if(c[ACCESS]&&c[REFRESH]){await s.auth.setSession({access_token:c[ACCESS],refresh_token:c[REFRESH]});await s.auth.signOut({scope:'local'});}}catch{}
    const headers=sessionHeaders(req,null);headers.set('content-type','application/json');
    return new Response(JSON.stringify({ok:true}),{headers});
  }
  if(!['login','register'].includes(mode))return response({error:'Not found.'},404);
  try{const {email,password}=await req.json();if(typeof email!=='string'||email.length>254||!email.includes('@')||typeof password!=='string'||password.length<8||password.length>128)return response({error:'Enter a valid email and password (8–128 characters).'},400);
    const s=client();const result=mode==='register'?await s.auth.signUp({email,password,options:{emailRedirectTo:(process.env.APP_URL||new URL(req.url).origin).replace(/\/$/,'')+'/'}}):await s.auth.signInWithPassword({email,password});
    if(result.error)return response({error:mode==='login'?'Invalid credentials or unconfirmed email.':'Registration failed. Check your email or try again.'},400);
    if(!result.data.session)return response({session:false,message:'Check your email to confirm your account.'});
    return withSession(req,response({session:true}),result.data.session);
  }catch(e){return response({error:e.status?e.message:'Authentication unavailable.'},e.status||503);}
}
export async function api(req){
  if(req.method!=='GET'&&badOrigin(req))return response({error:'Request not allowed.'},403);
  try{const id=await identity(req);if(!id)return response({error:'Please sign in.'},401);
    const headers=new Headers(req.headers);headers.delete('cookie');headers.delete('authorization');headers.set('oai-authenticated-user-id',id.user.id);headers.set('oai-authenticated-user-email',id.user.email||'Student');
    const trusted=new Request(req,{headers});
    const env={BUCKET:stateAdapter(client(true),id.user.id),GROQ_API_KEY:process.env.GROQ_API_KEY,GROQ_MODEL:process.env.GROQ_MODEL,VOYAGE_API_KEY:process.env.VOYAGE_API_KEY,EMBEDDING_MODEL:process.env.EMBEDDING_MODEL,RETRIEVAL_THRESHOLD:process.env.RETRIEVAL_THRESHOLD};
    return withSession(req,await worker.fetch(trusted,env),id.session);
  }catch(e){return response({error:e.status?e.message:'Application service unavailable.'},e.status||503);}
}
