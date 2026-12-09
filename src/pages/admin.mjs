import { getState, subscribe, dispatch } from '../store/index.mjs';
import { adminLoginLink, adminRoleFor, getActor, clearActor, roleLinks, roleNames } from '../app/session.mjs?v=bbc-accounts1';
import { settlement, visibleOrders, visibleProducts, visibleRefunds, visibleLedger, visibleConfigs } from '../domain/index.mjs';
import { getRoute, menusByRole, routesFor } from '../seed/menus.mjs';
import { badge, btn, card, cash, cell, fields, groupIcon, html, itemBtn, kpi, orderTable, section, table, timeline, when } from '../ui/admin-views.mjs';
import { configForm, decisionForm, orderDetails, productCategory, productDetails, productForm, productTitle, refundDetails, variantFields } from '../ui/admin-records.mjs';
import { operationInput } from '../ui/admin-operations.mjs';
import { operationDecision, operationsRecord, operationsView, supplierVariant } from '../ui/admin-operation-views.mjs';
import * as specialties from '../ui/admin-specialties.mjs';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const role = adminRoleFor(location.search);
let actor = getActor(role);
if(!actor)location.replace(adminLoginLink(role,location.pathname+location.search));

const roles = {
  platform:{label:'平台',overview:'平台经营概况',subtitle:'韬沃科技运营总部'},
  merchant:{label:'商家',overview:'商户经营概况',subtitle:'关联门店经营数据'},
  shop:{label:'门店',overview:'门店经营概况',subtitle:'本店经营数据'}
};
const overview = {id:'overview',name:'经营概况',group:'overview',view:'overview',guide:['概况']};
const menu = menusByRole[role];
const routeIndex = routesFor(role);
const links = {
  products:routeIndex.find((entry)=>['product-review','product-submit','products'].includes(entry.view) &&
    (role!=='platform'||entry.view==='product-review'))?.id,
  orders:routeIndex.find((entry)=>entry.view==='orders')?.id,
  refunds:routeIndex.find((entry)=>entry.view==='refunds')?.id,
  finance:routeIndex.find((entry)=>entry.view==='finance'&&/summary$/.test(entry.id))?.id,
  promotions:routeIndex.find((entry)=>/limitedtimesale$/.test(entry.id))?.id,
  coupons:routeIndex.find((entry)=>/membermarketing$/.test(entry.id))?.id
};
const dateLabel = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit'});
const inactiveOrder = (order)=>['待付款','已取消'].includes(order.status);
const openRefund = (refund)=>['待审核','待退货','待验货','退款失败'].includes(refund.status);
const current = () => getState();
const shopsAll = () => current().shops ?? [];
const shopName = (id) => shopsAll().find((shop)=>shop.id===id)?.name ?? '—';
const scopeName = () => role==='shop'?shopName(actor.shopId):role==='merchant'
  ? (current().merchants??[]).find((item)=>item.id===actor.merchantId)?.name ?? '华东品牌商户'
  : roles[role].subtitle;

let route = getRoute(role,params.get('view')) ?? overview;
let filter = {query:'',status:'',shopId:''};
let page = 1;
let seriesType = 'revenue';
let days = 7;
let subpageStack = [];
let noticeTimer;
let leaving = false;

function setMobileNav(open) {
  if(!open)mobilePreviewGroup=null;
  document.body.classList.toggle('mobile-nav-open', open);
  const toggle=$('mobileNavToggle');
  if(toggle)toggle.setAttribute('aria-expanded',String(open));
  const mask=$('mobileNavMask');
  if(mask)mask.hidden=!open;
  if(!open&&$('primaryRail'))renderRail();
}
function hideWorkspace() {
  setMobileNav(false);
  for(const id of ['adminModal','adminCommand']){
    const dialog=$(id);
    if(dialog?.open)dialog.close();
  }
  const tools=document.querySelector('.prototype-tools[open]');
  if(tools)tools.close();
  $('adminApp').hidden=true;
}
function validateSession() {
  if(leaving)return false;
  actor=getActor(role);
  if(actor)return true;
  leaving=true;
  hideWorkspace();
  location.replace(adminLoginLink(role,location.pathname+location.search));
  return false;
}

function routeUrl(id) {
  const url = new URL(location.href);
  url.searchParams.set('role',role);
  if(id && id!=='overview') url.searchParams.set('view',id);
  else url.searchParams.delete('view');
  return url.pathname + url.search;
}
function routeAnchor(id,label,css='') {
  return '<a class="'+css+'" href="'+html(routeUrl(id))+'" data-route="'+html(id)+'"'
    +(route.id===id?' aria-current="page"':'')+'>'+html(label)+'</a>';
}
function go(id,focus=false,push=true) {
  const chosen=getRoute(role,id)??(id==='overview'?overview:null);
  if(!chosen||!validateSession())return;
  route=chosen;
  subpageStack=[];
  setMobileNav(false);
  const modal=$('adminModal');
  if(modal?.open)modal.close();
  filter={query:'',status:'',shopId:''};
  page=1;
  if(push)history.pushState(null,'',routeUrl(id));
  render();
  if(focus)$('pageTitle').focus();
}
function menuItems(nodes) {
  return nodes.map((entry)=>entry.children
    ? '<div class="admin-subgroup"><p>'+html(entry.name)+'</p>'+menuItems(entry.children)+'</div>'
    : routeAnchor(entry.id,entry.id==='overview'?'经营大盘':entry.name,'sub-link'+(entry.id===route.id?' active':''))).join('');
}
let mobilePreviewGroup = null;

function renderRail() {
  const activeGroup=mobilePreviewGroup ?? route.group;
  const source=menu.find((group)=>group.id===activeGroup)??overview;
  const groupNodes=source.children ?? [source];
  const count=source===overview?1:routeIndex.filter((item)=>item.group===source.id).length;
  $('primaryRail').innerHTML='<a href="'+html(routeUrl('overview'))+'" data-route="overview" class="rail-mark" aria-label="经营工作台">沃</a>'
    +menu.map((group)=>{
      const active=group.id===activeGroup;
      return '<button class="rail-btn '+(active?'active':'')+'" type="button" data-group="'+html(group.id)+'" title="'+html(group.name)+'"'
        +(active?' aria-current="true"':'')+'>'+groupIcon(group.id)+'<span>'+html(group.name)+'</span></button>';
    }).join('');
  const subRail=$('subRail');
  const previous=subRail.scrollTop;
  subRail.innerHTML='<div class="rail-sub-title"><span>'+html(source.name)+'</span><span class="rail-sub-meta"><small>'+count+' 项</small>'
    +'<button type="button" class="btn btn-sm mobile-nav-close" data-close-nav aria-label="收起菜单">✕</button></span></div>'
    +menuItems(groupNodes);
  subRail.scrollTop=previous;
}
function renderHeader() {
  $('currentPortal').textContent=roleNames[role];
  $('portalSwitcher').innerHTML=Object.entries(roleLinks).map(([key,link])=>{
    const href=Object.hasOwn(roles,key)&&!getActor(key)?adminLoginLink(key):link;
    const label=key==='h5'?'移动 H5 商城':roleNames[key];
    return '<a href="'+html(href)+'" data-portal-target="'+html(key)+'"'
      +(key===role?' aria-current="page"':'')+'>'+html(label)+'</a>';
  }).join('');
  $('adminLogout').href=adminLoginLink(role);
  $('userLabel').textContent=scopeName()+' · '+roles[role].label;
  const options=[['overview','经营概况大盘'],[links.products,role==='shop'?'商品管理与发布':'商品管理与审核'],
    [links.orders,'订单履约与售后'],[links.finance,'结算与斗拱分账']];
  $('viewTabs').innerHTML=options.filter(([id])=>id).map(([id,label])=>{
    const same=route.id===id||id===links.orders&&route.view==='refunds';
    return routeAnchor(id,label,'view-tab'+(same?' active':''));
  }).join('');
  $('pageTitle').tabIndex=-1;
  $('pageTitle').textContent=route.id==='overview'?roles[role].overview:route.name;
  $('pageSub').textContent=route.id==='overview'?scopeName()+' · '+(role==='platform'?'多商户全渠道经营数据':roles[role].subtitle)
    : route.guide.join(' / ')+' · '+scopeName();
  document.title=$('pageTitle').textContent+'｜韬沃 BBC 多商户商城系统';
}
function matching(row,values,status=row.status) {
  return (!filter.status||filter.status===status)&&(!filter.shopId||filter.shopId===row.shopId)
    && (!filter.query||values.some((value)=>String(value??'').toLowerCase().includes(filter.query)));
}
function scopes() {
  if(role==='shop')return shopsAll().filter((shop)=>shop.id===actor.shopId);
  if(role==='merchant')return shopsAll().filter((shop)=>shop.merchantId===actor.merchantId);
  return shopsAll();
}
function filters({placeholder,states=[],shops=false,buttons='',filterLabel='状态'}={}) {
  return '<form class="filter-bar admin-filter" id="adminFilter"><div class="filter-left">'
    +'<label class="admin-filter-query"><span class="admin-sr">检索列表</span><input class="input" type="search" name="query" maxlength="80" value="'+html(filter.query)+'" placeholder="'+html(placeholder??'搜索名称或编号')+'"></label>'
    +(states.length?'<label><span class="admin-sr">筛选'+html(filterLabel)+'</span><select class="select" name="status"><option value="">全部'+html(filterLabel)+'</option>'
      +states.map((status)=>'<option'+(filter.status===status?' selected':'')+'>'+html(status)+'</option>').join('')+'</select></label>':'')
    +(shops&&role!=='shop'?'<label><span class="admin-sr">筛选门店</span><select class="select" name="shopId"><option value="">全部门店</option>'
      +scopes().map((shop)=>'<option value="'+html(shop.id)+'"'+(filter.shopId===shop.id?' selected':'')+'>'+html(shop.name)+'</option>').join('')+'</select></label>':'')
    +'<button class="btn btn-primary btn-sm" type="submit">查询</button>'+btn('重置','data-clear-filter')+'</div>'
    +'<div class="admin-toolbar-actions">'+buttons+'</div></form>';
}
function paged(list,print) {
  const size=10;
  const pages=Math.max(1,Math.ceil(list.length/size));
  page=Math.min(page,pages);
  return print(list.slice((page-1)*size,page*size))
    +'<div class="admin-pagination"><span>共 '+list.length+' 条 · 第 '+page+' / '+pages+' 页</span><div>'
    +btn('上一页','data-page="'+(page-1)+'"'+(page<=1?' disabled':''))
    +btn('下一页','data-page="'+(page+1)+'"'+(page>=pages?' disabled':''))
    +'</div></div>';
}
function exportButton(type) { return btn('导出当前页','data-export="'+type+'"'); }
function stateLabels(list) { return [...new Set(list.map(({status})=>status).filter(Boolean))]; }
function showOverview(state) {
  const orders=visibleOrders(state,actor);
  const products=visibleProducts(state,actor);
  const returns=visibleRefunds(state,actor);
  const today=dateLabel.format(new Date());
  const paidOrders=orders.filter((order)=>!inactiveOrder(order));
  const todayOrders=paidOrders.filter((order)=>order.createdAt&&Number.isFinite(Date.parse(order.createdAt))
    && dateLabel.format(new Date(order.createdAt))===today);
  const activeOrders=todayOrders.length?todayOrders:paidOrders;
  const usingToday=todayOrders.length>0;
  const daySum=activeOrders.reduce((total,order)=>total+order.payAmount,0);
  const feeSum=settlement(state,actor).reduce((total,record)=>total+record.netSettlement,0);
  const refundable=returns.filter(openRefund);
  const waiting=orders.filter((order)=>order.status==='待发货');
  const pending=products.filter((product)=>product.status==='待平台审核');
  const low=products.filter((product)=>product.status==='销售中'&&(product.variants??[]).some((variant)=>variant.stock<10));
  const skuCount=products.filter((product)=>product.status==='销售中').reduce((sum,product)=>sum+(product.variants?.length??0),0);
  const refunded=returns.filter((refund)=>refund.status==='退款完成').reduce((sum,refund)=>sum+refund.amount,0);
  const tiles = [
    kpi(usingToday?(role==='shop'?'本店今日实付':'今日实付金额'):(role==='shop'?'本店累计实付':'累计实付金额'),cash(daySum),
      usingToday?scopeName():scopeName()+' · 今日暂无新单，展示累计实付','实付'),
    kpi(role==='shop'?'待发货订单':(usingToday?'实付订单数':'累计实付单数'),role==='shop'?waiting.length:activeOrders.length,waiting.length+' 笔订单待门店履约','交易','teal'),
    kpi(role==='platform'?'全平台客单价':role==='merchant'?'可结算净额':'在售 SKU 数量',
      role==='platform'?cash(activeOrders.length?daySum/activeOrders.length:0):role==='merchant'?cash(feeSum):skuCount,
      role==='shop'?pending.length+' 款待平台审核':'按当前经营范围汇总','经营','gold'),
    kpi(role==='merchant'?'旗下门店':'实付会员数',role==='merchant'?scopes().length:new Set(activeOrders.map(({buyerId})=>buyerId)).size,'按机构可见范围','范围'),
    kpi('累计退款金额',cash(refunded),'已完成退款 · 以结算流水为准','退款','teal'),
    kpi('售后待处理',refundable.length,returns.filter((r)=>r.status==='退款失败').length+' 笔退款待重试',refundable.length?'需跟进':'正常','danger')
  ].join('');
  const todo = (label,num,link) => link ? '<a class="todo-item" data-route="'+html(link)+'" href="'+html(routeUrl(link))+'"><strong>'
    +num+'</strong><span>'+html(label)+'</span></a>' : '<span class="todo-item"><strong>'+num+'</strong><span>'+html(label)+'</span></span>';
  const activePromos=(state.promotions??[]).filter((item)=>item.active!==false&&(role==='platform'||item.shopId===actor.shopId)).length;
  const activeCouponsCount=(state.coupons??[]).filter((item)=>item.active!==false&&(role==='platform'||item.shopId===actor.shopId)).length;
  const shell='<div class="kpi-grid">'+tiles+'</div><div class="overview-lower"><section class="card panel">'
    +'<div class="panel-head"><h2>重要待办与业务预警</h2><span class="badge badge-blue">'+html(roles[role].label)+'</span></div>'
    +(role!=='merchant'?'<div class="todo-group"><h3>商品供应</h3><div class="todo-items">'+todo('待平台审核',pending.length,links.products)
      +todo('可售库存预警',low.length,links.products)+'</div></div>':'')
    +'<div class="todo-group"><h3>订单履约</h3><div class="todo-items">'+todo('待发货订单',waiting.length,links.orders)
    +todo('待收货订单',orders.filter((order)=>order.status==='待收货').length,links.orders)+'</div></div>'
    +'<div class="todo-group"><h3>售后服务</h3><div class="todo-items">'+todo('售后待处理',refundable.length,links.refunds)
    +todo('退款失败',returns.filter((refund)=>refund.status==='退款失败').length,links.refunds)+'</div></div>'
    +(role!=='merchant'?'<div class="todo-group"><h3>营销活动</h3><div class="todo-items">'+todo('进行中促销',activePromos,links.promotions)
      +todo('生效优惠券',activeCouponsCount,links.coupons)+'</div></div>':'')
    +'</section>'
    +'<section class="card panel"><div class="panel-head"><h2>近 '+days+' 天经营趋势</h2><div class="trend-tabs">'
    +btn('订单量','data-series="orders" aria-pressed="'+(seriesType==='orders')+'"','trend-tab'+(seriesType==='orders'?' active':''))
    +btn('成交金额','data-series="revenue" aria-pressed="'+(seriesType==='revenue')+'"','trend-tab'+(seriesType==='revenue'?' active':''))
    +'<label class="admin-sr" for="adminTrendDays">趋势时段</label><select class="select admin-trend-select" id="adminTrendDays"><option value="7">7 天</option><option value="14"'+(days===14?' selected':'')+'>14 天</option></select>'
    +'</div></div><div class="chart-box">'+timeline(orders,seriesType,days)+'</div></section></div>';
  return shell+'<section class="card panel admin-recent"><div class="panel-head"><h2>近期订单</h2>'
    +(links.orders?routeAnchor(links.orders,'查看全部','btn btn-sm'):'')+'</div>'+orderTable(orders.slice(0,5),shopName)+'</section>';
}
function showProducts(state) {
  let candidates=visibleProducts(state,actor);
  if(route.view==='product-review') {
    candidates=candidates.filter((product)=>product.shopId!=='self').sort((first,second)=>
      Number(second.status==='待平台审核')-Number(first.status==='待平台审核'));
  }
  if(route.view==='products'&&role==='platform')candidates=candidates.filter((product)=>product.shopId==='self');
  const results=candidates.filter((product)=>matching(product,[product.id,productTitle(product),product.brand,shopName(product.shopId)]));
  const mayCreatePlatform = role==='platform'&&route.id==='entity.goods.goodsphysical';
  return card(filters({placeholder:'搜索商品名称、编号或门店',states:stateLabels(candidates),shops:true,
    buttons:(route.view==='product-submit'?btn('门店代销选品','data-operation-record="supplier-selection"')
      +btn('新建商品','data-new-product','btn-primary'):mayCreatePlatform?btn('新建自营商品','data-new-product','btn-primary'):'')+exportButton('visible')})
    +paged(results,(products)=>table(['商品','经营门店','销售单价','可售库存','状态','操作'],products.map((product)=>{
      const variants=product.variants??[];
      return ['<div class="thumb-cell">'+(product.image?'<img src="'+html(product.image)+'" alt="" loading="lazy">':'')
        +'<div>'+cell(productTitle(product),productCategory(product))+'</div></div>',
      html(shopName(product.shopId)),cash(variants[0]?.price),html(variants.reduce((sum,variant)=>sum+Number(variant.stock??0),0)),
      badge(product.status),itemBtn(role==='platform'&&product.status==='待平台审核'?'审核':'查看','product',product.id)];
    }))));
}
function showOrders(state) {
  let candidates=visibleOrders(state,actor);
  if(route.id.endsWith('tradenormalshoporders'))candidates=candidates.filter((order)=>order.shopId==='self');
  if(route.id.endsWith('normalordersupload'))candidates=candidates.filter((order)=>order.status==='待发货');
  return card(filters({placeholder:'搜索订单号、会员或门店',states:stateLabels(candidates),shops:true,buttons:exportButton('visible')})
    +paged(candidates.filter((order)=>matching(order,[order.id,order.parentId,order.buyerId,order.buyerName,shopName(order.shopId)])),
      (orders)=>orderTable(orders,shopName)));
}
function showRefunds(state) {
  let candidates=visibleRefunds(state,actor);
  if(route.id.endsWith('aftersalesrefundlist'))candidates=candidates.filter((refund)=>refund.status==='退款完成');
  if(route.id.endsWith('refunderrorlogs'))candidates=candidates.filter((refund)=>refund.status==='退款失败');
  const results=candidates.filter((refund)=>matching(refund,[refund.id,refund.type,refund.orderId,refund.reason,shopName(refund.shopId)]));
  return card(filters({placeholder:'搜索售后编号、订单号或门店',states:stateLabels(candidates),shops:true,buttons:exportButton('visible')})
    +paged(results,(refunds)=>table(['售后 / 订单','业务门店','售后类型','申请金额','申请时间','状态','操作'],
      refunds.map((refund)=>[cell(refund.id,refund.orderId),html(shopName(refund.shopId)),html(refund.type),cash(refund.amount),html(when(refund.createdAt)),
        badge(refund.status),itemBtn(openRefund(refund)&&role!=='merchant'?'处理':'查看','refund',refund.id)]))));
}
function showFinance(state) {
  const amounts=settlement(state,actor);
  const rows=amounts.filter((row)=>matching(row,[row.shopName,row.shopId,row.merchantId]));
  const totals=Object.fromEntries(['payAmount','refundedAmount','platformFee','netSettlement'].map((key)=>[key,rows.reduce((sum,row)=>sum+(row[key]??0),0)]));
  const displayLedger=/servicepayment$|tradepayment$|bspay\.trades$|adapay_trades$/.test(route.id);
  const entries=visibleLedger(state,actor).filter((entry)=>matching(entry,[entry.id,entry.orderId,entry.refundId,shopName(entry.shopId)]));
  const stats='<div class="kpi-grid admin-finance-kpis">'+
    kpi('订单实付',cash(totals.payAmount),'当前筛选门店','收入')+kpi('累计退款',cash(totals.refundedAmount),'退款完成后计入','退款','teal')
    +kpi('平台佣金',cash(totals.platformFee),'按净交易额计提','佣金','gold')+kpi('可结算净额',cash(totals.netSettlement),'实付减退款和佣金','结算')+'</div>';
  return (displayLedger?'':stats)+card(filters({placeholder:displayLedger?'搜索流水号、订单或门店':'搜索门店',shops:true,buttons:exportButton('visible')})
    +(displayLedger?paged(entries,(list)=>table(['流水编号','关联订单','业务门店','类型','金额','时间','操作'],list.map((item)=>[
      cell(item.id,item.refundId),html(item.orderId),html(shopName(item.shopId)),html(item.type==='payment'?'收款':'退款'),
      cash(item.amount),html(when(item.createdAt)),itemBtn('查看订单','order',item.orderId)])))
      :paged(rows,(list)=>table(['门店','订单数','实付额','累计退款','平台佣金','可结算净额','操作'],list.map((row)=>[
        cell(row.shopName??shopName(row.shopId),row.shopId),html(row.orderCount),cash(row.payAmount),cash(row.refundedAmount),
        cash(row.platformFee),'<strong>'+cash(row.netSettlement)+'</strong>',itemBtn('查看门店','settlement',row.shopId)])))));
}
function showShops() {
  const rows=scopes().filter((shop)=>matching(shop,[shop.id,shop.name,shop.district,shop.city,shop.address]));
  return card(filters({placeholder:'搜索门店名称或地址',buttons:exportButton('visible')})
    +paged(rows,(list)=>table(['门店名称','区域','营业时间','地址','操作'],list.map((shop)=>[
      cell(shop.name,shop.merchantId),html(shop.district??shop.city??'—'),html(shop.hours??'—'),html(typeof shop.address==='string'?shop.address:shop.address?.detail??'—'),
      itemBtn('查看','shop',shop.id)]))));
}
function configRows() { return visibleConfigs(current(),actor,route.id); }
function showConfig() {
  const rows=configRows().filter((record)=>matching(record,[record.name,record.note,record.scope]));
  return card(filters({placeholder:'搜索配置名称或适用范围',states:['启用','停用'],
    buttons:btn('新建配置','data-new-config','btn-primary')+exportButton('visible')})
    +paged(rows,(list)=>table(['配置名称','适用范围','状态','更新时间','操作'],list.map((record)=>[
      cell(record.name,record.note),html(record.scope),badge(record.status),html(when(record.updatedAt)),itemBtn('编辑','config',record.id)]),
    '暂无配置。可新建记录并设置适用范围。')));
}
function businessContext(state=current()) {
  return { route, actor, state, filters, paged, matching, configRows, shopName, scopes, exportButton };
}
function renderSubpage(info) {
  const parentLabel=subpageStack.length>1?'上一页':(route.id==='overview'?roles[role].overview:route.name);
  const crumbs=[...route.guide,info.title].join(' / ');
  $('pageBanner').hidden=true;
  document.title=info.title+'｜韬沃 BBC 多商户商城系统';
  $('viewContainer').innerHTML='<div class="admin-subpage">'
    +'<div class="subpage-head">'
    +'<button type="button" class="btn btn-sm subpage-back" data-back-subpage>← 返回'+html(parentLabel)+'</button>'
    +'<div class="subpage-title"><p class="subpage-crumbs">'+html(crumbs)+'</p>'
    +'<h2 tabindex="-1" id="subpageTitle">'+html(info.title)+'</h2>'
    +(info.desc?'<p class="subpage-desc">'+html(info.desc)+'</p>':'')+'</div>'
    +'</div>'
    +'<section class="card panel admin-subpage-card'+(info.kind==='form'?' admin-subpage-form':'')+'">'+info.body+'</section>'
    +'</div>';
}
function renderContent() {
  while(subpageStack.length){
    const info=subpageStack.at(-1).resolve();
    if(info){
      renderSubpage(info);
      return;
    }
    subpageStack.pop();
  }
  $('pageBanner').hidden=false;
  document.title=$('pageTitle').textContent+'｜韬沃 BBC 多商户商城系统';
  const state=current();
  const layout={overview:showOverview,orders:showOrders,refunds:showRefunds,products:showProducts,
    'product-submit':showProducts,'product-review':showProducts,finance:showFinance,shops:showShops};
  const context=businessContext(state);
  const specialized=operationsView(context) ?? specialties.specialtyView?.(context);
  $('viewContainer').innerHTML=specialized ?? (layout[route.view]??showConfig)(state);
}
function render() {
  if(!validateSession())return;
  renderRail();
  renderHeader();
  renderContent();
  $('adminApp').hidden=false;
}

function toast(message) {
  window.clearTimeout(noticeTimer);
  $('adminToast').textContent=message;
  $('adminToast').classList.add('show');
  noticeTimer=window.setTimeout(()=>$('adminToast').classList.remove('show'),4200);
}
function openModal(info) {
  if(!info)return;
  const panel=$('adminModal');
  panel.innerHTML='<div class="modal-head"><div><h2 id="modalTitle">'+html(info.title)+'</h2>'
    +(info.desc?'<p>'+html(info.desc)+'</p>':'')+'</div><button type="button" class="btn btn-sm" data-close-modal aria-label="关闭">关闭</button></div>'
    +'<div class="modal-body">'+info.body+'</div>';
  if(!panel.open)panel.showModal();
}
function openSubpage(key,resolve) {
  const info=resolve();
  if(!info)return;
  if(info.modal){
    openModal(info);
    return;
  }
  const entry={key,resolve};
  if(subpageStack.length&&subpageStack.at(-1).key===key) subpageStack[subpageStack.length-1]=entry;
  else subpageStack.push(entry);
  renderContent();
  $('adminMain').scrollTop=0;
  window.scrollTo?.(0,0);
  $('subpageTitle')?.focus();
}
function resolveRecord(kind,id) {
  const state=current();
  if(kind==='product') {
    const item=visibleProducts(state,actor).find((row)=>row.id===id);
    return item?productDetails(item,actor,shopName):null;
  }
  if(kind==='order') {
    const item=visibleOrders(state,actor).find((row)=>row.id===id);
    return item?orderDetails(item,actor,shopName):null;
  }
  if(kind==='refund') {
    const item=visibleRefunds(state,actor).find((row)=>row.id===id);
    return item?refundDetails(item,actor,shopName,state.orders.find(order=>order.id===item.orderId)):null;
  }
  if(kind==='settlement') {
    const amount=settlement(state,actor).find((row)=>row.shopId===id);
    if(!amount)return null;
    return {title:'门店结算汇总',desc:shopName(id),body:section('资金科目',fields([
      ['订单数',amount.orderCount],['订单实付',cash(amount.payAmount)],['累计退款',cash(amount.refundedAmount)],
      ['平台佣金',cash(amount.platformFee)],['可结算净额',cash(amount.netSettlement)]
    ]))+section('最近交易',orderTable(visibleOrders(state,actor).filter((order)=>order.shopId===id&&!inactiveOrder(order)).slice(0,8),shopName))};
  }
  if(kind==='shop') {
    const shop=scopes().find((entry)=>entry.id===id);
    return shop?{title:'门店信息',desc:shop.name,body:fields([['营业时间',shop.hours],
      ['所属商户',shop.merchantId],['经营地区',shop.district??shop.city??'—'],['营业地址',typeof shop.address==='string'?shop.address:shop.address?.detail]])}:null;
  }
  if(kind==='config') {
    const item=configRows().find((entry)=>entry.id===id);
    return item?configForm(route.name,item):null;
  }
  if(kind==='specialty') {
    return specialties.specialtyRecord?.({...businessContext(state),id})??null;
  }
  return null;
}
function showRecord(kind,id) {
  openSubpage('record:'+kind+':'+String(id??''),()=>resolveRecord(kind,id));
}
function showOperationRecord(kind,id) {
  openSubpage('ops:'+kind+':'+String(id??''),()=>operationsRecord(businessContext(),kind,id));
}
async function applyForm(form,submitter) {
  const key=form.dataset.actionForm;
  const data=submitter?new FormData(form,submitter):new FormData(form);
  const [action,decision]=key.split(':');
  const id=data.get('id');
  const reason=data.get('reason')?.trim();
  const submit=submitter??form.querySelector('button[type=submit]');
  const error=form.querySelector('.admin-form-error');
  const fromModal=$('adminModal').contains(form);
  if(error)error.hidden=true;
  submit.disabled=true;
  try {
    let operationMessage;
    let approvedMerchant;
    if (action==='specialty') operationMessage=await specialties.mutateSpecialty?.({ route,actor,state:current(),data,dispatch });
    if (action==='ops') {
      const [type,input]=operationInput(decision,data);
      await dispatch(actor,type,input);
      if (decision==='merchant-approve') approvedMerchant=input.applicationId;
      operationMessage={
        'merchant-apply':'入驻申请已提交审核。','merchant-approve':'入驻审核已通过，默认门店及账号已创建。',
        'supplier-import':'供货商品已引入本门店。','appearance-save':'商城装修已发布。',
        'invoice-approve':'电子发票已开具。','invoice-reject':'已保存发票驳回原因。',
        'coupon-issue':'优惠券已定向发放至会员账户。','point-order-ship':'积分订单已出库发货。',
        'point-order-complete':'积分订单已标记完成。'
      }[decision];
    }
    if (action==='config') await dispatch(actor,'config.save',{...Object.fromEntries(data),routeId:route.id});
    if (action==='product-submit'||action==='product-platform-save') {
      const title=data.get('title').trim(),brand=data.get('brand').trim();
      const variantIds=data.getAll('variantId'),prices=data.getAll('price'),stocks=data.getAll('stock');
      const variants=data.getAll('variant').map((value,index)=>({
        ...(variantIds[index]?{id:variantIds[index]}:{}),label:value.trim(),
        price:Math.round(Number(prices[index])*100),stock:Number(stocks[index])
      }));
      if(!title||!brand||variants.some(({label})=>!label))throw new Error('请填写商品名称、品牌及规格名称。');
      await dispatch(actor,action==='product-submit'?'product.submit':'product.platformSave',{productId:id||undefined,title,brand,categoryId:data.get('categoryId'),variants,
        description:data.get('description').trim()});
    }
    if (action==='product-review') {
      if(decision==='no'&&!reason)throw new Error('请说明驳回原因。');
      await dispatch(actor,'product.review',{productId:id,approved:decision==='yes',reason});
    }
    if (action==='order-ship') await dispatch(actor,'order.ship',{orderId:id,company:data.get('company'),waybill:data.get('waybill').trim()});
    if (action==='order-pickup') await dispatch(actor,'order.pickup',{orderId:id,code:data.get('code').trim()});
    if (action==='refund-review'||action==='refund-inspect') {
      if(decision==='no'&&!reason)throw new Error('请说明处理原因。');
      if(action==='refund-review')await dispatch(actor,'refund.review',{refundId:id,approved:decision==='yes',reason});
      else await dispatch(actor,'refund.inspect',{refundId:id,passed:decision==='yes',reason});
    }
    if (action==='refund-retry') await dispatch(actor,'refund.retry',{refundId:id});
    if(fromModal&&$('adminModal').open)$('adminModal').close();
    if(approvedMerchant) {
      openSubpage('ops:application:'+approvedMerchant,()=>operationsRecord(businessContext(),'application',approvedMerchant));
    } else if(!fromModal&&subpageStack.length) {
      const topInfo=subpageStack.at(-1).resolve();
      if(!topInfo||topInfo.kind==='form') subpageStack.pop();
    }
    const messages={
      'product-submit':'商品已提交平台审核。','product-platform-save':'自营商品已保存。','product-review':'商品审核结果已保存。','order-ship':'已发货，买家可查看物流轨迹。',
      'order-pickup':'已核销，等待买家确认收货。','refund-review':'售后审核结果已保存。','refund-inspect':'验货结果已保存。',
      'refund-retry':'退款重试结果已记录。',config:'配置已保存。'
    };
    toast(operationMessage??messages[action]??'已保存。');
    renderContent();
  } catch (failure) {
    const message=failure?.message??'处理未完成，请稍后重试。';
    if(error) {
      error.hidden=false;
      error.textContent=message;
    } else toast(message);
  } finally {
    submit.disabled=false;
  }
}
function commandSearch(value) {
  const query=value.trim().toLowerCase();
  const matchingMenus=routeIndex.filter((entry)=>entry.guide.join('').toLowerCase().includes(query)).slice(0,query?25:8);
  const matchingOrders=query ? visibleOrders(current(),actor).filter((order)=> order.id.toLowerCase().includes(query)
    || String(order.parentId??'').toLowerCase().includes(query)).slice(0,8) : [];
  $('adminSearchResults').innerHTML=(matchingMenus.length?'<h3>菜单</h3>'+matchingMenus.map((entry)=>
    '<a href="'+html(routeUrl(entry.id))+'" data-route="'+html(entry.id)+'"><strong>'+html(entry.name)+'</strong><small>'
    +html(entry.guide.slice(0,-1).join(' / '))+'</small></a>').join(''):'')
    +(matchingOrders.length?'<h3>订单</h3>'+matchingOrders.map((order)=>
      '<button type="button" data-command-order="'+html(order.id)+'"><strong>'+html(order.id)+'</strong><small>'+html(shopName(order.shopId))+'</small></button>').join(''):'')
    +(!matchingMenus.length&&!matchingOrders.length?'<p>当前权限范围内无匹配结果。</p>':'');
}
function openSearch() {
  const shell=$('adminCommand');
  if(shell.open||$('adminModal').open)return;
  shell.innerHTML='<div class="modal-head"><h2 id="commandTitle">搜索菜单 / 订单</h2><form method="dialog"><button class="btn btn-sm">关闭</button></form></div>'
    +'<div class="modal-body"><label class="admin-sr" for="adminSearchInput">菜单名称或订单编号</label><input class="input" type="search" id="adminSearchInput" placeholder="输入菜单名称或订单编号" autocomplete="off">'
    +'<div id="adminSearchResults" class="admin-command-results" aria-live="polite"></div></div>';
  commandSearch('');
  shell.showModal();
  $('adminSearchInput').focus();
}
function exportCurrent() {
  const target=$('viewContainer').querySelector('table');
  if(!target||!target.tBodies[0]?.rows.length||target.querySelector('.admin-empty')) {
    toast('当前列表没有可导出的记录。');
    return;
  }
  const headCells=[...(target.tHead?.rows[0]?.cells??[])];
  const dropLast=headCells.length>1&&headCells.at(-1).innerText.trim()==='操作';
  const cells=(row)=>{
    const list=[...row.cells];
    return (dropLast?list.slice(0,-1):list).map((cell)=>{
      const str=cell.innerText.trim().replace(/^[=@+-]/,"'$&").replaceAll('"','""');
      return '"'+str+'"';
    }).join(',');
  };
  const data='\ufeff'+[...target.rows].map(cells).join('\r\n');
  const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='韬沃BBC-'+route.name+'.csv';
  link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1200);
  void dispatch(actor,'report.export',{routeId:route.id,rows:target.tBodies[0].rows.length}).catch(()=>{});
  toast('已生成当前页报表。');
}
function renumberVariants(container, prefix) {
  [...container.children].forEach((fieldset, index)=>{
    const text=prefix+' '+(index+1);
    const label=fieldset.querySelector('[data-variant-title]');
    if(label)label.textContent=text;
    const legend=fieldset.querySelector('legend');
    if(legend)legend.textContent=text;
  });
}
function syncAppearancePreview(form) {
  const img=$('appearancePreviewImg');
  const title=$('appearancePreviewTitle');
  const notice=$('appearancePreviewNotice');
  const theme=$('appearancePreviewTheme');
  if(!img)return;
  const data=new FormData(form);
  const banner=String(data.get('banner')||'');
  if(/^assets\/[\w.-]+\.png$/.test(banner))img.src='./'+banner;
  if(title)title.textContent=String(data.get('title')||'').trim()||'韬沃精选';
  if(notice)notice.textContent=String(data.get('notice')||'').trim()||'暂无公告';
  if(theme)theme.textContent={blue:'韬沃蓝',ice:'冰蓝',teal:'商务青绿'}[String(data.get('theme')||'blue')]??'韬沃蓝';
}
function bind() {
  $('adminSearch').addEventListener('click',openSearch);
  $('mobileNavToggle')?.addEventListener('click',()=>setMobileNav(!document.body.classList.contains('mobile-nav-open')));
  $('mobileNavMask')?.addEventListener('click',()=>setMobileNav(false));
  $('adminLogout').addEventListener('click',(event)=>{
    event.preventDefault();
    leaving=true;
    hideWorkspace();
    clearActor(role);
    location.replace(adminLoginLink(role));
  });
  window.addEventListener('popstate',()=>go(new URLSearchParams(location.search).get('view')??'overview',false,false));
  window.addEventListener('taowo:identity',()=>{render();});
  window.addEventListener('pagehide',(event)=>{if(event.persisted)hideWorkspace();});
  window.addEventListener('pageshow',(event)=>{if(event.persisted)render();});
  const portalMenu=$('portalMenu');
  portalMenu.addEventListener('keydown',(event)=>{
    if(event.key!=='Escape'||!portalMenu.open)return;
    portalMenu.open=false;
    portalMenu.querySelector('summary').focus();
  });
  document.addEventListener('click',(event)=>{
    if(portalMenu.open&&!portalMenu.contains(event.target))portalMenu.open=false;
  });
  document.addEventListener('keydown',(event)=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k') {
      event.preventDefault();
      openSearch();
    } else if(event.key==='Escape'&&document.body.classList.contains('mobile-nav-open')) {
      setMobileNav(false);
    }
  });
  document.addEventListener('input',(event)=>{
    if(event.target.id==='adminSearchInput')commandSearch(event.target.value);
    else if(event.target.form?.closest('[data-appearance-editor]'))syncAppearancePreview(event.target.form);
  });
  document.addEventListener('change',(event)=>{
    if(event.target.id==='adminTrendDays') {
      days=Number(event.target.value);
      renderContent();
      $('adminTrendDays')?.focus();
    } else if(event.target.form?.closest('[data-appearance-editor]')) {
      syncAppearancePreview(event.target.form);
    }
  });
  document.addEventListener('submit',(event)=>{
    const form=event.target;
    if(form.id==='adminFilter') {
      event.preventDefault();
      const data=new FormData(form);
      filter={query:data.get('query').trim().toLowerCase(),status:data.get('status')??'',shopId:data.get('shopId')??''};
      page=1;
      renderContent();
      $('adminFilter').querySelector('input').focus();
    } else if(form.dataset.actionForm) {
      event.preventDefault();
      applyForm(form,event.submitter);
    }
  });
  document.addEventListener('click',(event)=>{
    const control=event.target.closest('a,button');
    if(!control)return;
    const data=control.dataset;
    if(data.closeModal!==undefined) {
      const modal=$('adminModal');
      if(modal?.open)modal.close();
    } else if(data.closeNav!==undefined) {
      setMobileNav(false);
    } else if(data.backSubpage!==undefined) {
      subpageStack.pop();
      renderContent();
      $('adminMain').scrollTop=0;
    } else if(data.route) {
      if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      if($('adminCommand').open)$('adminCommand').close();
      go(data.route,true);
    } else if(data.group) {
      if(document.body.classList.contains('mobile-nav-open')) {
        const items=routeIndex.filter((entry)=>entry.group===data.group);
        if(items.length>1) {
          mobilePreviewGroup=data.group;
          renderRail();
          return;
        }
      }
      const id=routeIndex.find((entry)=>entry.group===data.group)?.id;
      if(id)go(id,true);
    } else if(data.series) {
      seriesType=data.series;
      renderContent();
      $('viewContainer').querySelector('[data-series="'+seriesType+'"]')?.focus();
    } else if(data.commandOrder) {
      $('adminCommand').close();
      if(links.orders)go(links.orders);
      showRecord('order',data.commandOrder);
    } else if(data.record) {
      showRecord(data.record,data.id);
    } else if(data.operationRecord) {
      showOperationRecord(data.operationRecord,data.id);
    } else if(data.operationDecision) {
      openModal(operationDecision(businessContext(),data.operationDecision,data.id));
    } else if(data.newSpecialty!==undefined) {
      showRecord('specialty');
    } else if(data.decision) {
      const [kind,decision]=data.decision.split(':');
      openModal(decisionForm(kind,decision,data.id));
    } else if(data.newProduct!==undefined&&route.view==='product-submit') {
      openSubpage('product:new',()=>productForm());
    } else if(data.newProduct!==undefined&&role==='platform'&&route.id==='entity.goods.goodsphysical') {
      openSubpage('product:new-self',()=>productForm(null,true));
    } else if(data.editProduct&&['shop','platform'].includes(role)) {
      const productId=data.editProduct;
      openSubpage('product:edit:'+productId,()=>{
        const existing=visibleProducts(current(),actor).find((item)=>item.id===productId &&
          (role==='platform'?item.shopId==='self':item.status!=='待平台审核'&&!item.supplierProductId));
        return existing?productForm(existing,role==='platform'):null;
      });
    } else if(data.addVariant!==undefined) {
      const variants=$('adminVariants');
      const next=variants.children.length+1;
      if(next<=20)variants.insertAdjacentHTML('beforeend',variantFields(next));
      if(next>=20)control.hidden=true;
    } else if(data.addSupplierVariant!==undefined) {
      const variants=$('adminSupplierVariants');
      const next=variants.children.length;
      if(next<20)variants.insertAdjacentHTML('beforeend',supplierVariant(null,next,false));
      if(next+1>=20)control.hidden=true;
    } else if(data.removeVariant!==undefined) {
      const fieldset=control.closest('.admin-variant');
      const container=fieldset?.parentElement;
      if(!container||container.children.length<=1){
        toast('至少保留一个商品规格。');
        return;
      }
      fieldset.remove();
      const isSupplier=container.id==='adminSupplierVariants';
      renumberVariants(container,isSupplier?'供货规格':'规格');
      const addBtn=document.querySelector(isSupplier?'[data-add-supplier-variant]':'[data-add-variant]');
      if(addBtn)addBtn.hidden=false;
    } else if(data.newConfig!==undefined) {
      openSubpage('config:new:'+route.id,()=>configForm(route.name));
    } else if(data.clearFilter!==undefined) {
      filter={query:'',status:'',shopId:''};
      page=1;
      renderContent();
    } else if(data.page) {
      page=Number(data.page);
      renderContent();
    } else if(data.export) {
      exportCurrent();
    }
  });
  subscribe(()=>{
    if(!validateSession())return;
    if(subpageStack.length){
      const topInfo=subpageStack.at(-1).resolve();
      if(topInfo?.kind==='form')return;
    }
    renderContent();
  });
}
if(actor){
  bind();
  render();
  void import('../app/tooling.mjs');
}
