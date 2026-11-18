const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),React=require('react'),Renderer=require('react-test-renderer');
const {transformSync}=require('@babel/core');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function component(file,mocks){
 const code=transformSync(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 const mod={exports:{}};new Function('require','module','exports',code)(name=>mocks[name] || require(name),mod,mod.exports);return mod.exports;
}
async function checked(work){
 const original=console.error,errors=[];console.error=(...args)=>{if(!String(args[0]).startsWith('react-test-renderer is deprecated'))errors.push(args.map(String).join(' '));};
 try{await work();assert.deepEqual(errors,[]);}finally{console.error=original;}
}
test('dock selects native iOS glass only when both availability checks pass and respects Reduce Transparency',async()=>checked(async()=>{
 for(const [platform,api,available] of [['ios',true,true],['ios',false,true],['ios',true,false],['android',true,true],['web',true,true]]){
  let listener,calls=0,tree;
  const target={current:null};
  const {DockGlassBackdrop}=component('components/DockGlassBackdrop.js',{
   react:React,'react-native':{View:'view',Platform:{OS:platform},StyleSheet:{absoluteFill:{}},AccessibilityInfo:{isReduceTransparencyEnabled:async()=>false,addEventListener:(_,fn)=>{listener=fn;return {remove(){}};}}},
   'expo-blur':{BlurView:'blur'},'expo-glass-effect':{GlassView:'glass',isGlassEffectAPIAvailable:()=>{calls++;return api;},isLiquidGlassAvailable:()=>available},
   '../state/ThemeProvider':{useTheme:()=>({colors:{panel:'#111111',accent:'#aabbcc'},theme:{statusBar:'light'}})},
  });
  try{
   await Renderer.act(async()=>{tree=Renderer.create(React.createElement(DockGlassBackdrop,{target}));});
   const glass=platform==='ios' && api && available;
   assert.equal(tree.root.findAllByType('glass').length,glass?1:0);
   assert.equal(tree.root.findAllByType('blur').length,glass?0:1);
   if(platform!=='ios')assert.equal(calls,0,'Never call iOS APIs on another platform');
   if(!glass){const blur=tree.root.findByType('blur');assert.equal(blur.props.blurTarget,target);assert.equal(blur.props.blurMethod,'dimezisBlurViewSdk31Plus');}
   if(platform==='ios'){
    await Renderer.act(async()=>listener(true));assert.equal(tree.root.findAllByType('glass').length,0);assert.equal(tree.root.findAllByType('blur').length,0);
    await Renderer.act(async()=>listener(false));assert.equal(tree.root.findAllByType('glass').length,glass?1:0);
   }
  }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
 }
}));
test('Android scene capture registers independent targets and never remounts scene content on dock updates',async()=>checked(async()=>{
 const {DockGlassProvider,useDockGlass,renderGlassScene}=component('state/DockGlassProvider.js',{
  react:React,'react-native':{View:'view',Platform:{OS:'android'}},'expo-blur':{BlurTargetView:'target'},
 });
 let value,tree,mounts=0,unmounts=0;
 function Content(){React.useEffect(()=>{mounts++;return()=>{unmounts++;};},[]);return React.createElement('content');}
 function Probe(){value=useDockGlass();return null;}
 const routeA={key:'a'},routeB={key:'b'};
 const screen=(two=true)=>React.createElement(DockGlassProvider,null,React.createElement(Probe),React.createElement(React.Fragment,null,
  React.createElement(React.Fragment,{key:'a'},renderGlassScene({route:routeA,children:React.createElement(Content)})),
  two && React.createElement(React.Fragment,{key:'b'},renderGlassScene({route:routeB,children:React.createElement(Content)}))));
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen());});
  assert.deepEqual(Object.keys(value.targets).sort(),['a','b']);assert.notEqual(value.targets.a,value.targets.b);assert.equal(mounts,2);
  const targetA=value.targets.a;
  for(let i=0;i<40;i++)await Renderer.act(async()=>value.setPadding(102));
  assert.equal(mounts,2);assert.equal(unmounts,0);assert.equal(value.padding,102);
  await Renderer.act(async()=>tree.update(screen(false)));assert.deepEqual(Object.keys(value.targets),['a']);assert.equal(value.targets.a,targetA);assert.equal(unmounts,1);
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
}));

