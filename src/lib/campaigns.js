export const CAMPAIGN_LIMIT = 5;
export const DOCUMENT_LIMIT = 25 * 1024 * 1024;
export function campaignError(error) {
 if (['PGRST202','PGRST205','42P01'].includes(error?.code)) return 'Campanhas ainda não foi configurado no Supabase. Aplique a migração de campanhas.';
 if (error?.code === '23514' || error?.code === '23502') return 'Confira os campos obrigatórios e os limites de tamanho.';
 if (error?.code === '23503') return 'O episódio, temporada ou jogador não está mais disponível. Atualize a campanha.';
 return error?.message || 'Sem conexão com a campanha. Tente novamente.';
}
export function documentType(name) {
 const ext = String(name).split('.').pop().toLowerCase();
 return ({ mp3: 'audio/mpeg', png: 'image/png', pdf: 'application/pdf' })[ext] || null;
}
export function validateDocument(asset, bytes) {
 const mime = documentType(asset.name);
 if (!mime) throw Error('Selecione um arquivo MP3, PNG ou PDF.');
 const size = bytes?.byteLength ?? asset.size;
 if (!Number.isFinite(size) || size < 1 || size > DOCUMENT_LIMIT) throw Error('O arquivo deve ter entre 1 byte e 25 MB.');
 if (bytes) {
  const b = new Uint8Array(bytes);
  const valid = mime === 'application/pdf' ? b[0]===37 && b[1]===80 && b[2]===68 && b[3]===70 :
   mime === 'image/png' ? [137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v) :
   (b[0]===73 && b[1]===68 && b[2]===51) || (b[0]===255 && (b[1]&224)===224);
  if (!valid) throw Error('O conteúdo do arquivo não corresponde ao formato selecionado.');
 }
 return { mime, size };
}
export function unreadAnnouncements(data, owner) {
 return data.announcements.filter(a => {
  const member = data.members.find(m=>m.campaign_id===a.campaign_id && m.user_id===owner);
  return member && (member.last_read_at === '-infinity' || Date.parse(a.created_at) > Date.parse(member.last_read_at));
 });
}
export function sessionDate(value) {
 if (!value.trim()) return null;
 const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/);
 if (!match) throw Error('Use DD/MM/AAAA HH:MM para a data da sessão.');
 const [,day,month,year,hour,minute]=match.map(Number);
 const date=new Date(year,month-1,day,hour,minute);
 if(date.getFullYear()!==year || date.getMonth()!==month-1 || date.getDate()!==day || date.getHours()!==hour || date.getMinutes()!==minute) throw Error('Informe uma data e horário válidos.');
 return date.toISOString();
}
export function createCampaignAPI(client, owner) {
 async function identity() {
  if (!client || !owner) throw Error('Entre na sua conta para usar Campanhas.');
  const result=await client.auth.getSession();
  if(result.error) throw result.error;
  if(result.data.session?.user.id!==owner) throw Error('Sua sessão mudou ou expirou. Entre novamente.');
 }
 async function result(query) {
  const response=await query;
  if(response.error) throw Error(campaignError(response.error));
  return response.data;
 }
 async function action(action,payload) {
  await identity();
  return result(client.rpc('campaign_action',{action,payload}));
 }
 async function roster() {
  const response=await client.rpc('campaign_roster');
  // Older deployments still show name/default-avatar cards until the new SQL is applied.
  if(response.error?.code==='PGRST202')return result(client.from('campaign_members').select('*'));
  return result(response);
 }
 async function memberPhoto(path) {
  if(!/^[0-9a-f-]{36}\/profile\/[a-z0-9-]{8,80}\/thumbnail\.jpg$/i.test(path))throw Error('Foto de perfil inválida.');
  await identity();
  const response=await result(client.storage.from('character-portraits').createSignedUrl(path,60));
  await identity();
  return response.signedUrl;
 }
 async function list() {
  await identity();
  const [campaigns,members,announcements]=await Promise.all([
   result(client.from('campaigns').select('*').order('created_at')),
   roster(),
   result(client.from('campaign_announcements').select('*').order('created_at',{ascending:false})),
  ]);
  await identity();
  return {campaigns,members,announcements};
 }
 async function details(campaign) {
  await identity();
  const [seasons,episodes,documents]=await Promise.all(
   ['campaign_seasons','campaign_episodes','campaign_documents'].map(table=>result(client.from(table).select('*').eq('campaign_id',campaign).order('created_at')))
  );
  await identity();
  return {seasons,episodes,documents};
 }
 async function upload(campaign,episode,asset,title,assignee,readBytes) {
  if (asset.size != null) validateDocument(asset);
  const bytes=await readBytes(asset);
  const {mime,size}=validateDocument(asset,bytes);
  const manifest=await action('document_create',{campaign_id:campaign,episode_id:episode,title,assignee_id:assignee,filename:asset.name,mime_type:mime,byte_size:size});
  await identity();
  const uploaded=await client.storage.from('campaign-documents').upload(manifest.storage_path,bytes,{contentType:mime,upsert:false});
  if(uploaded.error) {
   await action('document_delete',{campaign_id:campaign,id:manifest.id}).catch(()=>{});
   throw Error('Não foi possível enviar o arquivo. Atualize para conferir os envios pendentes.');
  }
  try { await action('document_ready',{campaign_id:campaign,id:manifest.id}); }
  catch { throw Error('O arquivo foi enviado. Atualize a lista e use “Publicar envio” para concluir.'); }
  return manifest;
 }
 async function removeDocument(document) {
  await identity();
  await result(client.storage.from('campaign-documents').remove([document.storage_path]));
  return action('document_delete',{campaign_id:document.campaign_id,id:document.id});
 }
 async function documentURL(document) {
  await identity();
  const data=await result(client.storage.from('campaign-documents').createSignedUrl(document.storage_path,60));
  await identity();
  return data.signedUrl;
 }
 return {action,list,details,upload,removeDocument,documentURL,memberPhoto};
}

