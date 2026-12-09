import {adminLoginDestination,adminRoleFor,authenticateAdmin,setActor,resolveLogin} from './session.mjs?v=bbc-accounts1';
import {getState} from '../store/index.mjs';

const entries={
  platform:{name:'平台管理端',description:'面向平台运营、商品审核、全局财务结算与装修系统管理员'},
  merchant:{name:'商家管理端',description:'统一管理本商户的连锁门店、订单与分账结算'},
  shop:{name:'入驻门店端',description:'管理本店商品、订单发货、售后与营销活动'}
};
const find=id=>document.getElementById(id);
const tabs=[...document.querySelectorAll('.portal-tab')];
const form=find('loginForm');
const error=find('loginError');
const query=new URLSearchParams(location.search);
let role='platform';
function select(next,focus=false) {
  if(!Object.hasOwn(entries,next))return;
  role=next;
  const entry=entries[next];
  form.reset();
  error.hidden=true;
  find('loginTitle').textContent=entry.name+'登录';
  find('loginDesc').textContent=entry.description;
  find('shopField').hidden=role!=='shop';
  find('shopName').value='根据登录账号识别';
  tabs.forEach(tab=>{
    const active=tab.dataset.portal===role;
    tab.classList.toggle('active',active);
    tab.setAttribute('aria-selected',String(active));
    tab.setAttribute('role','tab');
    tab.tabIndex=active?0:-1;
    if(active&&focus)tab.focus();
  });
}

tabs.forEach((tab,index)=>{
  tab.onclick=()=>select(tab.dataset.portal);
  tab.onkeydown=event=>{
    const positions={ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1};
    const position=positions[event.key];
    if(typeof position==='number'){event.preventDefault();select(tabs[position].dataset.portal,true);}
  };
});
form.oninput=event=>{
  error.hidden=true;
  if(role==='shop'&&event.target.id==='account'){
    const state=getState();
    const actor=resolveLogin(state,role,event.target.value.trim());
    find('shopName').value=state.shops.find(shop=>shop.id===actor?.shopId)?.name??'根据登录账号识别';
  }
};
form.onsubmit=event=>{
  event.preventDefault();
  const actor=authenticateAdmin(role,find('account').value,find('password').value);
  if(!actor){
    error.textContent='账号或密码不匹配，请核对后重试。';
    error.hidden=false;
    return;
  }
  try {
    setActor(actor);
  } catch {
    error.textContent='无法保存登录状态，请允许网站使用浏览器存储后重试。';
    error.hidden=false;
    return;
  }
  location.replace(adminLoginDestination(role,query.get('next')));
};
select(adminRoleFor(location.search));

