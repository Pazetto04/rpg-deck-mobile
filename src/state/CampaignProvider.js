import React,{createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,useCallback,useState} from 'react';
import {AppState} from 'react-native';
import {useAuth} from './AuthProvider';
import {supabase} from '../lib/supabase';
import {createCampaignAPI,unreadAnnouncements} from '../lib/campaigns';
const Context=createContext(null);
const empty={campaigns:[],members:[],announcements:[]};
export function CampaignProvider({children}) {
 const auth=useAuth();
 const owner=auth.account?.id===auth.session?.user?.id && !auth.signingOut ? auth.account?.id : null;
 const [snapshot,setSnapshot]=useState({owner:null,data:empty,error:'',loading:false});
 const scope=useRef(owner),alive=useRef(true),pending=useRef(null);
 useLayoutEffect(()=>{scope.current=owner;alive.current=true;return ()=>{alive.current=false;};},[owner]);
 const api=useMemo(()=>createCampaignAPI(supabase,owner),[owner]);
 const fetchLatest=useCallback(()=>{
  if(!owner)return Promise.resolve();
  if(pending.current?.owner===owner)return pending.current.task;
  const valid=()=>alive.current && scope.current===owner;
  if(valid())setSnapshot(previous=>({...previous,owner,data:previous.owner===owner ? previous.data : empty,error:'',loading:true}));
  const entry={owner,task:null};
  entry.task=api.list().then(data=>{if(valid())setSnapshot({owner,data,error:'',loading:false});})
   .catch(e=>{if(valid())setSnapshot(previous=>({...previous,error:e.message,loading:false}));throw e;})
   .finally(()=>{if(pending.current===entry)pending.current=null;});
  pending.current=entry;return entry.task;
 },[api,owner]);
 const refresh=useCallback((options={fresh:false})=>{
  const previous=pending.current;
  if(options.fresh && previous?.owner===owner)return previous.task.catch(()=>{}).then(fetchLatest);
  return fetchLatest();
 },[fetchLatest,owner]);
 useEffect(()=>{

  const update=()=>{if(owner)void refresh().catch(()=>{});};
  update();
  const interval=setInterval(()=>{if(AppState.currentState==='active')update();},30000);
  const listener=AppState.addEventListener('change',state=>{if(state==='active')update();});
  return ()=>{clearInterval(interval);listener.remove();};
 },[refresh,owner]);
 // Never remount navigation on account changes, and never expose an old owner's snapshot.
 const current=snapshot.owner===owner ? snapshot : {data:empty,error:'',loading:false};
 return <Context.Provider value={{...current.data,owner,api,refresh,loading:current.loading,error:current.error,unread:unreadAnnouncements(current.data,owner)}}>{children}</Context.Provider>;
}
export const useCampaigns=()=>useContext(Context);

