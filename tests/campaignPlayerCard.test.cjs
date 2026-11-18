const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const React=require('react'),Renderer=require('react-test-renderer');
const {transformSync}=require('@babel/core');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
test('player cards load the correct thumbnail, discard stale results and fall back after failures',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../src/components/CampaignPlayerCard.js'),'utf8');
 const code=transformSync(source,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 const mocks={react:React,'react-native':{View:'view',Text:'text',Pressable:'button'},'../state/ThemeProvider':{useTheme:()=>({colors:{border:'#333',panel:'#111'},s:{}})},'./Motion':{MotionView:'view'},'./UserAvatar':{UserAvatar:'avatar'},'./Icon':{Icon:()=>null}};
 const mod={exports:{}};new Function('require','module','exports',code)(name=>mocks[name],mod,mod.exports);
 const pending=new Map(),api={memberPhoto:path=>new Promise((resolve,reject)=>pending.set(path,{resolve,reject}))};
 let tree,member={user_id:'a',display_name:'Alice',avatar_path:'first'};
 const original=console.error,errors=[];
 console.error=(...args)=>{if(!String(args[0]).startsWith('react-test-renderer is deprecated'))errors.push(args.map(String).join(' '));};
 const screen=(props={})=>React.createElement(mod.exports.CampaignPlayerCard,{member,api,isGM:true,isSelf:true,...props});
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen());});
  assert.equal(tree.root.findByType('avatar').props.uri,null);
  assert.ok(tree.root.findAllByType('text').some(n=>n.children.includes('Alice')));
  assert.ok(tree.root.findAllByType('text').some(n=>n.children.includes('Mestre · Você')));
  await Renderer.act(async()=>{member={...member,avatar_path:'second'};tree.update(screen());});
  await Renderer.act(async()=>pending.get('first').resolve('old-photo'));
  assert.equal(tree.root.findByType('avatar').props.uri,null);
  await Renderer.act(async()=>pending.get('second').resolve('new-photo'));
  assert.equal(tree.root.findByType('avatar').props.uri,'new-photo');
  await Renderer.act(async()=>{member={...member,avatar_path:null};tree.update(screen());});
  assert.equal(tree.root.findByType('avatar').props.uri,null);
  await Renderer.act(async()=>{member={...member,avatar_path:'broken'};tree.update(screen());});
  await Renderer.act(async()=>pending.get('broken').reject(Error('Offline')));
  assert.equal(tree.root.findByType('avatar').props.uri,null);
  assert.equal(tree.root.findAllByType('button').length,0);
  let removed=false;
  await Renderer.act(async()=>tree.update(screen({canRemove:true,onRemove:()=>{removed=true;}})));
  await Renderer.act(async()=>tree.root.findByType('button').props.onPress());
  assert.equal(removed,true);
  assert.deepEqual(errors,[]);
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());console.error=original;}
});

