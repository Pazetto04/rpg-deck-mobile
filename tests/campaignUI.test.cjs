const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const React=require('react'),Renderer=require('react-test-renderer');
const {transformSync}=require('@babel/core'),load=require('./helpers/loadLib.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function component(file,mocks){
 const code=transformSync(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 const mod={exports:{}};new Function('require','module','exports',code)(name=>name in mocks ? mocks[name] : require(name),mod,mod.exports);return mod.exports;
}
async function checked(work){
 const original=console.error,errors=[];console.error=(...args)=>{if(!String(args[0]).startsWith('react-test-renderer is deprecated'))errors.push(args.map(String).join(' '));};
 try{await work();assert.deepEqual(errors,[]);}finally{console.error=original;}
}
test('campaign UI supports GM seasons, episodes, uploads and in-game ownership; players get read-only controls',async()=>checked(async()=>{
 const lib=await load('campaigns'),calls=[];
 let tree,owner='gm',cloud;
 const content={seasons:[],episodes:[],documents:[]};
 const api={details:async()=>({...content,seasons:[...content.seasons],episodes:[...content.episodes],documents:[...content.documents]}),
 action:async(type,payload)=>{
  calls.push([type,payload]);
  if(type==='season_save')content.seasons.push({id:'s1',campaign_id:'c',title:payload.title});
  if(type==='episode_save')content.episodes.push({id:'e1',campaign_id:'c',season_id:'s1',title:payload.title});
  if(type==='document_save')content.documents=content.documents.map(d=>({...d,title:payload.title,assignee_id:payload.assignee_id}));
  return {id:'item'};
 },upload:async(campaign,episode,asset,title,assignee)=>{
  calls.push(['upload',{campaign,episode,title,assignee}]);content.documents.push({id:'d1',campaign_id:'c',episode_id:'e1',title,assignee_id:assignee,filename:'clue.pdf',mime_type:'application/pdf',byte_size:8,ready:true});
 }};
 cloud={owner,api,campaigns:[{id:'c',owner_id:'gm',name:'The Table'}],members:[{campaign_id:'c',user_id:'gm',display_name:'Mestre'},{campaign_id:'c',user_id:'player',display_name:'Alice'}],announcements:[],unread:[],refresh:async()=>{},loading:false,error:''};
 const {default:Screen}=component('app/(tabs)/campaigns.js',{
  react:React,'react-native':{Text:'text',View:'view',Image:'image',Platform:{OS:'ios'},Share:{}},
  'expo-document-picker':{getDocumentAsync:async()=>({canceled:false,assets:[{name:'clue.pdf',size:8,uri:'file://fake'}]})},
  'expo-router':{router:{push(){}}},
  '../../components/ui':{Page:'page',Button:'button',Card:'card',Editor:'editor',Field:'field'},
  '../../components/CampaignPlayerCard':{CampaignPlayerCard:'player-card'},
  '../../components/Icon':{Icon:()=>null},
  '../../state/ThemeProvider':{useTheme:()=>({s:{},colors:{accent:'#abc',red:'#f00'}})},
  '../../state/AuthProvider':{useAuth:()=>({account:{id:owner,displayName:'Alice'}})},
  '../../state/CampaignProvider':{useCampaigns:()=>({...cloud,owner})},
  '../../lib/campaigns':lib,'../../lib/campaignFiles':{readCampaignFile:async()=>new ArrayBuffer(8),openCampaignFile:async()=>{}},
 });
 const screen=()=>React.createElement(Screen);
 const click=async title=>Renderer.act(async()=>{const node=tree.root.findAllByType('button').find(n=>n.props.title===title);assert.ok(node,'Missing '+title);await node.props.onPress();});
 const input=async(label,value)=>Renderer.act(async()=>{tree.root.findAllByType('field').find(n=>n.props.label===label).props.onChangeText(value);});
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen());});
  await click('Abrir campanha');await click('Documentos');await click('+ Temporada');await input('Título','Temporada 1');await click('Salvar');
  await click('Temporada 1');await click('+ Episódio');await input('Título','Episódio 1');await click('Salvar');
  await click('Episódio 1');await click('Enviar documento');await input('Título','Pista');
  await click('Selecionar MP3, PNG ou PDF');await click('Alice');await click('Salvar');
  assert.deepEqual(calls.find(x=>x[0]==='upload')[1],{campaign:'c',episode:'e1',title:'Pista',assignee:'player'});
  await click('Editar título / dono');await input('Título','Carta');await click('Sem dono');await click('Salvar');
  assert.equal(calls.find(x=>x[0]==='document_save')[1].assignee_id,null);
  await Renderer.act(async()=>{owner='player';tree.update(screen());});
  await click('Abrir campanha');await click('Documentos');await click('Temporada 1');await click('Episódio 1');
  const titles=tree.root.findAllByType('button').map(n=>n.props.title);
  assert.ok(titles.includes('Visualizar'));assert.equal(titles.includes('Enviar documento'),false);assert.equal(titles.includes('Excluir documento'),false);assert.equal(titles.includes('Editar título / dono'),false);
  await click('Avisos');assert.equal(tree.root.findAllByType('button').some(n=>n.props.title==='Novo aviso / próxima sessão'),false);
  await Renderer.act(async()=>{owner=null;tree.update(screen());});
  assert.ok(tree.root.findAllByType('button').some(n=>n.props.title==='Entrar na minha conta'));
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
}));
test('campaign polling joins pending refreshes, isolates accounts and keeps navigation mounted',async()=>checked(async()=>{
 const Context=React.createContext(null),pending=new Map();
 const {unreadAnnouncements}=await load('campaigns');
 let apiValue,tree,mounts=0,unmounts=0,auth={account:{id:'a'},session:{user:{id:'a'}}};
 const {CampaignProvider,useCampaigns}=component('state/CampaignProvider.js',{
  react:React,'react-native':{AppState:{currentState:'active',addEventListener:()=>({remove(){}})}},
  './AuthProvider':{useAuth:()=>React.useContext(Context)},
  '../lib/supabase':{supabase:{}},
  '../lib/campaigns':{unreadAnnouncements,createCampaignAPI:(_,owner)=>({list:()=>new Promise(resolve=>pending.set(owner,resolve))})},
 });
 function Navigator(){apiValue=useCampaigns();React.useEffect(()=>{mounts++;return()=>{unmounts++;};},[]);return React.createElement('navigator');}
 const screen=()=>React.createElement(Context.Provider,{value:auth},React.createElement(CampaignProvider,null,React.createElement(Navigator)));
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen());});
  let first,second;await Renderer.act(async()=>{first=apiValue.refresh();second=apiValue.refresh();});assert.equal(first,second);
  await Renderer.act(async()=>{auth={account:{id:'b'},session:{user:{id:'b'}}};tree.update(screen());});
  await Renderer.act(async()=>pending.get('a')({campaigns:[{id:'private-a'}],members:[],announcements:[]}));
  assert.deepEqual(apiValue.campaigns,[]);
  await Renderer.act(async()=>pending.get('b')({campaigns:[{id:'campaign-b'}],members:[{campaign_id:'campaign-b',user_id:'b',last_read_at:'-infinity'}],announcements:[{id:'notice',campaign_id:'campaign-b',created_at:new Date().toISOString()}]}));
  assert.deepEqual(apiValue.campaigns,[{id:'campaign-b'}]);assert.equal(apiValue.unread.length,1);assert.equal(mounts,1);assert.equal(unmounts,0);
  let poll,fresh;
  await Renderer.act(async()=>{poll=apiValue.refresh();fresh=apiValue.refresh({fresh:true});});
  const oldResolve=pending.get('b');
  await Renderer.act(async()=>oldResolve({campaigns:[{id:'old-snapshot'}],members:[],announcements:[]}));
  assert.notEqual(pending.get('b'),oldResolve,'An edit must fetch again after an older in-flight poll');
  await Renderer.act(async()=>{pending.get('b')({campaigns:[{id:'new-snapshot'}],members:[],announcements:[]});await fresh;await poll;});
  assert.equal(apiValue.campaigns[0].id,'new-snapshot');
  await Renderer.act(async()=>{auth={};tree.update(screen());});assert.deepEqual(apiValue.campaigns,[]);assert.equal(apiValue.unread.length,0);assert.equal(mounts,1);
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
}));

