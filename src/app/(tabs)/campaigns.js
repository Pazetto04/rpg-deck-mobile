import {CampaignPlayerCard} from "../../components/CampaignPlayerCard";
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Image,Platform,Share,Text,View} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import {InviteScanner} from '../../components/InviteScanner';
import * as DocumentPicker from 'expo-document-picker';
import {router} from 'expo-router';
import {Button,Card,Editor,Field,Page} from '../../components/ui';
import {Icon} from '../../components/Icon';
import {useTheme} from '../../state/ThemeProvider';
import {useAuth} from '../../state/AuthProvider';
import {useCampaigns} from '../../state/CampaignProvider';
import {CAMPAIGN_LIMIT,sessionDate} from '../../lib/campaigns';
import {readCampaignFile,openCampaignFile} from '../../lib/campaignFiles';
export default function CampaignsRoute(){
 const {owner}=useCampaigns();
 return <Campaigns key={owner || 'guest'} />;
}
function Campaigns(){
 const {s,colors}=useTheme(),auth=useAuth(),cloud=useCampaigns();
 const {api,owner,campaigns,members,announcements,unread}=cloud;
 const [selected,setSelected]=useState(null),[section,setSection]=useState('notices');
 const [season,setSeason]=useState(null),[episode,setEpisode]=useState(null);
 const [content,setContent]=useState({seasons:[],episodes:[],documents:[]});
 const [draft,setDraft]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [image,setImage]=useState(null);
 const lock=useRef(false),alive=useRef(true),selectedRef=useRef(selected),request=useRef(0);
 function selectCampaign(id){selectedRef.current=id;setSelected(id);setContent({seasons:[],episodes:[],documents:[]});setSeason(null);setEpisode(null);}
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
 const campaign=campaigns.find(c=>c.id===selected),gm=campaign?.owner_id===owner;
 const party=members.filter(m=>m.campaign_id===selected);
 const loadDetails=useCallback(async(id)=>{
  const token=++request.current;
  await Promise.resolve();
  if(!alive.current)return;
  setLoading(true);
  try {const next=await api.details(id);if(alive.current && selectedRef.current===id && token===request.current)setContent(next);}
  finally{if(alive.current && token===request.current)setLoading(false);}
 },[api]);
 // Refresh details when announcements/memberships are polled, without polling file URLs.
 useEffect(()=>{
  if(selected && campaigns.some(c=>c.id===selected))void loadDetails(selected).catch(e=>{if(alive.current && selectedRef.current===selected)setError(e.message);});
 },[campaigns,selected,loadDetails]);
 const run=async(work)=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setError('');setNotice('');
  try{
   await work();
  }catch(e){if(alive.current)setError(e.message || 'Não foi possível concluir. Tente novamente.');}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 };
 async function reload(){
  await cloud.refresh({fresh:true});
  if(selectedRef.current)await loadDetails(selectedRef.current);
 }
 async function changed(){
  if(!alive.current)return;
  setDraft(null);setNotice('Alterações salvas.');
  try{await reload();}catch{if(alive.current)setError('Alterações enviadas. Não foi possível atualizar a lista; puxe para atualizar.');}
 }
 function open(value){setError('');setNotice('');setDraft(value);}
 function field(key,value){setDraft(current=>({...current,[key]:value}));}
 const invoke=(action,payload={})=>api.action(action,{campaign_id:selected,...payload});
 function confirm(title,work){open({kind:'confirm',title,work,confirmation:''});}
 async function save(){
  const d=draft;
  if(d.kind==='confirm'){if(d.confirmation!=='EXCLUIR')throw Error('Digite EXCLUIR para confirmar.');await d.work();await changed();return;}
  if(d.kind==='join'){
   const result=await api.action('join',{code:d.code.trim(),display_name:auth.account?.displayName || 'Jogador'});
   await changed();if(alive.current)selectCampaign(result.id);return;
  }
  if(d.kind==='create'){
   const result=await api.action('create',{name:d.name.trim(),description:d.description,display_name:auth.account?.displayName || 'Jogador'});
   await changed();if(alive.current)selectCampaign(result.id);return;
  }
  if(d.kind==='campaign')await invoke('rename',{name:d.name.trim(),description:d.description});
  if(d.kind==='season')await invoke('season_save',{id:d.id,title:d.title.trim()});
  if(d.kind==='episode')await invoke('episode_save',{id:d.id,season_id:season,title:d.title.trim()});
  if(d.kind==='document'){
   if(!d.title.trim())throw Error('Informe o título do documento.');
   if(d.id && !d.asset)await invoke('document_save',{id:d.id,title:d.title.trim(),assignee_id:d.assignee_id || null});
   else{
    if(!d.asset)throw Error('Selecione um arquivo MP3, PNG ou PDF.');
    await api.upload(selected,d.episode_id || episode,d.asset,d.title.trim(),d.assignee_id || null,readCampaignFile);
    if(d.id){try{await api.removeDocument(d);}catch{throw Error('O novo documento foi enviado. Atualize a lista e exclua a cópia anterior para concluir a substituição.');}}
   }
  }
  if(d.kind==='announcement')await invoke('announce',{title:d.title.trim(),body:d.body,session_at:sessionDate(d.date)});
  await changed();
 }
 async function pick(){
  const result=await DocumentPicker.getDocumentAsync({type:['audio/mpeg','image/png','application/pdf'],copyToCacheDirectory:true,multiple:false,base64:false});
  if(!result.canceled && alive.current)setDraft(d=>({...d,asset:result.assets[0],title:d.title || result.assets[0].name}));
 }
 async function invite(rotate=false){
  const value=await invoke('invite',{rotate});
  if(alive.current)setDraft(current=>({kind:'invite',code:value.code,showQR:current?.kind==='invite' && current.showQR}));
 }
 async function viewDocument(document){
  // Reserve the browser tab during the click; otherwise popup blockers may reject it.
  const browserTab=Platform.OS==='web' && document.mime_type!=='image/png' ? window.open('about:blank','_blank') : null;
  if(browserTab)browserTab.opener=null;
  try{
   const url=await api.documentURL(document);
   if(!alive.current){browserTab?.close();return;}
   if(document.mime_type==='image/png')setImage({url,title:document.title});
   else if(Platform.OS==='web'){
    if(!browserTab)throw Error('Permita abrir novas abas para visualizar o documento.');
    browserTab.location.href=url;
   }else await openCampaignFile(url,document);
  }catch(e){browserTab?.close();throw e;}
 }
 const refresh=async()=>{await reload();return {kind:'success',message:'Campanhas atualizadas.'};};
 const choices=(values,value,onSelect)=><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{values.map(item=><Button key={item.id || 'none'} quiet={item.id!==value} title={item.name} onPress={()=>onSelect(item.id)} disabled={busy}/>)}</View>;
 const heading=campaign?.name || 'Suas histórias se encontram aqui.';
 return <Page title={heading} subtitle={campaign ? campaign.description || 'Uma mesa, muitas histórias.' : 'Reúna sua mesa. Receba avisos e descubra os documentos da aventura.'} showCharacterSelector={false} showSaveStatus={false} allowUnavailable pullToRefresh={!!owner} refreshAction={refresh}>
  {!owner ? <Card><Icon name="people-outline" size={36}/><Text style={s.heading}>Sua próxima mesa espera por você.</Text><Text style={s.muted}>Entre em uma conta para criar ou participar de até 5 campanhas. Fichas, dados e cadernos continuam disponíveis no modo local.</Text><Button title="Entrar na minha conta" onPress={()=>router.push('/options/account')}/></Card> : <>
   {(!!error || !!cloud.error) && <Text accessibilityRole="alert" style={{color:colors.red}}>{error || cloud.error}</Text>}
   {!!notice && <Text accessibilityLiveRegion="polite" style={{color:colors.success}}>{notice}</Text>}
   {!campaign ? <>
    <Card variant="hero"><Text style={s.kicker}>SUAS CAMPANHAS</Text><Text style={s.heading}>{campaigns.length} / {CAMPAIGN_LIMIT} mesas</Text><Text style={s.muted}>Crie como mestre ou entre com um código de convite.</Text><Button title="Criar campanha" icon="add-outline" disabled={busy || cloud.loading || campaigns.length>=CAMPAIGN_LIMIT} onPress={()=>open({kind:'create',name:'',description:''})}/><Button title="Entrar com convite" quiet disabled={busy || cloud.loading || campaigns.length>=CAMPAIGN_LIMIT} onPress={()=>open({kind:'join',code:''})}/></Card>
    {cloud.loading && <Text style={s.muted}>Atualizando campanhas…</Text>}
    {!campaigns.length && !cloud.loading && <Text style={s.muted}>Nenhuma campanha ainda. Cada aventura começa com um convite.</Text>}
    {campaigns.map(c=><Card key={c.id}><Text style={s.kicker}>{c.owner_id===owner ? 'VOCÊ É O MESTRE' : 'SUA MESA'}</Text><Text style={s.heading}>{c.name}</Text>{!!c.description && <Text style={s.muted}>{c.description}</Text>}<Text style={s.muted}>{members.filter(m=>m.campaign_id===c.id).length} participantes · {unread.filter(a=>a.campaign_id===c.id).length} novos avisos</Text><Button title="Abrir campanha" onPress={()=>{selectCampaign(c.id);setSection('notices');setError('');}}/></Card>)}
   </> : <>
    <Button title="Todas as campanhas" icon="arrow-back-outline" quiet disabled={busy} onPress={()=>{selectCampaign(null);setError('');}}/>
    {choices([{id:'notices',name:'Avisos'},{id:'documents',name:'Documentos'},{id:'party',name:'Mesa'}],section,setSection)}
    {section==='notices' && <>
     <Text style={s.heading}>Quadro de avisos</Text><Text style={s.muted}>Avisos ficam guardados aqui. Novidades são verificadas a cada 30 segundos com o app aberto e ao voltar ao app.</Text>
     {gm && <Button title="Novo aviso / próxima sessão" icon="notifications-outline" disabled={busy} onPress={()=>open({kind:'announcement',title:'',body:'',date:''})}/>}
     {!!unread.filter(a=>a.campaign_id===selected).length && <Button title="Marcar avisos como lidos" quiet disabled={busy} onPress={()=>run(async()=>{await invoke('read');await changed();})}/>}
     {!announcements.some(a=>a.campaign_id===selected) && <Card><Text style={s.muted}>O mestre ainda não publicou avisos.</Text></Card>}
     {announcements.filter(a=>a.campaign_id===selected).map(a=><Card key={a.id}>{unread.some(n=>n.id===a.id) && <Text style={s.kicker}>NOVO AVISO</Text>}<Text style={s.heading}>{a.title}</Text>{a.session_at && <Text style={{color:colors.accent,fontFamily:'DeckSans'}}>Próxima sessão: {new Date(a.session_at).toLocaleString('pt-BR')}</Text>}<Text style={s.text}>{a.body}</Text><Text style={s.muted}>{new Date(a.created_at).toLocaleString('pt-BR')}</Text>{gm && <Button title="Excluir aviso" quiet danger disabled={busy} onPress={()=>confirm('Excluir este aviso?',()=>invoke('announcement_delete',{id:a.id}))}/>}</Card>)}
    </>}
    {section==='documents' && <>
     <Text style={s.heading}>Documentos da aventura</Text><Text style={s.muted}>Todos da mesa podem visualizar. O dono indica quem possui o documento dentro do jogo.</Text>
     {loading && <Text style={s.muted}>Atualizando documentos…</Text>}
     {gm && <Button title="+ Temporada" quiet disabled={busy} onPress={()=>open({kind:'season',title:''})}/>}
     {!content.seasons.length && !loading && <Card><Text style={s.muted}>As temporadas e seus episódios aparecerão aqui.</Text></Card>}
     {choices(content.seasons.map(v=>({id:v.id,name:v.title})),season,id=>{setSeason(id);setEpisode(null);})}
     {!!season && content.seasons.some(v=>v.id===season) && <>
      {gm && <View style={{gap:8}}><Button title="Editar temporada" quiet disabled={busy} onPress={()=>open({kind:'season',...content.seasons.find(v=>v.id===season)})}/><Button title="Excluir temporada" danger quiet disabled={busy} onPress={()=>confirm('Excluir temporada vazia?',()=>invoke('season_delete',{id:season}))}/><Button title="+ Episódio" quiet disabled={busy} onPress={()=>open({kind:'episode',title:''})}/></View>}
      {choices(content.episodes.filter(v=>v.season_id===season).map(v=>({id:v.id,name:v.title})),episode,setEpisode)}
      {!content.episodes.some(v=>v.season_id===season) && <Text style={s.muted}>Nenhum episódio nesta temporada.</Text>}
     </>}
     {!!episode && content.episodes.some(v=>v.id===episode && v.season_id===season) && <>
      {gm && <><Button title="Editar episódio" quiet disabled={busy} onPress={()=>open({kind:'episode',...content.episodes.find(v=>v.id===episode)})}/><Button title="Excluir episódio" quiet danger disabled={busy} onPress={()=>confirm('Excluir episódio vazio?',()=>invoke('episode_delete',{id:episode}))}/><Button title="Enviar documento" icon="cloud-upload-outline" disabled={busy} onPress={()=>open({kind:'document',title:'',assignee_id:null,asset:null})}/></>}
      {!content.documents.some(v=>v.episode_id===episode) && <Text style={s.muted}>Nenhum documento neste episódio.</Text>}
      {content.documents.filter(v=>v.episode_id===episode).map(d=><Card key={d.id}><Icon name={d.mime_type==='audio/mpeg' ? 'musical-notes-outline' : d.mime_type==='image/png' ? 'image-outline' : 'document-text-outline'} size={26}/><Text style={s.heading}>{d.title}</Text><Text style={s.muted}>{d.filename} · {(d.byte_size/1024/1024).toFixed(1)} MB</Text><Text style={s.muted}>Dono no jogo: {party.find(m=>m.user_id===d.assignee_id)?.display_name || 'Sem dono'}</Text>
       {d.ready ? <Button title={d.mime_type==='audio/mpeg' ? 'Ouvir MP3' : 'Visualizar'} disabled={busy} onPress={()=>run(()=>viewDocument(d))}/> : <><Text style={{color:colors.red}}>Envio pendente. Publique se o arquivo já foi enviado, ou exclua e tente novamente.</Text><Button title="Publicar envio" quiet disabled={busy} onPress={()=>run(async()=>{await invoke('document_ready',{id:d.id});await changed();})}/></>}
       {gm && <><Button title="Editar título / dono" quiet disabled={busy} onPress={()=>open({kind:'document',...d})}/><Button title="Excluir documento" quiet danger disabled={busy} onPress={()=>confirm('Excluir documento e arquivo?',()=>api.removeDocument(d))}/></>}
      </Card>)}
     </>}
    </>}
    {section==='party' && <>
     <Text style={s.heading}>Pessoas da mesa</Text><View style={{gap:10}}>{party.map(m=><CampaignPlayerCard key={m.user_id} member={m} api={api} isGM={m.user_id===campaign.owner_id} isSelf={m.user_id===owner} canRemove={gm && m.user_id!==owner} disabled={busy} onRemove={()=>confirm('Remover jogador da campanha?',()=>invoke('kick',{user_id:m.user_id}))}/>)}</View>
     {gm ? <><Button title="Código de convite" icon="share-outline" disabled={busy} onPress={()=>run(()=>invite())}/><Button title="Editar campanha" quiet disabled={busy} onPress={()=>open({kind:'campaign',...campaign})}/><Button title="Excluir campanha" danger quiet disabled={busy} onPress={()=>confirm('Excluir campanha? Remova os documentos antes.',()=>invoke('delete'))}/></> : <Button title="Sair da campanha" danger quiet disabled={busy} onPress={()=>confirm('Sair desta campanha?',()=>invoke('leave'))}/>}
    </>}
   </>}
  </>}
  {!!draft && <Editor visible title={draft.kind==='confirm' ? draft.title : ({create:'Nova campanha',join:'Entrar na campanha',campaign:'Editar campanha',season:'Temporada',episode:'Episódio',document:'Documento',announcement:'Aviso da mesa',invite:'Convide sua mesa'})[draft.kind]} onClose={()=>{if(!busy)setDraft(null);}}>
   {!!error && <Text accessibilityRole="alert" style={{color:colors.red}}>{error}</Text>}
   {['create','campaign'].includes(draft.kind) && <><Field label="Nome da campanha" maxLength={80} value={draft.name} onChangeText={v=>field('name',v)} editable={!busy}/><Field label="Descrição" multiline maxLength={2000} value={draft.description} onChangeText={v=>field('description',v)} editable={!busy}/></>}
   {draft.kind==='join' && <>
    <Field label="Código de convite" autoCapitalize="none" autoCorrect={false} maxLength={32} value={draft.code} onChangeText={v=>field('code',v)} editable={!busy}/>
    {draft.scanning ? <InviteScanner onCancel={()=>field('scanning',false)} onCode={code=>setDraft(current=>({...current,code,scanning:false}))}/> :
     <Button title="Escanear QR Code" icon="qr-code-outline" quiet disabled={busy} onPress={()=>field('scanning',true)}/>}
   </>}
   {['season','episode','document','announcement'].includes(draft.kind) && <Field label="Título" maxLength={draft.kind==='season' || draft.kind==='episode' ? 100 : 120} value={draft.title} onChangeText={v=>field('title',v)} editable={!busy}/>}
   {draft.kind==='document' && <>
    {<><Button title={draft.asset?.name || (draft.id ? 'Substituir arquivo (opcional)' : 'Selecionar MP3, PNG ou PDF')} quiet disabled={busy} onPress={()=>run(pick)}/><Text style={s.muted}>Até 25 MB por arquivo. Ao substituir, o arquivo anterior é removido depois que o novo é enviado.</Text></>}
    <Text style={s.label}>Dono dentro do jogo</Text>{choices([{id:null,name:'Sem dono'},...party.map(m=>({id:m.user_id,name:m.display_name}))],draft.assignee_id,id=>field('assignee_id',id))}
   </>}
   {draft.kind==='announcement' && <><Field label="Mensagem" multiline maxLength={4000} value={draft.body} onChangeText={v=>field('body',v)} editable={!busy}/><Field label="Próxima sessão (opcional)" placeholder="DD/MM/AAAA HH:MM" maxLength={16} value={draft.date} onChangeText={v=>field('date',v)} editable={!busy}/><Text style={s.muted}>Informe no seu horário local. Cada jogador verá a data no fuso do próprio aparelho.</Text></>}
   {draft.kind==='confirm' && <><Text style={s.muted}>Esta ação é permanente. Digite EXCLUIR para confirmar.</Text><Field label="Confirmação" value={draft.confirmation} onChangeText={v=>field('confirmation',v)} editable={!busy}/></>}
   {draft.kind==='invite' ? <><Text style={s.muted}>Quem tiver este código poderá entrar. Compartilhe somente com sua mesa.</Text><Text selectable style={s.text}>{draft.code}</Text>
    <Button title={draft.showQR ? 'Ocultar QR Code' : 'Mostrar QR Code'} icon="qr-code-outline" quiet disabled={busy} onPress={()=>field('showQR',!draft.showQR)}/>
    {draft.showQR && <>
     <View accessible accessibilityRole="image" accessibilityLabel="QR Code do convite" style={{alignSelf:'center'}}>
      <QRCode value={draft.code} size={160} quietZone={20} color="#000000" backgroundColor="#ffffff"/>
     </View>
     <Text style={s.muted}>No RPG Deck, abra Campanhas, selecione Entrar com convite e escaneie o QR Code.</Text>
    </>}
    <Button title="Compartilhar convite" disabled={busy} onPress={()=>run(()=>Share.share({message:`Junte-se à campanha ${campaign.name} no RPG Deck! Código: ${draft.code}`}))}/><Button title="Gerar novo código" quiet disabled={busy} onPress={()=>run(()=>invite(true))}/><Text style={s.muted}>Gerar outro código invalida o convite anterior.</Text></> : <Button title={busy ? 'Aguarde…' : draft.kind==='confirm' ? 'Confirmar exclusão / saída' : draft.kind==='join' ? 'Entrar na campanha' : 'Salvar'} danger={draft.kind==='confirm'} disabled={busy || (draft.kind==='join' && (draft.scanning || !draft.code.trim()))} onPress={()=>run(save)}/>}
  </Editor>}
  {!!image && <Editor visible title={image.title} onClose={()=>setImage(null)}><Image source={{uri:image.url}} accessibilityLabel={image.title} resizeMode="contain" style={{width:'100%',height:420}} onError={()=>setError('Não foi possível abrir a imagem. Feche e tente novamente.')}/></Editor>}
 </Page>;
}

