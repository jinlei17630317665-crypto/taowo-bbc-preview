import {guard,int,nextId,text} from './common.mjs';
import {getRoute} from '../seed/menus.mjs';
import {currentConnectorMode,profileFor} from '../seed/config-profiles.mjs';

export function configScope(state, actor) {
  if (actor?.role==='platform') return 'platform';
  if (actor?.role==='shop'&&state.shops.some(shop=>shop.id===actor.shopId&&shop.active!==false)) return 'shop:'+actor.shopId;
  if (actor?.role==='merchant'&&state.merchants.some(merchant=>merchant.id===actor.merchantId&&merchant.active!==false)) return 'merchant:'+actor.merchantId;
  return '';
}

export function visibleConfigs(state, actor, routeId) {
  const scope=configScope(state,actor);
  if(!scope||!getRoute(actor.role,routeId))return [];
  return (state.configurations??[]).filter(record=>record.scopeKey===scope&&record.routeId===routeId&&record.status!=='已归档');
}

function allowedRoute(state, actor, routeId) {
  const scopeKey=guard(configScope(state,actor),'当前账号无此操作权限。');
  const route=guard(getRoute(actor.role,routeId),'当前账号不能维护此菜单范围。');
  return {route,scopeKey};
}

function parseValues(fields, input) {
  const values={};
  for(const field of fields) {
    const raw=input?.[field.key];
    if(field.type==='checkbox') {
      values[field.key]=['1','true','是','启用','on'].includes(String(raw).toLowerCase());
      continue;
    }
    if(raw===undefined||raw===null||raw==='')continue;
    const value=text(raw,field.type==='textarea'?800:160);
    if(field.type==='number') {
      const amount=Number(value);
      const percent=/率|比例/.test(field.label);
      guard(Number.isFinite(amount)&&amount>=0&&amount<=(percent?100:10000000),field.label+'超出有效范围。');
      values[field.key]=amount;
    } else if(field.type==='select') {
      const selection=field.key==='mode'?currentConnectorMode(value):value;
      guard(field.options.includes(selection),field.label+'选项无效。');
      values[field.key]=selection;
    } else {
      if(field.type==='date')guard(/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value)),field.label+'无效。');
      if(field.key==='directory')guard(value.startsWith('/')&&!value.startsWith('//'),'路径须使用站内相对路径。');
      values[field.key]=value;
    }
  }
  if(values.start&&values.end)guard(values.start<=values.end,'结束日期不能早于开始日期。');
  return values;
}

const extensible=new Set(['config','merchant-review','coupon','appearance']);
function saveConfig(state,actor,input) {
  const {route,scopeKey}=allowedRoute(state,actor,input.routeId);
  guard(extensible.has(route.view),'该菜单使用业务专用操作。');
  const records=visibleConfigs(state,actor,route.id);
  const existing=input.id?guard(records.find(item=>item.id===input.id),'当前范围不存在该配置。'):null;
  const name=guard(text(input.name,60),'请填写配置名称。');
  const scope=guard(text(input.scope,52),'请填写适用范围。');
  guard(['启用','停用'].includes(input.status),'请选择配置状态。');
  const profile=profileFor(route);
  const values=input.values===undefined?(existing?.values??{}):parseValues(profile.fields,input.values);
  const record={id:existing?.id??nextId(state,'CFG'),routeId:route.id,scopeKey,profile:profile.id,
    name,scope,status:input.status,values,note:text(input.note,180),updatedAt:new Date().toISOString()};
  state.configurations=[record,...(state.configurations??[]).filter(item=>item.id!==record.id)];
  return record;
}

function importConfig(state,actor,input) {
  const {route}=allowedRoute(state,actor,input.routeId);
  const rows=input.rows;
  guard(Array.isArray(rows)&&rows.length>0&&rows.length<=100,'一次可导入 1–100 条记录。');
  const names=new Set();
  return rows.map(row=>{
    const name=text(row.name,60);
    guard(!names.has(name),'导入文件内存在重复业务名称。');
    names.add(name);
    const existing=visibleConfigs(state,actor,route.id).find(item=>item.name===name);
    return saveConfig(state,actor,{...row,id:existing?.id,routeId:route.id});
  });
}

function removeConfig(state,actor,input) {
  const {route}=allowedRoute(state,actor,input.routeId);
  const record=guard(visibleConfigs(state,actor,route.id).find(item=>item.id===input.id),'当前范围不存在该配置。');
  record.status='已归档';
  record.updatedAt=new Date().toISOString();
  return record;
}

function recordExport(state,actor,input) {
  const {route,scopeKey}=allowedRoute(state,actor,input.routeId==='overview'&&actor.role==='shop'
    ? 'entity.goodsphysical' : input.routeId);
  const record={id:nextId(state,'EXP'),routeId:input.routeId,name:input.routeId==='overview'?'经营概况':route.name,
    rows:int(input.rows,0,1000000,'导出记录数无效。'),role:actor.role,actorId:actor.id,scopeKey,
    shopId:actor.shopId??null,merchantId:actor.merchantId??null,status:'已生成',createdAt:new Date().toISOString()};
  state.exports=[record,...(state.exports??[])].slice(0,300);
  return record;
}

export const configurationCommands={'config.save':saveConfig,'config.import':importConfig,'config.remove':removeConfig,'report.export':recordExport};

