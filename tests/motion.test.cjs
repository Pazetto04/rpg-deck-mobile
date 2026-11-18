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
test('motion preferences update live, ignore a stale initial query, and keep screen state mounted',async()=>checked(async()=>{
 let listener,resolve,value,tree,mounts=0,unmounts=0,removed=false;
 const {MotionProvider,useMotion}=component('state/MotionProvider.js',{
  react:React,'react-native':{AccessibilityInfo:{addEventListener:(_,fn)=>{listener=fn;return {remove:()=>{removed=true;}};},isReduceMotionEnabled:()=>new Promise(yes=>{resolve=yes;})}},
 });
 function Screen(){value=useMotion();React.useEffect(()=>{mounts++;return()=>{unmounts++;};},[]);return React.createElement('screen');}
 try{
  await Renderer.act(async()=>{tree=Renderer.create(React.createElement(MotionProvider,null,React.createElement(Screen)));});
  assert.equal(value.reduceMotion,true);
  await Renderer.act(async()=>listener(false));assert.equal(value.reduceMotion,false);
  await Renderer.act(async()=>resolve(true));assert.equal(value.reduceMotion,false,'An initial query cannot overwrite a newer preference event');
  await Renderer.act(async()=>listener(true));assert.equal(value.reduceMotion,true);assert.equal(mounts,1);assert.equal(unmounts,0);
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}assert.equal(removed,true);
}));
test('press feedback preserves callbacks and disables movement when Reduce Motion is enabled',async()=>checked(async()=>{
 const animations=[],builders=[];
 let reduced=false,tree,ins=0,outs=0,clicks=0;
 const builder=kind=>({duration(value){this.durationValue=value;return this;},easing(){return this;},delay(value){this.delayValue=value;return this;},reduceMotion(value){this.reduce=value;builders.push(this);return this;},kind});
 const {MotionPressable,MotionView,MotionSheet}=component('components/Motion.js',{
  react:React,'react-native':{Pressable:'button'},'react-native-safe-area-context':{SafeAreaView:'safe'},'react-native-worklets':{scheduleOnRN:fn=>fn()},
  '../state/MotionProvider':{useMotion:()=>({reduceMotion:reduced})},
  'react-native-reanimated':{__esModule:true,default:{View:'view',createAnimatedComponent:Component=>Component},
   Easing:{bezier:()=>({bezier:[0.22,1,0.36,1]})},ReduceMotion:{System:'system'},FadeIn:{duration:value=>builder('fade').duration(value)},FadeInUp:{duration:value=>builder('lift').duration(value)},FadeInDown:{duration:value=>builder('from-below').duration(value)},SlideInDown:{duration:value=>builder('slide-from-below').duration(value)},
   useSharedValue:initial=>React.useMemo(()=>{let value=initial;return {get:()=>value,set:next=>{value=next;}};},[]),
   useAnimatedStyle:fn=>fn(),withTiming:(value,config)=>{animations.push({value,...config});return value;},cancelAnimation:()=>{},
  },
 });
 const screen=()=>React.createElement(MotionPressable,{accessibilityLabel:'Action',onPress:()=>{clicks++;},onPressIn:()=>{ins++;},onPressOut:()=>{outs++;},style:({pressed})=>({opacity:pressed?0.5:1})},'Action');
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen());});
  await Renderer.act(async()=>tree.root.findByType('button').props.onPressIn({}));
  assert.equal(animations.at(-1).value,0.97);assert.equal(ins,1);
  await Renderer.act(async()=>{tree.root.findByType('button').props.onPressOut({});tree.root.findByType('button').props.onPress();});
  assert.equal(animations.at(-1).value,1);assert.equal(outs,1);assert.equal(clicks,1);
  await Renderer.act(async()=>{reduced=true;tree.update(screen());});
  const count=animations.length;await Renderer.act(async()=>tree.root.findByType('button').props.onPressIn({}));assert.equal(animations.length,count);
  await Renderer.act(async()=>tree.root.findByType('button').props.onPressOut({}));assert.equal(animations.at(-1).duration,0);
  await Renderer.act(async()=>tree.update(React.createElement(MotionView,{preset:'menu',delay:500},'Menu')));assert.equal(tree.root.findByType('view').props.entering,undefined);
  reduced=false;await Renderer.act(async()=>tree.update(React.createElement(MotionView,{preset:'menu',delay:500},'Menu')));
  assert.equal(builders.at(-1).delayValue,120);assert.equal(builders.at(-1).reduce,'system');
  assert.equal(builders.at(-1).kind,'from-below');
  await Renderer.act(async()=>tree.update(React.createElement(MotionSheet,{preset:'dock'},'Navigation')));
  assert.equal(builders.at(-1).kind,'slide-from-below');assert.equal(builders.at(-1).durationValue,260);
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
}));


test('downward dismissal waits for animation completion and translates the panel below its measured edge',async()=>checked(async()=>{
 let tree,hidden=0;
 const animations=[];
 const {DockMotionSheet}=component('components/Motion.js',{
  react:React,'react-native':{Pressable:'button',useWindowDimensions:()=>({height:844})},
  'react-native-safe-area-context':{SafeAreaView:'safe'},'react-native-worklets':{scheduleOnRN:fn=>fn()},
  '../state/MotionProvider':{useMotion:()=>({reduceMotion:false})},
  'react-native-reanimated':{__esModule:true,default:{View:'view',createAnimatedComponent:c=>c},
   Easing:{bezier:()=>({})},ReduceMotion:{System:'system'},
   useSharedValue:initial=>React.useMemo(()=>{let value=initial;return {get:()=>value,set:next=>{value=next;}};},[]),
   useAnimatedStyle:fn=>fn(),withTiming:(value,config,callback)=>{animations.push({value,config,callback});return value;},cancelAnimation:()=>{},
  },
 });
 const onHidden=()=>{hidden++;};
 const screen=open=>React.createElement(DockMotionSheet,{open,onHidden},'Menu');
 try{
  await Renderer.act(async()=>{tree=Renderer.create(screen(true));});
  assert.equal(animations.at(-1).value,1);assert.equal(animations.at(-1).config.duration,260);assert.equal(hidden,0);
  await Renderer.act(async()=>tree.root.findByType('safe').props.onLayout({nativeEvent:{layout:{height:400}}}));
  await Renderer.act(async()=>tree.update(screen(false)));
  const exit=animations.at(-1);assert.equal(exit.value,0);assert.equal(exit.config.duration,220);assert.equal(hidden,0);
  await Renderer.act(async()=>tree.update(screen(false)));
  assert.equal(tree.root.findByType('safe').props.style[1].transform[0].translateY,401,'Positive Y moves the sheet down past the divider');
  await Renderer.act(async()=>exit.callback(false));assert.equal(hidden,0,'Canceled animations cannot dismiss another open state');
  await Renderer.act(async()=>exit.callback(true));assert.equal(hidden,1);
 }finally{if(tree)await Renderer.act(async()=>tree.unmount());}
}));

