import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const sample='The Oriole library opens at 9 AM on Monday. Its circulation desk issues blue membership cards. The Falcon lab uses a spectrometer for wavelength measurements.';
const quote='The Oriole library opens at 9 AM on Monday.';
const store=new Map();
const BUCKET={async get(k){return store.has(k)?{json:async()=>JSON.parse(store.get(k))}:null},async put(k,v){store.set(k,v)}};
const env={BUCKET,VOYAGE_API_KEY:'TEST_DOUBLE_ONLY',GROQ_API_KEY:'TEST_DOUBLE_ONLY'};
let mode='normal',calls=[],chunkId;
const realFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
  const b=JSON.parse(options.body);calls.push({url,body:b});
  if(url==='https://api.voyageai.com/v1/embeddings'){
    assert.ok(['document','query'].includes(b.input_type));
    const vector=text=>{const v=Array(256).fill(0);v[/unrelated|mars/i.test(text)?1:0]=1;return v};
    return Response.json({data:b.input.map((text,index)=>({index,embedding:vector(text)}))});
  }
  assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
  const input=JSON.parse(b.messages[1].content);
  assert.ok(input.sources.every(s=>[sample,'Library operations: opening hours and membership cards.','1. When does the Oriole library open on Monday?'].some(t=>t.includes(s.text))));
  chunkId=input.sources[0].id;
  let result;
  if(input.task.instruction?.startsWith('Extract explicit syllabus')){result={topics:[{name:'Library operations',subtopics:['opening hours','membership cards'],citation:{id:chunkId,quote:'Library operations: opening hours and membership cards.'}}]}}
  else if(input.task.instruction?.startsWith('Extract actual individual')){result={examQuestions:[{question:'When does the Oriole library open on Monday?',citation:{id:chunkId,quote:'When does the Oriole library open on Monday?'}}]}}
  else if(input.task.questions){result={verified:input.task.questions.map(q=>({id:q.id,supported:mode!=='bad-review',correctIndex:0}))}}
  else if(input.task.question){result=mode==='bad-cite'?{citations:[{id:'invented',quote}]}:mode==='bad-quote'?{citations:[{id:chunkId,quote:'A nonexistent source passage.'}]}:{citations:[{id:chunkId,quote}]}}
  else result={questions:[{question:'When does the Oriole library open on Monday?',options:['9 AM','8 AM','Noon','10 PM'],correctIndex:mode==='bad-key'?1:0,citation:{id:chunkId,quote}}]};
  return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
};
async function api(path,body,config=env,user='test-owner'){
  const headers={'oai-authenticated-user-id':user};if(body&&!(body instanceof FormData))headers['content-type']='application/json';
  const r=await worker.fetch(new Request('https://local.test/api/'+path,{headers,method:body===undefined?'GET':'POST',body:body instanceof FormData?body:body===undefined?undefined:JSON.stringify(body)}),config);
  return {status:r.status,body:await r.json()};
}
try{
  let s=(await api('state')).body;assert.equal(s.docs.length,0);assert.equal(s.attempts.length,0);
  const form=new FormData();form.append('title','Oriole Library Notes');form.append('file',new Blob([sample],{type:'text/plain'}),'oriole.txt');
  assert.equal((await api('upload',form)).status,200);
  s=(await api('state')).body;assert.equal(s.docs[0].text,sample);assert.equal(s.docs[0].indexed,true);assert.equal(s.docs[0].chunkCount,1);assert.ok(!('chunks' in s.docs[0]));
  const raw=JSON.parse(store.get('student/test-owner.json'));assert.equal(raw.docs[0].chunks[0].vector.length,256);
  const documentId=s.docs[0].id;console.log('PASS actual multipart TXT extraction, 256-dimensional vector persistence, no client vector leak');
  assert.equal((await api('state',undefined,env,'different-user')).body.docs.length,0);
  const demoUser='demo-kit-student';
  for(const kit of ['java','dbms','ds'])assert.equal((await api('demo-import',{kitId:kit},env,demoUser)).body.added,3);
  const demoState=(await api('state',undefined,env,demoUser)).body;
  assert.equal(demoState.docs.length,9);assert.ok(demoState.demoKits.every(k=>k.imported));assert.ok(demoState.docs.every(d=>!d.indexed));assert.equal(demoState.attempts.length,0);
  assert.equal((await api('demo-import',{kitId:'java'},env,demoUser)).body.added,0);assert.equal((await api('state',undefined,env,demoUser)).body.docs.length,9);
  assert.equal((await api('state')).body.docs.length,1);
  console.log('PASS three demo kits, nine source documents, no fake results, repeat import idempotency and account isolation');
  assert.equal((await api('chat',{q:'Oriole opening time'})).status,200);s=(await api('state')).body;
  assert.equal(s.chat[0].reply,quote);assert.equal(s.chat[0].sources[0].documentId,documentId);assert.equal(s.chat[0].sources[0].score,1);assert.ok(s.chat[0].sources[0].text.includes(quote));
  assert.equal((await api('chat',{q:'unrelated Mars'})).status,200);assert.equal((await api('state')).body.chat[1].sources.length,0);
  mode='bad-cite';assert.equal((await api('chat',{q:'Oriole'})).status,422);
  mode='bad-quote';assert.equal((await api('chat',{q:'Oriole'})).status,422);
  console.log('PASS semantic ranking with controlled vectors, grounded reply, irrelevant refusal, invented ID and quote rejection, user isolation');
  mode='bad-key';assert.equal((await api('quiz',{documentId,count:1})).status,422);
  mode='bad-review';assert.equal((await api('quiz',{documentId,count:1})).status,422);
  mode='normal';const q=(await api('quiz',{documentId,count:1})).body;assert.equal(q.questions.length,1);assert.ok(!('correctIndex' in q.questions[0]));assert.ok(!('source' in q.questions[0]));
  assert.equal((await api('submit',{quizId:q.id,answers:{'0':'8 AM'}})).status,200);
  s=(await api('state')).body;assert.equal(s.attempts[0].score,0);assert.equal(s.mastery[0].status,'Weak');assert.equal(s.attempts[0].answers[0].source.quote,quote);
  assert.equal((await api('submit',{quizId:q.id,answers:{'0':'9 AM'}})).status,409);
  assert.equal((await api('plan',{days:4,minutes:35})).status,200);s=(await api('state')).body;assert.equal(s.tasks.reduce((n,t)=>n+t.minutes,0),140);assert.equal(s.tasks[0].topic,'Oriole Library Notes');
  console.log('PASS generated quiz schema, answer evidence, independent review rejection, hidden answer key, server scoring, replay prevention, gap and 140-minute plan');
  const student='adaptive-student';
  assert.equal((await api('upload',{title:'Library syllabus',kind:'syllabus',text:'Library operations: opening hours and membership cards.'},env,student)).status,200);
  assert.equal((await api('upload',{title:'Past exam',kind:'past-paper',text:'1. When does the Oriole library open on Monday?'},env,student)).status,200);
  assert.equal((await api('upload',{title:'Study chapter',kind:'notes',text:sample},env,student)).status,200);
  let st=(await api('state',undefined,env,student)).body;
  assert.equal((await api('topic-map',{id:st.docs[0].id},env,student)).status,200);
  assert.equal((await api('past-paper',{id:st.docs[1].id},env,student)).status,200);
  st=(await api('state',undefined,env,student)).body;
  assert.equal(st.topics[0].name,'Library operations');assert.deepEqual(st.topics[0].subtopics,['opening hours','membership cards']);assert.equal(st.paperMappings[0].topic,'Library operations');
  assert.equal((await api('plan',{days:2,minutes:60},env,student)).status,200);st=(await api('state',undefined,env,student)).body;assert.equal(st.tasks.reduce((n,t)=>n+t.minutes,0),120);assert.equal(st.tasks[0].topic,'Library operations');assert.equal(st.tasks[0].score,null);
  const qa=(await api('quiz',{topic:'Library operations',count:1},env,student)).body;assert.equal(qa.questions[0].topic,'Library operations');assert.ok(qa.questions[0].sourceLabel);
  assert.equal((await api('submit',{quizId:qa.id,answers:{'0':'8 AM'}},env,student)).status,200);st=(await api('state',undefined,env,student)).body;assert.equal(st.mastery[0].score,0);assert.match(st.mastery[0].reason,/Missed 1 of 1/);assert.ok(st.attempts[0].answers[0].explanation.includes(quote));assert.ok(st.tasks.every(t=>t.score===0));
  const qb=(await api('quiz',{topic:'Library operations',count:1},env,student)).body;assert.equal((await api('submit',{quizId:qb.id,answers:{'0':'9 AM'}},env,student)).status,200);st=(await api('state',undefined,env,student)).body;assert.equal(st.mastery[0].score,100);assert.deepEqual(st.mastery[0].history.map(h=>h.score),[0,100]);assert.ok(st.tasks.every(t=>t.score===100));assert.equal(st.tasks.reduce((n,t)=>n+t.minutes,0),120);
  console.log('PASS syllabus topic/subtopic citation, past-paper semantic mapping, baseline plan, topic quiz citations, explanations, weakness reason, retest and automatic adaptive plan');
  const noKeys={BUCKET};
  assert.equal((await api('chat',{q:'Oriole'},noKeys)).status,503);
  const noKeyUpload=await api('upload',{title:'Unindexed',text:'This is a valid text passage with no embeddings.'},noKeys);
  assert.equal(noKeyUpload.body.indexed,false);
  assert.equal((await api('state',undefined,noKeys)).body.docs.at(-1).indexed,false);
  assert.equal((await api('reindex',{id:(await api('state',undefined,noKeys)).body.docs.at(-1).id},noKeys)).status,503);
  console.log('PASS missing credentials fail closed; upload stays explicitly unindexed');
  // Generate a valid one-page PDF with real text operators and cross-reference table, then
  // send the actual PDF bytes through the multipart endpoint and unpdf parser.
  const stream='BT /F1 14 Tf 72 720 Td (The Cedar classroom contains forty seats.) Tj ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
  let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  const pf=new FormData();pf.append('title','Cedar PDF');pf.append('file',new Blob([pdf],{type:'application/pdf'}),'cedar.pdf');
  let pr=await api('upload',pf,env,'pdf-user');assert.equal(pr.status,200,JSON.stringify(pr.body));const ps=JSON.parse(store.get('student/pdf-user.json'));assert.ok(ps.docs[0].text.includes('The Cedar classroom contains forty seats.'));assert.equal(ps.docs[0].chunks[0].page,1);console.log('PASS actual PDF extraction from valid PDF bytes, page metadata and embedded vector storage');
  assert.ok(calls.some(x=>x.url.includes('voyageai')&&x.body.input_type==='document'));
  assert.ok(calls.some(x=>x.url.includes('voyageai')&&x.body.input_type==='query'));
  assert.ok(calls.some(x=>x.url.includes('groq')));
  console.log('PASS full local RAG integration with mocked external provider responses (NOT live provider verification)');
  const html=await (await worker.fetch(new Request('https://local.test/'),{})).text();new Function(html.split('<script>')[1].split('</script>')[0]);console.log('PASS browser script syntax');
}finally{globalThis.fetch=realFetch}
