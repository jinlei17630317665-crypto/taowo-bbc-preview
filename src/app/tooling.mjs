import {getState,subscribe,reset,setFlags} from '../store/index.mjs';
import {adminLoginLink,getActor,roleLinks,roleNames} from './session.mjs?v=bbc-accounts1';

const flags=[
  ['empty','空数据'],
  ['inventoryConflict','库存不足'],
  ['refundFailure','退款失败待重试']
];
const debug=document.createElement('dialog');
debug.className='prototype-tools';
debug.setAttribute('aria-labelledby','tool-title');
debug.innerHTML='<form method="dialog" class="tool-head"><h2 id="tool-title">系统工具</h2><button class="btn btn-sm" aria-label="关闭">关闭</button></form>'+
  '<nav class="tool-nav" aria-label="业务端口"></nav>'+
  '<fieldset><legend>场景开关</legend>'+flags.map(([key,label])=>'<label><input type="checkbox" data-tool-flag="'+key+'"> '+label+'</label>').join('')+'</fieldset>'+
  '<div class="tool-reset"><button type="button" class="btn btn-danger-ghost" data-tool-reset>恢复初始数据</button><p role="status" data-tool-message></p></div>';
const hook=document.createElement('button');
hook.type='button';
hook.className='prototype-hook';
hook.setAttribute('aria-label','系统工具');
hook.title='Ctrl+Shift+D';
hook.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M9 4h6l1 3 3 1v8l-3 1-1 3H9l-1-3-3-1V8l3-1Z"/></svg>';
const sheet=document.createElement('link');
sheet.rel='stylesheet';
sheet.href='styles/tooling.css';
document.head.append(sheet);
document.body.append(debug,hook);

function synchronize(state=getState()) {
  for(const input of debug.querySelectorAll('[data-tool-flag]'))input.checked=Boolean(state.flags?.[input.dataset.toolFlag]);
}
function open() {
  if(debug.open){debug.close();return;}
  synchronize();
  debug.querySelector('.tool-nav').innerHTML=Object.entries(roleLinks).map(([role,url])=>{
    const destination=['pc','h5'].includes(role)||getActor(role)?url:adminLoginLink(role);
    return '<a class="btn btn-sm" href="'+destination+'">'+roleNames[role]+'</a>';
  }).join('');
  debug.showModal();
}
hook.onclick=open;
document.addEventListener('keydown',event=>{
  if(!event.repeat&&event.ctrlKey&&event.shiftKey&&event.key.toLowerCase()==='d'){
    event.preventDefault();
    open();
  }
});
debug.addEventListener('close',()=>{debug.querySelector('[data-tool-message]').textContent='';});
debug.addEventListener('change',async event=>{
  const key=event.target.dataset.toolFlag;
  if(!key)return;
  try {
    await setFlags({[key]:event.target.checked});
  } catch(error) {
    debug.querySelector('[data-tool-message]').textContent=error.message;
    synchronize();
  }
});
const resetButton=debug.querySelector('[data-tool-reset]');
resetButton.onclick=async()=>{
  const status=debug.querySelector('[data-tool-message]');
  resetButton.disabled=true;
  try {
    await reset();
    status.textContent='初始数据已恢复。';
  } catch(error) {
    status.textContent=error.message;
  } finally {
    resetButton.disabled=false;
  }
};
subscribe(state=>{if(debug.open)synchronize(state);});

