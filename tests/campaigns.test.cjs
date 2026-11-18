const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=require('./helpers/loadLib.cjs');
test('campaign documents validate formats, real byte signatures and the 25 MB limit',async()=>{
 const {validateDocument,DOCUMENT_LIMIT}=await load('campaigns');
 for(const name of ['x.exe','x.jpg'])assert.throws(()=>validateDocument({name,size:20}),/MP3, PNG ou PDF/);
 assert.throws(()=>validateDocument({name:'x.pdf',size:DOCUMENT_LIMIT+1}),/25 MB/);
 assert.throws(()=>validateDocument({name:'x.pdf'},new Uint8Array([1,2,3]).buffer),/não corresponde/);
 assert.equal(validateDocument({name:'x.PDF'},new TextEncoder().encode('%PDF-1.7').buffer).mime,'application/pdf');
 assert.equal(validateDocument({name:'x.png'},new Uint8Array([137,80,78,71,13,10,26,10]).buffer).mime,'image/png');
 assert.equal(validateDocument({name:'x.mp3'},new TextEncoder().encode('ID3test').buffer).mime,'audio/mpeg');
});
test('unread campaign notices use the current membership cursor and session dates reject invalid input',async()=>{
 const {unreadAnnouncements,sessionDate}=await load('campaigns');
 const members=[{user_id:'a',campaign_id:'c',last_read_at:'2026-11-01T00:00:00Z'}];
 const announcements=[{id:'old',campaign_id:'c',created_at:'2026-10-31T00:00:00Z'},{id:'new',campaign_id:'c',created_at:'2026-11-02T00:00:00Z'},{id:'outsider',campaign_id:'other',created_at:'2026-11-02T00:00:00Z'}];
 assert.deepEqual(unreadAnnouncements({members,announcements},'a').map(x=>x.id),['new']);
 assert.deepEqual(unreadAnnouncements({members,announcements},'b'),[]);
 assert.equal(sessionDate(''),null);
 assert.ok(sessionDate('01/12/2026 20:30').endsWith('Z'));
 for(const value of ['tomorrow','31/02/2026 20:00','01/12/2026 25:00'])assert.throws(()=>sessionDate(value),/data|DD/);
});
function backend(){
 let current='a',uploadFail=false,readyFail=false;
 const calls=[];
 const client={auth:{getSession:async()=>({data:{session:{user:{id:current}}}})},rpc:async(action,{action:kind,payload})=>{
  calls.push([kind,payload]);
  return readyFail && kind==='document_ready' ? {error:{message:'Offline'}} : {data:{id:'doc',storage_path:'a/c/doc.pdf'}};
 },storage:{from:bucket=>({
  upload:async(path,bytes,options)=>{calls.push(['upload',bucket,path,bytes.byteLength,options]);return uploadFail ? {error:Error('Offline')} : {};},
  remove:async(paths)=>{calls.push(['remove',bucket,paths]);return {};},
  createSignedUrl:async(path,seconds)=>({data:{signedUrl:'https://signed.test/'+seconds}}),
 })}};
 return {client,calls,switchAccount:()=>{current='b';},failUpload:()=>{uploadFail=true;},failReady:()=>{readyFail=true;}};
}
test('campaign writes require the matching account and never send actor/role claims',async()=>{
 const {createCampaignAPI}=await load('campaigns');const b=backend(),api=createCampaignAPI(b.client,'a');
 await api.action('join',{code:'invite',display_name:'Player'});
 assert.deepEqual(b.calls[0],['join',{code:'invite',display_name:'Player'}]);
 b.switchAccount();await assert.rejects(api.action('create',{name:'Wrong account'}),/sessão mudou/);
 assert.equal(b.calls.length,1);
});
test('file publication follows manifest then upload, and failed uploads clean up pending metadata',async()=>{
 const {createCampaignAPI}=await load('campaigns');
 const asset={name:'clue.pdf',size:8},bytes=new TextEncoder().encode('%PDF-1.7').buffer;
 const b=backend(),api=createCampaignAPI(b.client,'a');
 await api.upload('c','e',asset,'Clue',null,async()=>bytes);
 assert.deepEqual(b.calls.map(x=>x[0]),['document_create','upload','document_ready']);
 assert.equal(b.calls[1][4].upsert,false);
 const failed=backend();failed.failUpload();
 await assert.rejects(createCampaignAPI(failed.client,'a').upload('c','e',asset,'Clue',null,async()=>bytes),/enviar o arquivo/);
 assert.deepEqual(failed.calls.map(x=>x[0]),['document_create','upload','document_delete']);
 const pending=backend();pending.failReady();
 await assert.rejects(createCampaignAPI(pending.client,'a').upload('c','e',asset,'Clue',null,async()=>bytes),/Publicar envio/);
 assert.equal(pending.calls.some(x=>x[0]==='remove'),false,'Uploaded files remain recoverable after a publish failure');
 await api.removeDocument({id:'doc',campaign_id:'c',storage_path:'a/c/doc.pdf'});
 assert.deepEqual(b.calls.slice(-2).map(x=>x[0]),['remove','document_delete']);
});

