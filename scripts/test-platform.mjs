import assert from 'node:assert/strict';
import {home,auth,api,stateAdapter} from '../lib/platform.js';
function req(path,opts={}){return new Request('http://localhost:3000'+path,opts)}
const html=await (await home(req('/'))).text();
assert.ok(html.includes('Sign in'));new Function(html.split('<script>')[1].split('</script>')[0]);
const rejected=await auth(req('/api/auth/login',{method:'POST',headers:{origin:'https://unrelated.test'},body:'{}'}),'login');
assert.equal(rejected.status,403);
const bad=await auth(req('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'invalid',password:'short'})}),'login');
assert.equal(bad.status,400);
const missing=await api(req('/api/state',{headers:{'oai-authenticated-user-id':'untrusted'}}));
assert.ok([401,503].includes(missing.status));
let logout=await auth(req('/api/auth/logout',{method:'POST'}),'logout');
assert.equal(logout.headers.getSetCookie().length,2);
const adapter=stateAdapter({},'student-one');
await assert.rejects(adapter.get('student/student-two.json'),e=>e.status===403);
console.log('PASS login page syntax, origin rejection, credential shape validation, identity boundary, cookie clearing, user-scoped storage adapter');
