import {getState} from '../store/index.mjs';

const sessionKey='taowo-bbc-preview-session-v1';
const adminRoles=['platform','merchant','shop'];
const password='BbcPreview2026!';
const authenticated=new WeakSet();
export const roleLinks={
  platform:'admin.html?role=platform',merchant:'admin.html?role=merchant',
  shop:'admin.html?role=shop',pc:'store-pc.html',h5:'store-h5.html'
};
export const roleNames={
  platform:'平台管理端',merchant:'商家管理端',shop:'入驻门店端',
  pc:'PC 买家商城',h5:'H5 买家商城'
};
export const guest={role:'guest',id:'guest'};

const accountAliases={
  platform:['taowo.platform','10000000018'],
  merchant:['taowo.merchant','10000000017'],
  shop:['taowo.shop','10000000001']
};
function read() {
  try {return JSON.parse(globalThis.sessionStorage.getItem(sessionKey))||{};}
  catch {return {};}
}
function persist(value) {
  globalThis.sessionStorage.setItem(sessionKey,JSON.stringify(value));
}
function recognizedRole(value) {
  if(value==='shopadmin')return 'shop';
  return adminRoles.includes(value)?value:null;
}
export function adminRoleFor(search) {
  return recognizedRole(new URLSearchParams(search).get('role'))??'platform';
}
export function adminLoginLink(role,next='') {
  return 'login.html?role='+encodeURIComponent(role)+(next?'&next='+encodeURIComponent(next):'');
}
export function adminLoginDestination(role,next,page=globalThis.location?.href) {
  const fallback=roleLinks[role];
  if(!next||!page||/^[\s/]*\/\/|[\\\r\n\t]/.test(next))return fallback;
  try {
    const admin=new URL('admin.html',page);
    const target=new URL(next,page);
    const adminPaths=[admin.pathname,new URL('admin',page).pathname];
    if(target.origin!==admin.origin||!adminPaths.includes(target.pathname)||target.username||target.password)return fallback;
    const roles=target.searchParams.getAll('role');
    if(roles.length>1||(roles.length?recognizedRole(roles[0]):'platform')!==role)return fallback;
    return target.pathname+target.search;
  } catch {return fallback;}
}
const enabled=record=>record.active!==false&&!['停用','已停用','已禁用'].includes(record.status);

function shopActor(shopId,state=getState()) {
  const shop=state.shops.find(record=>record.id===shopId&&enabled(record));
  if(!shop)return null;
  return {role:'shop',id:'shop-'+shop.id,shopId:shop.id,merchantId:shop.merchantId,name:shop.name};
}
function merchantActor(merchantId,state=getState()) {
  const merchant=state.merchants.find(record=>record.id===merchantId&&enabled(record));
  if(!merchant)return null;
  return {role:'merchant',id:'merchant-'+merchant.id,merchantId:merchant.id,name:merchant.name};
}
export function resolveLogin(state,role,account) {
  if(Object.hasOwn(accountAliases,role)&&accountAliases[role].includes(account)){
    if(role==='shop')return shopActor('flagship',state);
    if(role==='merchant')return merchantActor('huadong',state);
    return {role:'platform',id:'platform-taowo',name:'平台运营'};
  }
  if(role==='merchant'){
    const merchant=state.merchants.find(item=>item.account===account);
    return merchant ? merchantActor(merchant.id,state) : null;
  }
  if(role==='shop'){
    const shop=state.shops.find(item=>item.account===account);
    if(shop)return shopActor(shop.id,state);
    const staff=(state.staff??[]).find(item=>item.account===account&&enabled(item));
    const owner=staff&&shopActor(staff.shopId,state);
    if(owner)return {...owner,id:staff.id,name:staff.name,position:staff.role};
  }
  return null;
}
export function authenticateAdmin(role,account,secret,position) {
  if(secret!==password||!adminRoles.includes(role))return null;
  const actor=resolveLogin(getState(),role,String(account??'').trim());
  if(!actor)return null;
  if(role==='platform')actor.position=['admin','ops','finance'].includes(position)?position:'admin';
  authenticated.add(actor);
  return Object.freeze(actor);
}
export function authenticateBuyer(account,secret) {
  if(secret!==password)return null;
  const value=String(account??'').trim();
  if(!value)return null;
  const record=getState().members.find(member=>enabled(member)&&(member.phone===value||member.id===value));
  if(!record)return null;
  const actor={role:'buyer',id:record.id,name:record.name};
  authenticated.add(actor);
  return Object.freeze(actor);
}
export function getActor(role=adminRoleFor(globalThis.location?.search)) {
  const key=role==='guest'?'buyer':role;
  const saved=read()[key];
  if(key==='buyer'){
    const member=saved?.role==='buyer'&&getState().members.find(item=>item.id===saved.id&&enabled(item));
    return member?{role:'buyer',id:member.id,name:member.name}:{...guest};
  }
  if(!saved||saved.role!==key||!adminRoles.includes(key))return null;
  if(key==='shop'){
    const state=getState();
    const owner=shopActor(saved.shopId,state);
    if(!owner||saved.id===owner.id)return owner;
    const staff=state.staff?.find(item=>item.id===saved.id&&item.shopId===owner.shopId&&enabled(item));
    return staff?{...owner,id:staff.id,name:staff.name,position:staff.role}:null;
  }
  if(key==='merchant')return merchantActor(saved.merchantId);
  return saved.id==='platform-taowo'?saved:null;
}
export function setActor(actor) {
  if(!authenticated.has(actor))throw new Error('请先验证账号与密码。');
  const data=read();
  data[actor.role]={...actor};
  persist(data);
  authenticated.delete(actor);
  globalThis.window?.dispatchEvent(new CustomEvent('taowo:identity',{detail:{...actor}}));
}
export function clearActor(role) {
  const data=read();
  delete data[role];
  persist(data);
  globalThis.window?.dispatchEvent(new CustomEvent('taowo:identity',{detail:getActor(role)}));
}

