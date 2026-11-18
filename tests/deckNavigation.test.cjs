const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),React=require('react'),Renderer=require('react-test-renderer');
const {transformSync}=require('@babel/core');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function component(file,mocks){
 const code=transformSync(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 const mod={exports:{}};new Function('require','module','exports',code)(name=>name in mocks?mocks[name]:require(name),mod,mod.exports);return mod.exports;
}
async function checked(work){
 const original=console.error,errors=[];console.error=(...args)=>{if(!String(args[0]).startsWith('react-test-renderer is deprecated'))errors.push(args.map(String).join(' '));};
 try{await work();assert.deepEqual(errors,[]);}finally{console.error=original;}
}
const theme={useTheme:()=>({colors:{accent:'#dbb',text:'#eee',bg:'#111',panel:'#222',border:'#333',onAccent:'#111'},s:{}})};
test('D20 menu uses SDK 58 tab events, preserves selected pages, and supports prevented navigation and dismissal',async()=>checked(async()=>{
 let reduced=false;
 const {DeckNavigation}=component('components/DeckNavigation.js',{
  './Motion':{MotionPressable:'button',MotionView:'view',MotionSheet:'safe',DockMotionSheet:'safe',MotionBackdrop:'view'},'../state/MotionProvider':{useMotion:()=>({reduceMotion:reduced})},
  react:React,'react-native':{Modal:'modal',Pressable:'button',ScrollView:'scroll',Text:'text',View:'view'},
  'react-native-safe-area-context':{SafeAreaView:'safe'},'react-native-svg':{__esModule:true,default:'svg',Path:'path'},
  '../state/DockGlassProvider':{useDockGlass:()=>({targets:{},setPadding:()=>{}})},
  './DockGlassBackdrop':{DockGlassBackdrop:()=>null,glassTint:color=>color},
  '../state/ThemeProvider':theme,'./Icon':{Icon:'icon'},'./controls':{IconButton:({label,onPress})=>React.createElement('button',{accessibilityLabel:label,onPress})},
 });
 let tree,prevent=false;const calls=[];
 const routes=['index','dice','notes','campaigns','options'].map(name=>({key:name+'-key',name}));
 let state={routes,index:0};
 const descriptors=Object.fromEntries(routes.map((r,i)=>[r.key,{options:{title:['Ficha','Dados','Cadernos','Campanhas','Opções'][i],tabBarBadge:r.name==='campaigns'?3:undefined}}]));
 const props=()=>({state,descriptors,insets:{bottom:34,left:0,right:0},emitter:{emit:event=>{calls.push(event);return {defaultPrevented:prevent};}},navigateToTab:key=>calls.push(['navigate',key])});
 const screen=()=>React.createElement(DeckNavigation,props());
 const press=async label=>Renderer.act(async()=>tree.root.findAllByType('button').find(n=>n.props.accessibilityLabel===label).props.onPress());
 const finish=async()=>Renderer.act(async()=>tree.root.findByType('safe').props.onHidden());
 const open=async()=>Renderer.act(async()=>tree.root.findAllByType('button').find(n=>n.props.accessibilityLabel?.startsWith('Abrir navegação')).props.onPress());
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen());});
  assert.equal(tree.root.findByType('modal').props.visible,false);
  await open();assert.equal(tree.root.findByType('modal').props.visible,true);
  assert.equal(tree.root.findAllByType('button').find(n=>n.props.accessibilityLabel==='Ir para Ficha').props.accessibilityState.selected,true);
  await press('Ir para Dados');assert.deepEqual(calls.slice(-2),[{type:'tabPress',target:'dice-key',canPreventDefault:true},['navigate','dice-key']]);
  assert.equal(tree.root.findByType('modal').props.visible,true,'The modal must remain mounted until slide-down completes');
  const count=calls.length;await press('Ir para Cadernos');assert.equal(calls.length,count,'Ignore repeated choices while closing');
  await finish();assert.equal(tree.root.findByType('modal').props.visible,false);
  await open();await press('Ir para Ficha');assert.equal(calls.at(-1).type,'tabPress','Selecting the active route emits its event but does not recreate the route');await finish();
  prevent=true;await open();await press('Ir para Cadernos');assert.equal(calls.at(-1).type,'tabPress');await finish();prevent=false;
  await open();await Renderer.act(async()=>tree.root.findByType('modal').props.onRequestClose());assert.equal(tree.root.findByType('modal').props.visible,true);await finish();assert.equal(tree.root.findByType('modal').props.visible,false);
  await open();await press('Fechar navegação');assert.equal(tree.root.findByType('modal').props.visible,true);await finish();assert.equal(tree.root.findByType('modal').props.visible,false);
  await open();await Renderer.act(async()=>{state={...state,index:4};tree.update(screen());});assert.equal(tree.root.findByType('modal').props.visible,false,'External route changes dismiss a stale menu');
  await Renderer.act(async()=>{state={...state,index:0};tree.update(screen());});assert.equal(tree.root.findByType('modal').props.visible,false,'Returning to an old route must not resurrect its menu');
  reduced=true;await Renderer.act(async()=>tree.update(screen()));await open();await press('Fechar navegação');assert.equal(tree.root.findByType('modal').props.visible,false,'Reduced motion dismisses immediately');
  for(let i=0;i<40;i++)await Renderer.act(async()=>tree.update(screen()));
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
}));
test('editor close icons use X for top-level windows and arrows for nested/crop views, with busy guards',async()=>checked(async()=>{
 const reduced=false;
 const {Editor}=component('components/controls.js',{
  './Motion':{MotionPressable:'button',MotionView:'view',MotionSheet:'safe',DockMotionSheet:'safe',MotionBackdrop:'view'},'../state/MotionProvider':{useMotion:()=>({reduceMotion:reduced})},
  react:React,'react-native':{Modal:'modal',Pressable:'button',ScrollView:'scroll',Text:'text',TextInput:'input',View:'view',KeyboardAvoidingView:'keyboard',Platform:{OS:'ios'}},
  'react-native-safe-area-context':{SafeAreaView:'safe'},'../state/ThemeProvider':theme,
  './Icon':{Icon:'icon'},'./SurfaceBackdrop':{SurfaceBackdrop:()=>null},
 });
 let tree,closed=0,backed=0;
 const onClose=()=>{closed++;},onBack=()=>{backed++;};
 const screen=props=>React.createElement(Editor,{title:'Perfil',visible:true,onClose,...props},React.createElement('content'));
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen({}));});
  assert.equal(tree.root.findByType('icon').props.name,'close-outline');
  await Renderer.act(async()=>tree.root.findByType('button').props.onPress());assert.equal(closed,1);
  await Renderer.act(async()=>tree.update(screen({onBack})));
  assert.equal(tree.root.findByType('icon').props.name,'arrow-back-outline');
  await Renderer.act(async()=>tree.root.findByType('modal').props.onRequestClose());assert.equal(backed,1);assert.equal(closed,1);
  await Renderer.act(async()=>tree.update(screen({onBack,closeDisabled:true})));
  await Renderer.act(async()=>tree.root.findByType('modal').props.onRequestClose());assert.equal(backed,1);assert.equal(tree.root.findByType('button').props.disabled,true);
  await Renderer.act(async()=>tree.update(screen({overlay:React.createElement('crop')})));
  assert.ok(tree.root.findAllByType('button').some(n=>n.props.accessibilityLabel==='Cancelar recorte'));
  assert.ok(tree.root.findAllByType('icon').some(n=>n.props.name==='arrow-back-outline'));
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
}));

