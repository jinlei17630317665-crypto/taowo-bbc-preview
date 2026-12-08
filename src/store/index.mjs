import {createStore} from './core.mjs';
import {createState,migrateState} from '../seed/state.mjs';
import {apply} from '../domain/index.mjs';

export const stateKey='taowo-bbc-preview-state-v1';
const memory=new Map();
const storage=typeof localStorage==='undefined'
  ? {getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)}
  : localStorage;
const locks=globalThis.navigator?.locks;
const store=createStore({
  key:stateKey,storage,seed:createState,execute:apply,migrate:migrateState,
  serialize:locks ? action=>locks.request(stateKey,action) : async action=>action()
});

if(typeof window!=='undefined')window.addEventListener('storage',event=>{
  if(event.storageArea===storage&&(event.key===stateKey||event.key===null))store.refresh();
});
export const {getState,subscribe,dispatch,reset,setFlags}=store;

