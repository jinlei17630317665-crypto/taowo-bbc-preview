import {profileFor} from '../seed/config-profiles.mjs';
import {visibleOrders,visibleProducts} from '../domain/index.mjs';
import {badge,btn,card,cash,cell,control,fields,html,itemBtn,kpi,selectControl,table,when} from './admin-views.mjs';

const statsPattern=/goodsstatistics$|orderstatistics$|memberstatistics$|distributordata$|deliverystaffstatistics$/;
const recordsPattern=/operatorlogs$|baseexport$/;
const memberActionPattern=/member\.member\.(?:memberlist\.[2-9]|managecustomer|[234])$|\.smssend$|marketing\.coupon\.couponsend$/;
const cataloguePattern=/goodsbrand$|goodsmaincategory$|goodscategory$|goodsattributes$|goodsparams$|itemtags$/;

function scoped(state,actor,record) {
  return actor.role==='platform'||
    (actor.role==='merchant'&&record.merchantId===actor.merchantId)||
    (actor.role==='shop'&&record.shopId===actor.shopId);
}

function showLog(context,exports) {
  const {state,actor,filters,paged,matching,exportButton}=context;
  const records=(exports?state.exports:state.auditLog)??[];
  const rows=records.filter(item=>scoped(state,actor,item)&&
    matching(item,[item.name,item.type,item.actorId,item.reference,item.id]));
  const labels=exports?['文件业务','导出记录数','操作账号','生成时间','状态']:['操作类型','业务记录','操作账号','时间'];
  return card(filters({placeholder:exports?'搜索导出业务或账号':'搜索动作、账号或单据',buttons:exportButton('visible')})+
    paged(rows,list=>table(labels,list.map(item=>exports
      ? [cell(item.name,item.id),html(item.rows),html(item.actorId),html(when(item.createdAt)),badge(item.status)]
      : [html(actionLabel(item.type)),html(item.reference??'—'),html(item.actorId),html(when(item.at))]),
    exports?'尚未导出。可在订单、商品等页面导出当前记录。':'保存配置或处理业务后会形成审计记录。')));
}
function actionLabel(value) {
  const actions={product:'商品',order:'订单',refund:'售后',invoice:'发票',member:'会员',
    coupon:'优惠券',supplier:'供应',merchant:'商户',promotion:'促销',staff:'员工',shop:'门店',
    report:'报表',points:'积分',config:'配置',membership:'会员付费',review:'商品评价',content:'内容',appearance:'装修',campaign:'活动'};
  const verbs={submit:'提交',review:'审核',save:'保存',import:'导入',ship:'发货',shipBatch:'批量发货',
    inspect:'验货',retry:'重试',request:'申请',export:'导出',issue:'开具',remove:'归档',renew:'续费',claim:'领取'};
  const [noun,verb]=String(value).split('.');
  return (actions[noun]??'业务')+' · '+(verbs[verb]??'更新');
}

function showStatistics(context) {
  const {state,actor,route,filters,paged,matching,scopes,exportButton,shopName}=context;
  const orders=visibleOrders(state,actor), paid=orders.filter(row=>row.paidAt);
  const products=visibleProducts(state,actor);
  const stats=route.id;
  const matches=row=>matching(row, [row.name, row.id]);
  const aggregateRows=scopes().map(shop=>{
    const belongs=paid.filter(row=>row.shopId===shop.id);
    const pay=belongs.reduce((sum,row)=>sum+row.payAmount,0);
    const refunds=belongs.reduce((sum,row)=>sum+row.refundedAmount,0);
    return {id:shop.id,shopId:shop.id,name:shop.name,orders:belongs.length,pay,refunds,
      members:new Set(belongs.map(row=>row.buyerId)).size,products:products.filter(row=>row.shopId===shop.id).length};
  });
  const choices=filters({placeholder:'搜索门店或商品',shops:true,buttons:exportButton('visible')});
  const panels='<div class="kpi-grid admin-finance-kpis">'+
    kpi('实付订单',String(paid.length),'当前经营范围','笔')+
    kpi('成交净额',cash(paid.reduce((sum,row)=>sum+row.payAmount-row.refundedAmount,0)),'扣除已退款','净额','teal')+
    kpi('商品数',String(products.length),'当前维护范围','款','gold')+
    kpi('买家数',String(new Set(paid.map(row=>row.buyerId)).size),'按会员去重','人')+'</div>';
  if(stats.endsWith('goodsstatistics')){
    const items=products.map(product=>{
      const sold=paid.flatMap(order=>order.items.filter(item=>item.productId===product.id))
        .reduce((n,item)=>n+item.qty,0);
      return {...product,name:product.title,sold};
    }).filter(matches);
    return panels+card(choices+paged(items,rows=>table(['商品','经营门店','已售数量','剩余库存','状态'],rows.map(row=>
      [cell(row.title,row.id),html(shopName(row.shopId)),html(row.sold),html(row.variants.reduce((n,i)=>n+i.stock,0)),badge(row.status)]))));
  }
  if(stats.endsWith('deliverystaffstatistics')){
    const rows=orders.filter(item=>item.tracking?.company).reduce((map,order)=>{
      const key=order.shopId+':'+order.tracking.company;
      const record=map.get(key)??{name:order.tracking.company,shopId:order.shopId,shipped:0,complete:0};
      record.shipped++;
      if(order.status==='已完成')record.complete++;
      map.set(key,record);
      return map;
    },new Map());
    return panels+card(choices+paged([...rows.values()].filter(matches),items=>table(['配送服务商','门店','发货数','已收货'],items.map(row=>
      [html(row.name),html(shopName(row.shopId)),html(row.shipped),html(row.complete)]))));
  }
  const display=aggregateRows.filter(matches);
  return panels+card(choices+paged(display,rows=>table(['经营门店','交易数','买家数','在库商品款数','实付总额','退款额'],rows.map(row=>[
    cell(row.name,row.id),html(row.orders),html(row.members),html(row.products),cash(row.pay),cash(row.refunds)
  ]))));
}

function showBatch(context) {
  const {state,actor,filters,paged,matching,shopName,exportButton}=context;
  const orders=visibleOrders(state,actor).filter(order=>order.status==='待发货'&&order.fulfillment==='delivery'&&
    matching(order,[order.id,order.buyerName,shopName(order.shopId)]));
  return card(filters({placeholder:'搜索待配送订单',shops:true,
    buttons:btn('导入发货单','data-record="specialty" data-id="batch"','btn-primary')+exportButton('visible')})+
    paged(orders,rows=>table(['订单号','买家','经营门店','实付额','操作'],rows.map(row=>[html(row.id),html(row.buyerName),
      html(shopName(row.shopId)),cash(row.payAmount),itemBtn('查看','order',row.id)]),'当前没有可批量发货的订单。')));
}

function showProductImport(context) {
  const {state,actor,filters,paged,matching,shopName,exportButton}=context;
  const imported=visibleProducts(state,actor).filter(item=>item.importedAt&&matching(item,[item.title,item.id,item.brand]));
  return card(filters({placeholder:'搜索已导入商品或品牌',buttons:btn('导入销售商品','data-record="specialty" data-id="catalog-import"','btn-primary')+exportButton('visible')})+
    paged(imported,list=>table(['商品','所属门店','规格数','审核状态','导入时间','操作'],list.map(item=>[
      cell(item.title,item.id),html(shopName(item.shopId)),html(item.variants.length),badge(item.status),html(when(item.importedAt)),
      itemBtn('查看','product',item.id)
    ]),'尚未导入商品。上传 CSV 后，记录会进入本门店的平台审核队列。')));
}

function describeValue(field,value) {
  return value===undefined?'—':typeof value==='boolean'?value?'是':'否':value;
}
function businessRow(profile,record) {
  return profile.fields.slice(0,3).map(f=>html(describeValue(f,record.values?.[f.key])));
}
function relatedCatalog(context) {
  const {state,actor,route}=context;
  const products=visibleProducts(state,actor);
  if(route.id.endsWith('goodsbrand')){
    return [...new Set(products.map(product=>product.brand))].map(brand=>[brand,products.filter(p=>p.brand===brand).length]);
  }
  if(/goods(?:main)?category$/.test(route.id)){
    return state.categories.map(category=>[category.name,products.filter(p=>p.categoryId===category.id).length]);
  }
  if(/goodsattributes|goodsparams/.test(route.id)){
    return products.slice(0,6).map(product=>[product.title,product.variants.length]);
  }
  return [];
}

function showProfile(context) {
  const {route,filters,matching,paged,configRows,exportButton}=context;
  const profile=profileFor(route);
  const filter=filters({placeholder:'搜索'+route.name+'名称或业务参数',states:['启用','停用'],
    buttons:btn('新建'+route.name,'data-new-specialty','btn-primary')+
      btn('导入记录','data-record="specialty" data-id="import"')+exportButton('visible')});
  const rows=configRows().filter(item=>matching(item,[item.name,item.scope,item.note,...Object.values(item.values??{})]));
  const catalog=cataloguePattern.test(route.id)?relatedCatalog(context):[];
  const guide=catalog.length?'<section class="admin-section"><h3>当前商品字典</h3><p class="admin-callout">'+
    catalog.slice(0,6).map(([label,n])=>html(label)+' '+html(n)+' 款').join(' · ')+'</p></section>':'';
  return card('<p class="admin-callout">维护'+html(route.name)+'的'+html(profile.label)+'。配置以当前经营范围生效，可独立启停、筛选与导出。</p>'+
    guide+filter+paged(rows,items=>table([route.name+'名称',...profile.fields.slice(0,3).map(f=>f.label),'状态','更新时间','操作'],
      items.map(item=>[cell(item.name,item.scope),...businessRow(profile,item),badge(item.status),html(when(item.updatedAt)),itemBtn('编辑','specialty',item.id)]),
      '暂无已保存的'+route.name+'记录。可新建或导入 CSV。')));
}

function scopedMembers({state,actor}) {
  const authorized=new Set(visibleOrders(state,actor).map(item=>item.buyerId));
  return state.members.filter(member=>actor.role==='platform'||authorized.has(member.id));
}
function showMemberActions(context) {
  const {route,filters,paged,matching,exportButton}=context;
  const rows=scopedMembers(context).filter(member=>matching(member,[member.name,member.id,member.level]));
  return card(filters({placeholder:'搜索本经营范围的会员',buttons:exportButton('visible')})+
    paged(rows,list=>table(['会员','会员等级','标签','积分','操作'],list.map(member=>[
      cell(member.name,member.id),html(member.level),html((member.tags??[]).join('、')||'—'),
      html(member.points),itemBtn(/导出|查看/.test(route.name)?'查看':'办理','specialty','member:'+member.id)
    ]),'无关联会员。订单建立后会纳入该门店范围。')));
}

export function specialtyView(context) {
  const {route}=context;
  if(recordsPattern.test(route.id))return showLog(context,/baseexport$/.test(route.id));
  if(statsPattern.test(route.id))return showStatistics(context);
  if(route.id.endsWith('normalordersupload'))return showBatch(context);
  if(route.id.endsWith('physicalupload'))return showProductImport(context);
  if(memberActionPattern.test(route.id))return showMemberActions(context);
  if(['overview','product-submit','product-review','products','orders','refunds','finance','shops'].includes(route.view))return null;
  return showProfile(context);
}

function drawerForm(header,kind,id,fieldsHtml,submit='保存',extra='') {
  return {title:header,desc:'保存到当前经营范围',kind:'form',body:
    '<form class="admin-action-form" data-action-form="specialty"><input type="hidden" name="kind" value="'+html(kind)+'">'+
    '<input type="hidden" name="id" value="'+html(id??'')+'"><div class="admin-form-grid">'+fieldsHtml+'</div>'+
    '<p class="admin-form-error" role="alert" hidden></p><div class="admin-action-foot">'+extra+
    '<button class="btn" type="button" data-back-subpage>取消返回</button>'+
    '<button class="btn btn-primary" type="submit">'+html(submit)+'</button></div></form>'};
}
function inputFor(field,current) {
  const id='field-'+field.key;
  if(field.type==='select')return selectControl(field.label,id,[['','请选择'],...field.options.map(item=>[item,item])],current);
  if(field.type==='textarea')return '<label class="admin-field admin-field-full"><span>'+html(field.label)+'</span><textarea class="input admin-textarea" name="'+id+'" rows="3" maxlength="800">'+html(current)+'</textarea></label>';
  if(field.type==='checkbox')return '<label class="admin-check admin-field-full"><input type="checkbox" name="'+id+'"'+(current?' checked':'')+'> <span>'+html(field.label)+'</span></label>';
  return control(field.label,id,current??'',field.type,field.type==='number'?'min="0" step="0.01"':'maxlength="160"');
}

function csvForm(title,kind,headers,tips) {
  return drawerForm(title,kind,null,'<p class="admin-callout admin-field-full">'+html(tips)+'</p>'+
    '<p class="admin-callout admin-field-full"><strong>字段顺序</strong> '+html(headers.join('、'))+'</p>'+
    '<label class="admin-field admin-field-full"><span>选择 CSV 文件</span><input type="file" class="input" accept=".csv,text/csv" name="file"></label>'+
    '<label class="admin-field admin-field-full"><span>或粘贴 CSV 文本</span><textarea class="input admin-textarea" name="csv" rows="6" maxlength="50000"></textarea></label>','核验并导入');
}

export function specialtyRecord(context) {
  const {route,id,configRows}=context;
  const profile=profileFor(route);
  if(id==='batch')return csvForm('批量发货','ship-batch',['订单号','承运商','运单号'],'仅处理待发货配送订单。同批任意一行失败时整批回滚。');
  if(id==='catalog-import')return csvForm('导入销售商品','catalog-import',['商品名称','类目','品牌','规格','销售价（元）','库存'],
    '最多 60 行，类目可填写数码3C、品质家居、植萃个护或臻选食品。门店导入后进入平台审核。');
  if(id==='import')return csvForm('导入'+route.name,'import',['名称','适用范围','状态',...profile.fields.map(f=>f.label)],
    '最多 100 行，支持带表头的 UTF-8 CSV。同名记录按当前经营范围更新。');
  if(id?.startsWith('member:')){
    const member=scopedMembers(context).find(row=>row.id===id.slice(7));
    if(!member)return null;
    const basic='<div class="admin-field-full">'+fields([['会员',member.name],['编号',member.id],['当前等级',member.level],['积分',member.points]])+'</div>';
    if(/导出|查看/.test(route.name))return {title:'会员档案',desc:route.name,body:fields([['会员',member.name],['编号',member.id],['当前等级',member.level],['积分',member.points]])};
    const label=/标签/.test(route.name)?'新增标签':/手机号/.test(route.name)?'新手机号':/延期/.test(route.name)?'延长天数':/券/.test(route.name)?'优惠券编号':/短信/.test(route.name)?'短信正文':'处理内容';
    const picks=/券/.test(route.name)?selectControl(label,'value',[['','选择优惠券'],...context.state.coupons.filter(c=>c.active&&
      (context.actor.role==='platform'||c.shopId===context.actor.shopId)).map(c=>[c.id,c.title])]):control(label,'value','','text','required maxlength="120"');
    return drawerForm(route.name,'member',member.id,basic+picks,'提交处理');
  }
  const record=configRows().find(row=>row.id===id);
  const extra=record?'<button class="btn btn-danger-ghost" type="submit" name="archive" value="yes">归档</button>':'';
  return drawerForm((record?'编辑':'新建')+route.name,'save',record?.id,
    control('名称','name',record?.name??'','text','required maxlength="60"')+
    control('适用范围','scope',record?.scope??'','text','required maxlength="52"')+
    selectControl('状态','status',[['启用','启用'],['停用','停用']],record?.status??'启用')+
    profile.fields.map(field=>inputFor(field,record?.values?.[field.key])).join('')+
    '<label class="admin-field admin-field-full"><span>备注</span><textarea class="input admin-textarea" name="note" rows="3" maxlength="180">'+html(record?.note)+'</textarea></label>',
    '保存记录',extra);
}

export function parseCsv(source) {
  const input=String(source??'').replace(/^\uFEFF/,'');
  if(input.length>100000)throw new Error('导入文件过大。');
  const rows=[];
  let row=[], field='', quoted=false;
  for(let i=0;i<input.length;i++){
    const char=input[i];
    if(char==='"'){
      if(quoted&&input[i+1]==='"'){field+='"';i++;}
      else quoted=!quoted;
    }else if(char===','&&!quoted){row.push(field.trim());field='';}
    else if((char==='\r'||char==='\n')&&!quoted){
      if(char==='\r'&&input[i+1]==='\n')i++;
      row.push(field.trim());
      if(row.some(Boolean))rows.push(row);
      row=[];field='';
    }else field+=char;
  }
  if(quoted)throw new Error('CSV 引号未闭合。');
  row.push(field.trim());
  if(row.some(Boolean))rows.push(row);
  return rows;
}

async function csvFrom(data) {
  const file=data.get('file');
  const source=file?.size?await file.text():data.get('csv');
  const rows=parseCsv(source);
  if(!rows.length)throw new Error('请选择 CSV 文件或粘贴数据。');
  return rows;
}

export async function mutateSpecialty({route,actor,data,dispatch}) {
  const name=data.get('kind');
  if(name==='catalog-import'){
    const csv=await csvFrom(data);
    const rows=csv[0][0]==='商品名称'?csv.slice(1):csv;
    const products=rows.map(([title,categoryId,brand,label,price,stock])=>({
      title,categoryId,brand,variants:[{label,price:Math.round(Number(price)*100),stock:Number(stock)}]
    }));
    const result=await dispatch(actor,'product.import',{products});
    return '成功导入 '+result.length+' 款商品。';
  }
  if(name==='ship-batch'){
    const csv=await csvFrom(data);
    const rows=csv[0][0]==='订单号'?csv.slice(1):csv;
    const orders=rows.map(([orderId,company,waybill])=>({orderId,company,waybill}));
    const result=await dispatch(actor,'order.shipBatch',{orders});
    return '批量发货完成，共 '+result.length+' 单。';
  }
  if(name==='member'){
    await dispatch(actor,'member.maintain',{routeId:route.id,memberId:data.get('id'),value:data.get('value')});
    return '会员操作已保存。';
  }
  const profile=profileFor(route);
  if(name==='import'){
    const csv=await csvFrom(data);
    const rows=csv[0][0]==='名称'?csv.slice(1):csv;
    const input=rows.map(([name,scope,status,...fields])=>({name,scope,status:status||'启用',
      values:Object.fromEntries(profile.fields.map((field,index)=>[field.key,fields[index]]))}));
    const result=await dispatch(actor,'config.import',{routeId:route.id,rows:input});
    return '已保存 '+result.length+' 条业务记录。';
  }
  const id=data.get('id');
  if(data.get('archive')==='yes') {
    await dispatch(actor,'config.remove',{routeId:route.id,id});
    return '记录已归档。';
  }
  const values=Object.fromEntries(profile.fields.map(field=>[field.key,data.get('field-'+field.key)]));
  await dispatch(actor,'config.save',{...Object.fromEntries(data),routeId:route.id,values});
  return route.name+'记录已保存。';
}

