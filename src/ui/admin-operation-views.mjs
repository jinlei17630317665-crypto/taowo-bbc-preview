import * as operations from '../domain/operations.mjs';
import * as domain from '../domain/index.mjs';
import { badge, btn, card, cash, cell, control, fields, html, itemBtn, section, selectControl, table, when } from './admin-views.mjs';
import { actionForm, productTitle } from './admin-records.mjs';
import { operationsKind } from './admin-operations.mjs';

const assets = [
  ['assets/hero_retail.png','韬沃精选主图'],['assets/cat_digital.png','数码 3C'],['assets/cat_home.png','品质家居'],
  ['assets/cat_care.png','植萃个护'],['assets/cat_food.png','臻选食品']
];
const enabled = (active) => active !== false?'启用':'停用';
const yes = (value) => value ? '支持' : '关闭';
const asYuan = (value) => value == null ? '' : (Number(value)/100).toFixed(2);
const dateEntry = (value) => {
  if (!value || !Number.isFinite(Date.parse(value))) return '';
  const date=new Date(value);
  const pad=(num)=>String(num).padStart(2,'0');
  return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+'T'+pad(date.getHours())+':'+pad(date.getMinutes());
};
const addr = (value) => typeof value==='string' ? value : value?.detail ?? '';
const recordButton = (label,scope,id='') => btn(label,'data-operation-record="'+html(scope)+'" data-id="'+html(id)+'"');
const actionButton = (label,scope,id='') => btn(label,'data-operation-record="'+html(scope)+'" data-id="'+html(id)+'"','btn-primary');
const decisionButton = (label,action,id,css='') => btn(label,'data-operation-decision="'+html(action)+'" data-id="'+html(id)+'"',css);
const feet = (...buttons) => '<div class="admin-action-foot">'+buttons.join('')+'</div>';
const dialog = (title,desc,body,extra={}) => ({title,desc,body,...extra});
const scopeShopOptions = (ctx) => ctx.scopes().map(({id,name})=>[id,name]);
const platform = (ctx) => ctx.actor.role==='platform';
const categoryOptions = ({state}) => (state.categories??[]).map(({id,name})=>[id,name]);
const categoryName = (ctx,id) => ctx.state.categories?.find((row)=>row.id===id)?.name ?? id;
const shopCaption = (ctx,id) => id ? ctx.shopName(id) : '全平台';
const htmlCash = (value) => html(cash(value));
const smallText = (label,name,value='',constraint='maxlength="60" required') => control(label,name,value,'text',constraint);
const textarea = (label,name,value='',required=false) => '<label class="admin-field admin-field-full"><span>'+html(label)
  +'</span><textarea class="input admin-textarea" name="'+html(name)+'" rows="3" maxlength="240"'+(required?' required':'')+'>'
  +html(value)+'</textarea></label>';
const check = (label,name,checked) => '<label class="admin-check admin-field-full"><input type="checkbox" name="'+html(name)+'"'
  +(checked?' checked':'')+'> <span>'+html(label)+'</span></label>';
const hide = (name,value) => '<input type="hidden" name="'+html(name)+'" value="'+html(value)+'">';
const moneyField = (label,name,value,minimum='.01') => control(label,name,asYuan(value),'number','min="'+minimum+'" max="999999" step=".01" required');
const qtyField = (label,name,value,max=999999) => control(label,name,value,'number','min="0" max="'+max+'" step="1" required');
const period = (start,end) => [start,end].filter(Boolean).map(when).join(' – ') || '不限';

function scoped(ctx, exportName, field) {
  const select=operations[exportName] ?? domain[exportName];
  return typeof select==='function' ? select(ctx.state,ctx.actor) : ctx.state[field] ?? [];
}
const applications = (ctx) => scoped(ctx,'visibleApplications','applications');
const employees = (ctx) => scoped(ctx,'visibleStaff','staff');
const coupons = (ctx) => scoped(ctx,'visibleCoupons','coupons');
const promotions = (ctx) => scoped(ctx,'visiblePromotions','promotions');
const suppliers = (ctx) => (ctx.state.suppliers??[]);
const supplyProducts = (ctx) => scoped(ctx,'visibleSupplierProducts','supplierProducts');
const invoices = (ctx) => scoped(ctx,'visibleInvoices','invoices');
const supplySettlement = (ctx) => scoped(ctx,'supplierSettlement','supplierSettlement');
const merchantName = (ctx,id) => ctx.state.merchants?.find((row)=>row.id===id)?.name ?? id;
const supplierName = (ctx,id) => suppliers(ctx).find((row)=>row.id===id)?.name ?? id;

function list(ctx,{rows,headers,format,search=['name','id'],states,placeholder,shops=false,actions='',status=(row)=>row.status,empty,filterLabel}) {
  const matched=rows.filter((row)=>ctx.matching(row,search.map((key)=>typeof key==='function'?key(row):row[key]),status(row)));
  return card(ctx.filters({placeholder,states:states??[...new Set(rows.map(status).filter(Boolean))],shops,filterLabel,
    buttons:actions+ctx.exportButton('visible')})+ctx.paged(matched,(items)=>table(headers,items.map(format),empty)));
}
function applicationList(ctx) {
  return list(ctx,{rows:applications(ctx), headers:['申请主体','拟开通门店','联系人','联系电话','申请状态','操作'],
    placeholder:'搜索商户、门店或联系人',search:['name','shopName','contact','phone'],
    actions:actionButton('登记入驻申请','merchant-apply'),
    format:(row)=>[cell(row.name,row.id),cell(row.shopName,categoryName(ctx,row.categoryId)),html(row.contact),html(row.phone),
      badge(row.status),recordButton(row.status==='待审核'?'审核':'查看','application',row.id)]});
}
function merchantList(ctx) {
  const rows=(ctx.state.merchants??[]).filter((merchant)=>platform(ctx)||merchant.id===ctx.actor.merchantId);
  return list(ctx,{rows,headers:['商户','联系人','经营门店','账号','操作'],placeholder:'搜索商户或联系人',
    format:(row)=>[cell(row.name,row.id),html(row.contact??'—'),html(ctx.scopes().filter(({merchantId})=>merchantId===row.id).length),
      html(row.account??row.merchantAccount??'—'),recordButton('查看','merchant-info',row.id)]});
}
function shopList(ctx) {
  const rows=ctx.scopes().map((shop)=>({...shop,shopId:shop.id}));
  return list(ctx,{rows,headers:['门店','营业时间','营业地址','售后退货地址','配送方式','状态','操作'],
    search:['id','name','address','returnAddress'],placeholder:'搜索门店或地址',status:(row)=>enabled(row.active),
    format:(row)=>[cell(row.name,merchantName(ctx,row.merchantId)),html(row.hours),html(addr(row.address)),html(addr(row.returnAddress)||'待完善'),
      html([row.delivery?'配送':'',row.pickup?'自提':''].filter(Boolean).join(' / ')),badge(enabled(row.active)),recordButton('编辑门店','shop-edit',row.id)]});
}
function employeeList(ctx) {
  return list(ctx,{rows:employees(ctx),headers:['员工','所在门店','角色','登录账号','状态','操作'],status:(row)=>enabled(row.active),shops:true,
    search:['name','phone','account',(row)=>ctx.shopName(row.shopId)],placeholder:'搜索姓名、账号或门店',
    actions:actionButton('新增员工','staff-edit'),format:(row)=>[cell(row.name,row.phone),html(ctx.shopName(row.shopId)),
      html(row.role),html(row.account??row.phone),badge(enabled(row.active)),recordButton('编辑','staff-edit',row.id)]});
}
function couponList(ctx) {
  return list(ctx,{rows:coupons(ctx),headers:['优惠券','适用范围','使用门槛','优惠金额','生效时段','状态','操作'],status:(row)=>enabled(row.active),
    search:['title','name',(row)=>shopCaption(ctx,row.shopId)],placeholder:'搜索券名称或门店',shops:true,actions:actionButton('新建优惠券','coupon-edit'),
    format:(row)=>[cell(row.title??row.name,row.id),html(shopCaption(ctx,row.shopId)),htmlCash(row.threshold),htmlCash(row.discount),
      html(period(row.startsAt,row.endsAt)),badge(enabled(row.active)),
      recordButton('编辑','coupon-edit',row.id)+' '+decisionButton(row.active===false?'启用':'停用','coupon-toggle',row.id)]});
}
function promotionType(ctx) {
  if (/limitedtimesale$/.test(ctx.route.id)) return '限时特惠';
  if (/marketingsfulldiscount$/.test(ctx.route.id)) return '满折';
  if (/marketingsfullgift$/.test(ctx.route.id)) return '满赠';
  if (/marketingspluspricebuy$/.test(ctx.route.id)) return '加价购';
  if (/marketingpackage$/.test(ctx.route.id)) return '组合购';
  return '满减';
}
function promotionList(ctx) {
  const type=promotionType(ctx);
  const rows=promotions(ctx).filter((row)=>row.type===type);
  const condHeader=type==='限时特惠'?'活动商品':type==='组合购'?'组合条件':'使用门槛';
  return list(ctx,{rows,headers:['活动名称','适用范围',condHeader,'优惠规则','有效时段','状态','操作'],
    search:['title','giftName',(row)=>shopCaption(ctx,row.shopId)],shops:true,placeholder:'搜索活动名称或门店',
    actions:actionButton('新建'+type,'promotion-edit'),status:(row)=>enabled(row.active),
    format:(row)=>[cell(row.title,row.id),html(shopCaption(ctx,row.shopId)),
      type==='限时特惠'?html(productName(ctx,row.productId)):type==='组合购'?html('满 '+(row.bundleMinQty??2)+' 件'+(row.threshold?' / '+cash(row.threshold):'')):htmlCash(row.threshold),
      html(operations.describePromotion(row)),html(period(row.startsAt,row.endsAt)),badge(enabled(row.active)),
      recordButton('编辑','promotion-edit',row.id)+' '+decisionButton(row.active===false?'启用':'停用','promotion-toggle',row.id)]});
}
function couponRecordsList(ctx) {
  const scopedCoupons=new Map(coupons(ctx).map((item)=>[item.id,item]));
  const rows=(ctx.state.members??[]).flatMap((member)=>(member.coupons??[])
    .filter((claim)=>scopedCoupons.has(claim.couponId))
    .map((claim)=>({
      ...claim, memberId:member.id, memberName:member.name, coupon:scopedCoupons.get(claim.couponId),
      shopId:scopedCoupons.get(claim.couponId)?.shopId??''
    }))).sort((a,b)=>String(b.claimedAt??'').localeCompare(String(a.claimedAt??'')));
  return list(ctx,{rows,headers:['优惠券','适用门店','领取会员','发放来源','领取时间','使用状态','关联订单'],
    status:(row)=>row.status,shops:true,filterLabel:'券状态',placeholder:'搜索优惠券、会员或关联订单',
    search:['couponId','memberName','orderId','source',(row)=>row.coupon?.title,(row)=>shopCaption(ctx,row.shopId)],
    actions:actionButton('定向发券','coupon-issue'),
    empty:'暂无发券与领券记录，可点击“定向发券”或等待买家领券。',
    format:(row)=>[cell(row.coupon?.title??row.couponId,row.couponId),html(shopCaption(ctx,row.shopId)),
      cell(row.memberName,row.memberId),html(row.source??'商城领取'),html(when(row.claimedAt)),
      badge(row.status),row.orderId?itemBtn(row.orderId,'order',row.orderId):'—']});
}
function ugcCommentList(ctx) {
  const rows=(ctx.state.articles??[]).flatMap((article)=>(article.comments??[]).map((comment)=>({
    ...comment, articleId:article.id, articleTitle:article.title, articleKind:article.kind==='note'?'购物笔记':'品牌文章'
  }))).sort((a,b)=>String(b.createdAt??'').localeCompare(String(a.createdAt??'')));
  return list(ctx,{rows,headers:['评论内容 / 所属内容','评论会员','内容类型','发布时间','状态','操作'],
    placeholder:'搜索评论正文、作者或内容标题',search:['body','author','articleTitle','buyerId'],
    empty:'暂无笔记与文章评论。',
    format:(row)=>[cell(row.body,row.articleTitle),cell(row.author??authorName(ctx,row.buyerId),row.buyerId),
      html(row.articleKind),html(when(row.createdAt)),badge(row.status),
      (row.status!=='已驳回'?decisionButton('隐藏','comment-reject',row.articleId+'|'+row.id,'btn-danger-ghost'):'')
      +(row.status!=='已发布'?' '+decisionButton('公开','comment-approve',row.articleId+'|'+row.id):'')]});
}
function appearancePage(ctx) {
  const channel=appearanceChannel(ctx);
  const current=ctx.state.appearance?.[channel]??{};
  const title=channel==='pc'?'PC 商城':'移动 H5 商城';
  const preview=assets.some(([id])=>id===current.banner)?current.banner:assets[0][0];
  return '<div class="admin-appearance-grid" data-appearance-editor>'+card('<div class="panel-head"><h2>'+title+'装修</h2></div>'
    +actionForm({action:'ops:appearance-save',id:'',label:'发布商城装修',cancel:false,
      extra:'<a href="./store-'+channel+'.html" class="btn btn-sm">打开'+title+'</a>',markup:hide('channel',channel)
      +smallText('商城标题','title',current.title??'韬沃精选')
      +selectControl('主题配色','theme',[['blue','韬沃蓝'],['ice','冰蓝'],['teal','商务青绿']],current.theme??'blue')
      +selectControl('首页主图','banner',assets,preview)
      +(channel==='pc'
        ?selectControl('第二张轮播图','rotationBanner',[['','关闭轮播'],...assets],current.rotationBanner??'')
        +'<p class="admin-callout admin-field-full">选用不同于主图的素材后，首页提供两张图切换。</p>'
        :textarea('开屏公告（留空关闭）','openingNotice',current.openingNotice??''))
      +textarea('公告','notice',current.notice??'')}))
    +card('<div class="panel-head"><h2>实时预览效果</h2><span class="badge badge-blue" id="appearancePreviewTheme">'+html({blue:'韬沃蓝',ice:'冰蓝',teal:'商务青绿'}[current.theme??'blue']??'韬沃蓝')+'</span></div>'
      +'<img class="admin-banner-preview" id="appearancePreviewImg" src="./'+html(preview)+'" alt="">'
      +'<p class="thumb-title" id="appearancePreviewTitle" style="margin-top:12px">'+html(current.title??'韬沃精选')+'</p>'
      +'<p class="admin-callout" id="appearancePreviewNotice">'+html(current.notice||'暂无公告')+'</p>')+'</div>';
}
function appearanceChannel(ctx) { return /^wxapp\.pcmall/.test(ctx.route.id)?'pc':'h5'; }
function supplierList(ctx) {
  return list(ctx,{rows:suppliers(ctx),headers:['供应商主体','联系人','联系电话','账号','状态','操作'],
    search:['name','id','contact','phone','account'],status:(row)=>enabled(row.active),placeholder:'搜索供应商或账号',
    format:(row)=>[cell(row.name,row.id),html(row.contact??'—'),html(row.phone??'—'),html(row.account??'—'),
      badge(enabled(row.active)),recordButton('查看','supplier-info',row.id)]});
}
function supplierProducts(ctx,review) {
  const rows=supplyProducts(ctx).slice().sort((a,b)=>Number(b.status==='待平台审核')-Number(a.status==='待平台审核'));
  return list(ctx,{rows,headers:['供货商品','供应商','供货单价','供货库存','状态','操作'],
    placeholder:'搜索供货商品、编号或供应商',search:['id','title',(row)=>supplierName(ctx,row.supplierId)],
    actions:review?'':actionButton('登记供货商品','supplier-edit'),
    format:(row)=>[cell(row.title??row.name,row.id),html(supplierName(ctx,row.supplierId)),
      htmlCash(row.variants?.[0]?.cost),html((row.variants??[]).reduce((sum,v)=>sum+Number(v.stock),0)),badge(row.status),
      recordButton(review&&row.status==='待平台审核'?'审核':'查看','supplier-product',row.id)
      +(!review&&row.status!=='销售中'?' '+recordButton('编辑','supplier-edit',row.id):'')]});
}
function supplierFinancial(ctx) {
  const contract=supplySettlement(ctx);
  const rows=Array.isArray(contract)?contract:contract.rows??[];
  return list(ctx,{rows,headers:['供应商','关联订单','售出数量','退回数量','应付供货额','供货退款','供货净额','操作'],status:()=>null,
    search:['supplierId','supplierName'],placeholder:'搜索供应商或编号',format:(row)=>[
      cell(row.supplierName??supplierName(ctx,row.supplierId),row.supplierId),html(row.orderCount),html(row.soldQty),html(row.returnedQty),
      htmlCash(row.grossSupplyAmount),htmlCash(row.refundSupplyAmount),'<strong>'+htmlCash(row.netSupplyAmount)+'</strong>',
      recordButton('查看流水','supplier-settlement',row.supplierId)]});
}
function invoiceList(ctx) {
  return list(ctx,{rows:invoices(ctx),headers:['发票抬头 / 申请编号','关联订单','类型','开票金额','申请时间','状态','操作'],
    search:['title','id','orderId','taxNumber','email'],placeholder:'搜索抬头、订单号或申请编号',
    format:(row)=>[cell(row.title,row.id),html(row.orderId),html(row.type??'电子普通发票'),htmlCash(row.amount),
      html(when(row.createdAt)),badge(row.status),recordButton(row.status==='待开'?'审核':'查看','invoice',row.id)]});
}
const offlinePayments = ['线下转账','对公线下转账'];
const transferRows = (ctx) => domain.visibleOrders(ctx.state,ctx.actor).filter((order)=>offlinePayments.includes(order.payment));
function transferList(ctx) {
  const byParent = new Map();
  for (const order of transferRows(ctx)) {
    const key=order.parentId??order.id;
    if(!byParent.has(key))byParent.set(key,[]);
    byParent.get(key).push(order);
  }
  const rows=[...byParent.values()].map((orders)=>{
    const first=orders.find((row)=>row.transferStatus==='待审核')??orders[0];
    return {...first,transferTotal:orders.reduce((total,order)=>total+order.payAmount,0),size:orders.length};
  });
  return list(ctx,{rows,headers:['交易单号 / 买家','子订单','流水号','转账金额','凭证状态','操作'],
    status:(row)=>row.transferStatus,search:['parentId','id','buyerName','transferReference'],
    placeholder:'搜索交易号、买家或银行流水号',format:(order)=>[cell(order.parentId??order.id,order.buyerName??order.buyerId),
      html(order.size)+' 笔',html(order.transferReference??'—'),htmlCash(order.transferTotal),badge(order.transferStatus??'待提交'),
      recordButton(order.transferStatus==='待审核'?'核验':'查看','transfer',order.id)]});
}
const productName = (ctx,id) => productTitle(ctx.state.products?.find((row)=>row.id===id)??{}) ?? id ?? '—';

const lineage = (ctx) => ctx.route.id.includes('community') ? 'community' : 'enterprise';
const contentKind = (ctx) => ctx.route.id.includes('.ugc.') ? 'note' : 'article';
const authorName = (ctx,id) => ctx.state.members?.find((item)=>item.id===id)?.name ?? id;
function contentRows(ctx) { return (ctx.state.articles??[]).filter((row)=>row.kind===contentKind(ctx)); }
function contentList(ctx) {
  return list(ctx,{rows:contentRows(ctx),headers:['内容标题','作者','评论数','状态','操作'],
    search:['title','author'],placeholder:'搜索标题或作者',actions:actionButton('新建内容','content-edit'),
    format:(row)=>[cell(row.title,row.id),html(row.author??'—'),html(row.comments?.length??0),
      badge(row.status),recordButton(row.status==='待审核'?'审核':'查看','content',row.id)+' '+recordButton('编辑','content-edit',row.id)]});
}
function reviewRows(ctx) {
  return (ctx.state.reviews??[]).filter((row)=>platform(ctx)||ctx.actor.shopId===row.shopId);
}
function reviewList(ctx) {
  return list(ctx,{rows:reviewRows(ctx),headers:['商品 / 订单','购买会员','评分','评价摘要','状态','操作'],
    placeholder:'搜索评价、商品或订单',search:['id','orderId','body',(row)=>productName(ctx,row.productId)],
    format:(row)=>[cell(productName(ctx,row.productId),row.orderId),html(authorName(ctx,row.buyerId)),
      html(row.score)+' / 5',html(row.body),badge(row.status),recordButton(row.status==='待审核'?'审核':'查看','review',row.id)]});
}
function pointsList(ctx) {
  return list(ctx,{rows:ctx.state.pointProducts??[],headers:['积分商品','兑换积分','剩余库存','状态','操作'],status:(row)=>enabled(row.active),
    search:['id','title'],placeholder:'搜索积分商品',actions:actionButton('新增积分商品','point-edit'),
    format:(row)=>[cell(row.title,row.id),html(row.points)+' 积分',html(row.stock),badge(enabled(row.active)),
      recordButton('编辑','point-edit',row.id)]});
}
function pointsOrders(ctx) {
  return list(ctx,{rows:ctx.state.pointOrders??[],headers:['兑换订单','购买会员','兑换数量','使用积分','兑换时间','状态','操作'],
    search:['id','title','buyerId',(row)=>authorName(ctx,row.buyerId)],placeholder:'搜索订单、商品或会员',
    format:(row)=>[cell(row.title??row.productId,row.id),html(authorName(ctx,row.buyerId)),html(row.qty),html(row.points),
      html(when(row.createdAt)),badge(row.status),recordButton('查看','point-order',row.id)]});
}
const canEditCampaign = (ctx) => platform(ctx)||lineage(ctx)==='community';
function campaignRows(ctx) {
  return (ctx.state.campaigns??[]).filter((row)=>row.kind===lineage(ctx) &&
    (platform(ctx)||row.shopId===ctx.actor.shopId||row.shopId==null&&row.kind==='enterprise'));
}
function campaignList(ctx) {
  return list(ctx,{rows:campaignRows(ctx),headers:['活动','适用门店','商品数','活动折扣','生效时段','状态','操作'],
    search:['title','description','company',(row)=>shopCaption(ctx,row.shopId)],
    status:(row)=>enabled(row.active),placeholder:'搜索活动、企业或门店',actions:canEditCampaign(ctx)?actionButton('新建活动','campaign-edit'):'',
    format:(row)=>[cell(row.title,row.company??row.id),html(shopCaption(ctx,row.shopId)),html(row.productIds?.length??0),
      row.discountBps?html(row.discountBps/100)+'% 减免':'—',html(period(row.startAt,row.endAt)),
      badge(enabled(row.active)),recordButton(canEditCampaign(ctx)?'编辑':'查看','campaign-edit',row.id)]});
}
function campaignOrders(ctx) {
  const kind=lineage(ctx);
  const campaigns=new Map((ctx.state.campaigns??[]).map((record)=>[record.id,record]));
  const rows=domain.visibleOrders(ctx.state,ctx.actor).filter((order)=>order.campaignId &&
    (order.campaignType??campaigns.get(order.campaignId)?.kind)===kind);
  return list(ctx,{rows,headers:['经营订单','关联活动','履约门店','订单实付','下单时间','状态','操作'],
    shops:true,placeholder:'搜索订单、活动或门店',search:['id','parentId','buyerName',(row)=>campaigns.get(row.campaignId)?.title,
      (row)=>ctx.shopName(row.shopId)],
    format:(row)=>[cell(row.id,row.buyerName??row.buyerId),cell(campaigns.get(row.campaignId)?.title??row.campaignId,row.campaignId),
      html(ctx.shopName(row.shopId)),htmlCash(row.payAmount),html(when(row.createdAt)),badge(row.status),itemBtn('查看订单','order',row.id)]});
}
function memberRows(ctx) {
  if (platform(ctx)) return ctx.state.members??[];
  const buyers=new Set(domain.visibleOrders(ctx.state,ctx.actor).map(({buyerId})=>buyerId));
  return (ctx.state.members??[]).filter((row)=>buyers.has(row.id));
}
function memberList(ctx) {
  return list(ctx,{rows:memberRows(ctx),headers:['会员','等级','积分','成长值','账户状态','操作'],
    search:['id','name','level'],status:(row)=>enabled(row.active),placeholder:'搜索会员或等级',
    format:(row)=>[cell(row.name,row.id),html(row.level),html(row.points),html(row.growth),badge(enabled(row.active)),
      recordButton(platform(ctx)?'维护':'查看','member',row.id)]});
}
const localDate=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
const dateOnly=(value)=>value&&Number.isFinite(Date.parse(value))?localDate.format(new Date(value)):'—';
const memberExpiry=(row)=>[row.membershipExpiresAt,row.validUntil].filter(Boolean).sort().at(-1);
function memberLevelList(ctx) {
  return list(ctx,{rows:memberRows(ctx),headers:['会员','会员等级','会员有效期','可用积分','成长值','账户状态','操作'],
    search:['id','name','level'],status:(row)=>row.level,filterLabel:'会员等级',placeholder:'搜索会员名称或编号',
    format:(row)=>[cell(row.name,row.id),html(row.level),html(dateOnly(memberExpiry(row))),html(row.points),html(row.growth),
      badge(enabled(row.active)),recordButton('维护','member',row.id)]});
}
function memberRenewals(ctx) {
  return memberRows(ctx).flatMap((member)=>(member.renewals??[]).map((row)=>({...row,member})))
    .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
}
function membershipOrders(ctx) {
  return list(ctx,{rows:memberRenewals(ctx),headers:['付费记录','会员','购买方案','支付金额','支付时间','有效至','支付状态','操作'],
    search:['id','title',(row)=>row.member.id,(row)=>row.member.name],placeholder:'搜索付费记录、会员或方案',
    empty:'暂无付费记录，会员购买方案后将在此显示。',
    format:(row)=>[html(row.id),cell(row.member.name,row.member.id),html(row.title),htmlCash(row.amount),
      html(when(row.createdAt)),html(dateOnly(row.expiresAt)),badge(row.status),recordButton('查看','membership-order',row.id)]});
}
function memberPoints(ctx) {
  const orders=domain.visibleOrders(ctx.state,ctx.actor);
  const latestRefund=new Map();
  for (const refund of domain.visibleRefunds(ctx.state,ctx.actor)) {
    if (refund.status!=='退款完成') continue;
    const day=refund.updatedAt??refund.createdAt;
    if (day && (!latestRefund.has(refund.orderId)||day>latestRefund.get(refund.orderId))) latestRefund.set(refund.orderId,day);
  }
  const inOrder=(order,source,amount,createdAt,plan=false)=>({
    buyerId:order.buyerId, relatedId:order.id, source, amount, createdAt, record:'order', plan,
    direction:amount>0?'收入':'支出'
  });
  const ledger=orders.flatMap((order)=>{
    const log=[];
    if (order.pointDeduct>0) log.push(inOrder(order,'订单积分抵扣',-order.pointDeduct,order.createdAt));
    if (order.receiptPoints>0) log.push(inOrder(order,'订单收货奖励',order.receiptPoints,order.receivedAt));
    if (order.status==='已取消'&&order.cancelledAt&&(order.transferStatus==='已取消'||order.restoredPoints>0)) {
      if (order.pointDeduct>0) log.push(inOrder(order,'取消订单返还抵扣',order.pointDeduct,order.cancelledAt));
    }
    if (order.status==='已关闭（售后完成）'&&latestRefund.has(order.id)) {
      const completedAt=latestRefund.get(order.id);
      if (order.pointDeduct>0) log.push(inOrder(order,'全额退款返还抵扣',order.pointDeduct,completedAt));
      if (order.receiptPoints>0) log.push(inOrder(order,'全额退款撤回收货奖励',-order.receiptPoints,completedAt));
    }
    return log;
  });
  for(const redeem of ctx.state.pointOrders??[]) {
    ledger.push({buyerId:redeem.buyerId,relatedId:redeem.id,source:'积分兑换',note:redeem.title,amount:-redeem.points,
      direction:'支出',record:'point-order',createdAt:redeem.createdAt});
  }
  return ledger.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
}
function pointsLedger(ctx) {
  return list(ctx,{rows:memberPoints(ctx),headers:['会员','变动来源','关联单据','方向','积分变动','发生时间','操作'],
    search:['relatedId','source','note','buyerId',(row)=>authorName(ctx,row.buyerId)],placeholder:'搜索会员、单号或变动来源',
    status:(row)=>row.direction,filterLabel:'积分方向',empty:'暂无积分变动。确认收货、积分抵扣或积分兑换后可查看记录。',
    format:(row)=>[cell(authorName(ctx,row.buyerId),row.buyerId),cell(row.source,row.note),html(row.relatedId),html(row.direction),
      html((row.plan?'应撤回 ':'')+(row.amount>0?'+':'')+row.amount),html(when(row.createdAt)),
      row.record==='order'?itemBtn('查看订单','order',row.relatedId):recordButton('查看兑换','point-order',row.relatedId)]});
}

const layouts = {
  applications:applicationList, merchants:merchantList, shops:shopList, staff:employeeList, coupons:couponList,
  'coupon-records':couponRecordsList, promotions:promotionList, appearance:appearancePage, suppliers:supplierList,
  'supplier-products':(ctx)=>supplierProducts(ctx,false), 'supplier-review':(ctx)=>supplierProducts(ctx,true),
  'supplier-settlement':supplierFinancial, invoices:invoiceList, transfers:transferList,
  content:contentList, 'ugc-comments':ugcCommentList, reviews:reviewList, 'point-products':pointsList, 'point-orders':pointsOrders,
  campaigns:campaignList, 'campaign-orders':campaignOrders, members:memberList, 'member-levels':memberLevelList,
  'membership-orders':membershipOrders, 'points-ledger':pointsLedger
};
export function operationsView(ctx) {
  return layouts[operationsKind(ctx.actor.role,ctx.route.id)]?.(ctx) ?? null;
}
function businessForm(action,id,markup,label='保存',cancel='subpage') {
  return actionForm({action:'ops:'+action,id,markup,label,cancel});
}
function applicationForm(ctx) {
  return dialog('登记入驻申请','提交后进入平台入驻审核队列。',businessForm('merchant-apply','',
    smallText('商户主体名称','name')+smallText('联系人','contact','', 'maxlength="40" required')
    +control('联系电话','phone','','tel','pattern="1[0-9]{10}" title="请输入 11 位中国大陆手机号" maxlength="11" required')
    +smallText('营业执照或统一社会信用代码','license','','maxlength="32" required')
    +control('商家管理账号（可使用联系电话）','merchantAccount','','tel','pattern="1[0-9]{10}" title="请输入 11 位中国大陆手机号" maxlength="11"')
    +smallText('默认门店名称','shopName')+smallText('营业地址','address','', 'maxlength="120" required')
    +control('默认门店账号（可使用联系电话）','shopAccount','','tel','pattern="1[0-9]{10}" title="请输入 11 位中国大陆手机号" maxlength="11"')
    +selectControl('经营类目','categoryId',categoryOptions(ctx)),'提交申请'),{kind:'form'});
}
function applicationDetails(ctx,id) {
  const row=applications(ctx).find((item)=>item.id===id);
  if(!row)return null;
  return dialog('商户入驻审核',row.name,fields([
    ['申请编号',row.id],['经营类目',categoryName(ctx,row.categoryId)],['联系人',row.contact],['联系电话',row.phone],['经营资质',row.license??'—'],
    ['拟开通门店',row.shopName],['营业地址',row.address],['审核状态',row.status],['审核原因',row.reviewReason||'—'],
    ['商家管理账号',row.merchantAccount||'—'],['入驻门店账号',row.shopAccount||'—']
  ])+(row.status==='待审核'?feet(decisionButton('驳回申请','merchant-reject',id,'btn-danger-ghost'),
    decisionButton('通过并启用门店','merchant-approve',id,'btn-primary')):row.status==='已通过'
      ?feet('<a href="./login.html" class="btn btn-sm">前往账号登录</a>'):''));
}
function merchantDetails(ctx,id) {
  const row=ctx.state.merchants?.find((item)=>item.id===id&&(platform(ctx)||item.id===ctx.actor.merchantId));
  if(!row)return null;
  const shops=ctx.scopes().filter((item)=>item.merchantId===id);
  return dialog('商户主体',row.name,fields([['联系人',row.contact],['联系电话',row.phone],['管理账号',row.account??row.merchantAccount]])
    +section('关联门店',table(['门店','营业地址','操作'],shops.map((shop)=>[html(shop.name),html(addr(shop.address)),recordButton('配置','shop-edit',shop.id)]))));
}
function shopForm(ctx,id) {
  const row=ctx.scopes().find((item)=>item.id===id);
  if(!row)return null;
  return dialog('经营门店配置',row.name,businessForm('shop-save',id,
    smallText('门店名称','name',row.name)+smallText('营业时间','hours',row.hours,'maxlength="40" required')
    +smallText('营业地址','address',addr(row.address),'maxlength="120" required')
    +smallText('售后退货地址','returnAddress',addr(row.returnAddress)||addr(row.address),'maxlength="120" required')
    +check('支持送货上门','delivery',row.delivery)+check('支持到店自提','pickup',row.pickup)
    +(ctx.actor.role==='shop'?'':hide('canSetActive','1')+check('启用门店','active',row.active!==false)),'保存门店配置'),{kind:'form'});
}
function employeeForm(ctx,id) {
  const row=id?employees(ctx).find((item)=>item.id===id):null;
  if(id&&!row)return null;
  const roles=['店长','店员','履约','财务','商品运营'];
  return dialog(row?'编辑员工':'新增员工','员工账号的操作范围限定于所属门店。',
    businessForm('staff-save',row?.id??'',
      selectControl('所属门店','shopId',scopeShopOptions(ctx),row?.shopId??ctx.actor.shopId)
      +smallText('员工姓名','name',row?.name,'maxlength="40" required')
      +control('联系电话','phone',row?.phone??'','tel','pattern="1[0-9]{10}" title="请输入 11 位中国大陆手机号" maxlength="11" required')
      +control('登录账号（留空时使用联系电话）','account',row?.account??'','tel','pattern="1[0-9]{10}" title="请输入 11 位中国大陆手机号" maxlength="11"')
      +selectControl('角色','role',roles.map((name)=>[name,name]),row?.role??'店员')+check('启用账号','active',row?.active!==false),'保存员工'),{kind:'form'});
}
function datesForm(row,required=false) {
  return control('开始时间','startsAt',dateEntry(row?.startsAt),'datetime-local',required?'required':'')
    +control('结束时间','endsAt',dateEntry(row?.endsAt),'datetime-local',required?'required':'');
}
function couponForm(ctx,id) {
  const row=id?coupons(ctx).find((item)=>item.id===id):null;
  if (id&&!row)return null;
  return dialog(row?'编辑优惠券':'新建优惠券','保存后可在适用商城领取。',businessForm('coupon-save',row?.id??'',
    smallText('优惠券名称','title',row?.title??row?.name)
    +(platform(ctx)?selectControl('适用门店','shopId',[['','全平台'],...scopeShopOptions(ctx)],row?.shopId??''):hide('shopId',ctx.actor.shopId))
    +moneyField('订单使用门槛（元）','threshold',row?.threshold??12900,'0')+moneyField('抵扣金额（元）','discount',row?.discount??1000)
    +datesForm(row)+check('启用优惠券','active',row?.active!==false),'保存优惠券'),{kind:'form'});
}
function couponIssueForm(ctx) {
  const active=coupons(ctx).filter((item)=>item.active!==false);
  const targets=memberRows(ctx).filter((item)=>item.active!==false);
  return dialog('定向发券','将当前经营范围内可用优惠券发放至指定会员账户。',businessForm('coupon-issue','',
    selectControl('选择会员','memberId',targets.map((m)=>[m.id,m.name+'（'+m.level+'）']))
    +selectControl('选择优惠券','couponId',active.map((c)=>[c.id,(c.title??c.name)+' · '+shopCaption(ctx,c.shopId)]))
    +'<p class="admin-callout admin-field-full">发放后将立即进入会员卡包，并同步记录至发券记录。</p>','确认发券'),{kind:'form'});
}
function productOptions(ctx) {
  return domain.visibleProducts(ctx.state,ctx.actor).filter((row)=>row.status==='销售中').map(({id,...row})=>[id,productTitle(row)]);
}
function promotionForm(ctx,id) {
  const row=id?promotions(ctx).find((item)=>item.id===id):null;
  if(id&&!row)return null;
  const type=row?.type??promotionType(ctx);
  let specific='';
  if (type==='限时特惠') {
    specific=selectControl('活动商品','productId',productOptions(ctx),row?.productId??'')
      +control('固定特惠价（元，优先）','price',asYuan(row?.price),'number','min=".01" max="999999" step=".01"')
      +control('立减金额（元，未填特惠价时使用）','discount',row?.price==null?asYuan(row?.discount??2000):'','number','min=".01" max="999999" step=".01"');
  } else if (type==='满折') {
    specific=moneyField('订单门槛（元）','threshold',row?.threshold??30000,'0')
      +control('折扣比例（10–99，如 90 表示 9 折）','discountRate',row?.discountRate??90,'number','min="10" max="99" step="1" required');
  } else if (type==='满赠') {
    specific=moneyField('订单门槛（元）','threshold',row?.threshold??25000,'0')
      +smallText('赠品名称','giftName',row?.giftName??'','maxlength="80" required');
  } else if (type==='加价购') {
    specific=moneyField('订单门槛（元）','threshold',row?.threshold??29900,'0')
      +smallText('换购商品名称','giftName',row?.giftName??'','maxlength="80" required')
      +moneyField('换购加价（元）','addPrice',row?.addPrice??1990);
  } else if (type==='组合购') {
    specific=qtyField('组合起购件数（2–20 件）','bundleMinQty',row?.bundleMinQty??2,20)
      +moneyField('组合门槛金额（元，0 表示不限）','threshold',row?.threshold??0,'0')
      +moneyField('组合立省金额（元）','discount',row?.discount??2500);
  } else {
    specific=moneyField('订单门槛（元）','threshold',row?.threshold??15000,'0')
      +moneyField('满足条件减免（元）','discount',row?.discount??2000);
  }
  return dialog(row?'编辑'+type:'新建'+type,'活动达到生效时段后，优惠将同步展示在买家端并自动参与结算。',
    businessForm('promotion-save',row?.id??'',hide('type',type)+smallText('活动名称','title',row?.title)
      +(platform(ctx)?selectControl('适用门店','shopId',[['','全平台'],...scopeShopOptions(ctx)],row?.shopId??''):hide('shopId',ctx.actor.shopId))
      +specific+datesForm(row,true)+check('启用活动','active',row?.active!==false),'保存活动'),{kind:'form'});
}
function supplierInfo(ctx,id) {
  const row=suppliers(ctx).find((item)=>item.id===id);
  if(!row)return null;
  return dialog('供应商档案',row.name,fields([['联系人',row.contact],['联系电话',row.phone],['供应商账号',row.account],
    ['经营状态',enabled(row.active)],['供货商品',supplyProducts(ctx).filter((item)=>item.supplierId===id).length]]));
}
function supplierProductDetails(ctx,id) {
  const row=supplyProducts(ctx).find((item)=>item.id===id);
  if(!row)return null;
  return dialog('供货商品审核',row.title,fields([['供货编号',row.id],['供货主体',supplierName(ctx,row.supplierId)],
    ['品牌',row.brand],['销售类目',categoryName(ctx,row.categoryId)],['审核状态',row.status],['审核意见',row.reviewReason]])
    +section('供货规格',table(['规格','建议售价','供货价','可售库存'],(row.variants??[]).map((variant)=>[
      html(variant.label),htmlCash(variant.price),htmlCash(variant.cost),html(variant.stock)])))
    +(row.status==='待平台审核'?feet(decisionButton('驳回供货','supplier-reject',id,'btn-danger-ghost'),
      decisionButton('通过供货审核','supplier-approve',id,'btn-primary')):''));
}
export function supplierVariant(variant,index,locked=false) {
  return '<fieldset class="admin-variant"><legend class="admin-sr">供货规格 '+(index+1)+'</legend>'
    +'<div class="admin-variant-head"><span data-variant-title>供货规格 '+(index+1)+'</span>'
    +(locked?'':btn('移除','data-remove-variant','btn-danger-ghost'))+'</div>'+hide('variantId',variant?.id??'')
    +'<div class="admin-variant-grid admin-variant-grid-4">'
    +smallText('规格名称','variantLabel',variant?.label??(index===0&&!variant?.id?'标准规格':''),'maxlength="40" required')
    +moneyField('建议售价（元）','price',variant?.price)+moneyField('供货价（元）','cost',variant?.cost)
    +qtyField('供货库存','stock',variant?.stock??0)+'</div></fieldset>';
}
function supplierEditForm(ctx,id) {
  const row=id?supplyProducts(ctx).find((item)=>item.id===id):null;
  if(id&&!row)return null;
  const rows=row?.variants?.length?row.variants:[null];
  return dialog(row?'编辑供货商品':'登记供货商品','录入供货价、建议售价与可售库存。',
    businessForm('supplier-save',row?.id??'',selectControl('供应商','supplierId',suppliers(ctx).map(({id,name})=>[id,name]),row?.supplierId)
      +smallText('供货商品名称','title',row?.title)
      +smallText('品牌','brand',row?.brand,'maxlength="36" required')
      +selectControl('销售类目','categoryId',categoryOptions(ctx),row?.categoryId)
      +'<div class="admin-field-full admin-variants-block"><div class="admin-variants-head"><span>供货规格与库存</span>'
      +(rows.length>=20?'':btn('添加规格','data-add-supplier-variant'))+'</div><div id="adminSupplierVariants">'
      +rows.map((variant,index)=>supplierVariant(variant,index,Boolean(variant?.id))).join('')+'</div></div>','提交供货审核'),{kind:'form'});
}
function selectSupply(ctx) {
  const registered=new Set((ctx.state.products??[]).filter((row)=>row.shopId===ctx.actor.shopId)
    .map((row)=>row.supplierProductId).filter(Boolean));
  const rows=supplyProducts(ctx).filter((row)=>row.status==='销售中');
  return dialog('门店代销选品','平台审核通过后，门店可将供货商品引入商城。',table(
    ['供货商品','供货单价','供货库存','操作'],rows.map((row)=>[cell(row.title,supplierName(ctx,row.supplierId)),
      htmlCash(row.variants?.[0]?.cost),html((row.variants??[]).reduce((sum,v)=>sum+Number(v.stock),0)),
      registered.has(row.id)?badge('已引入'):recordButton('引入代销','supplier-import',row.id)]),'暂无可引入的供货商品。'));
}
function supplierImportForm(ctx,id) {
  const row=supplyProducts(ctx).find((item)=>item.id===id&&item.status==='销售中');
  if (!row)return null;
  return dialog('引入代销商品',row.title,businessForm('supplier-import',id,hide('shopId',ctx.actor.shopId)
    +control('在建议售价上加价（%）','markup','20','number','min="0" max="100" step=".01" required')
    +'<p class="admin-callout admin-field-full">引入后显示在本店商品中，订单占用该供应商规格库存。</p>','确认引入代销'),{kind:'form'});
}
function supplierSettlementDetails(ctx,id) {
  const result=supplySettlement(ctx);
  const rows=Array.isArray(result)?result:result.rows??[];
  const row=rows.find((i)=>i.supplierId===id);
  const detail=(row?.details??result.details??[]).filter((entry)=>!entry.supplierId||entry.supplierId===id);
  if(!row)return null;
  return dialog('供货结算明细',supplierName(ctx,id),fields([['供货净额',cash(row.netSupplyAmount)],['售出数量',row.soldQty],
    ['供货退款金额',cash(row.refundSupplyAmount)],['退回数量',row.returnedQty]])
    +section('关联订单流水',table(['订单 / 商品','销售 / 退回','供货单价','供货净额'],detail.map((entry)=>[
      cell(entry.orderId,entry.title),html(entry.qty)+' / '+html(entry.returnedQty),htmlCash(entry.unitCost),htmlCash(entry.netSupplyAmount)])
    )));
}
function invoiceDetails(ctx,id) {
  const row=invoices(ctx).find((item)=>item.id===id);
  if(!row)return null;
  const order=domain.visibleOrders(ctx.state,ctx.actor).find((item)=>item.id===row.orderId);
  const limit=order?domain.invoiceLimits(ctx.state,ctx.actor,row.orderId):null;
  return dialog('电子发票审核',row.title,fields([['关联订单',row.orderId],['发票类型',row.type],['发票抬头',row.title],
    ['税号',row.taxNumber??'—'],['收票邮箱',row.email],['申请金额',cash(row.amount)],['申请日期',when(row.createdAt)],['审核状态',row.status],
    ['发票号码',row.number??row.invoiceNumber??'—'],['驳回原因',row.reason??row.reviewReason??'—']])
    +(limit?section('订单开票金额核对',fields([['实付净额',cash(limit.netAmount)],['已开金额',cash(limit.issuedAmount)],
      ['待开发票占用',cash(limit.reservedInvoices)],['售后占用',cash(limit.reservedRefunds)],['剩余可申请额度',cash(limit.availableAmount)]])):'')
    +(row.status==='待开'?feet(decisionButton('驳回开票','invoice-reject',id,'btn-danger-ghost'),
      decisionButton('审核并开票','invoice-approve',id,'btn-primary')):''));
}
function transferDetails(ctx,id) {
  const rows=transferRows(ctx);
  const row=rows.find((item)=>item.id===id);
  if(!row)return null;
  const orders=row.parentId?rows.filter((item)=>item.parentId===row.parentId):[row];
  const paid=orders.reduce((sum,order)=>sum+order.payAmount,0);
  return dialog('线下转账凭证核验',row.parentId??row.id,fields([
    ['购买会员',row.buyerName??row.buyerId],['支付方式',row.payment],['银行流水号',row.transferReference],
    ['应收转账金额',cash(paid)],['凭证状态',row.transferStatus],['审核意见',row.transferReason]
  ])+section('关联子订单',table(['订单号','履约门店','订单金额','当前状态'],orders.map((order)=>[
    html(order.id),html(ctx.shopName(order.shopId)),htmlCash(order.payAmount),badge(order.status)])))
    +(row.transferStatus==='待审核'&&row.status==='待付款'?feet(
    decisionButton('驳回凭证','transfer-reject',id,'btn-danger-ghost'),decisionButton('核验通过','transfer-approve',id,'btn-primary')):''));
}
function contentDetails(ctx,id) {
  const row=contentRows(ctx).find((item)=>item.id===id);
  if(!row)return null;
  return dialog('内容审核',row.title,fields([['作者',row.author],['状态',row.status],['审核意见',row.reason||row.reviewReason||'—'],['正文',row.body]])
    +section('读者评论',table(['评论','状态','操作'],(row.comments??[]).map((comment)=>[
      cell(comment.body,comment.author??comment.buyerId),badge(comment.status),
      (comment.status!=='已驳回'?decisionButton('隐藏','comment-reject',row.id+'|'+comment.id,'btn-danger-ghost'):'')
      +(comment.status!=='已发布'?' '+decisionButton('公开','comment-approve',row.id+'|'+comment.id):'')
    ]),'暂无评论。'))
    +feet(row.status==='已驳回'?'':decisionButton(row.status==='已发布'?'撤下内容':'驳回内容','content-reject',id,'btn-danger-ghost'),
      row.status==='已发布'?'':decisionButton('审核并公开','content-approve',id,'btn-primary')));
}
function contentEdit(ctx,id) {
  const row=id?contentRows(ctx).find((item)=>item.id===id):null;
  if(id&&!row)return null;
  return dialog(row?'编辑内容':'新建内容',contentKind(ctx)==='note'?'社区笔记':'商城文章',businessForm('content-save',row?.id??'',
    hide('kind',contentKind(ctx))+smallText('内容标题','title',row?.title)
    +selectControl('封面','image',assets,row?.image??assets[0][0])
    +textarea('正文','body',row?.body,true)
    +check('直接发布','publish',row?.status==='已发布'),'保存内容'),{kind:'form'});
}
function reviewDetails(ctx,id) {
  const row=reviewRows(ctx).find((item)=>item.id===id);
  if(!row)return null;
  return dialog('商品评价审核',productName(ctx,row.productId),fields([['商品',productName(ctx,row.productId)],['关联订单',row.orderId],
    ['购买会员',authorName(ctx,row.buyerId)],['评价分数',row.score],['审核状态',row.status],['评价内容',row.body],
    ['审核意见',row.reason||row.reviewReason||'—']])+(row.image?'<img class="admin-review-preview" src="'+html(row.image)+'" alt="买家评价附图">':'')
    +feet(row.status==='已驳回'?'':decisionButton(row.status==='已发布'?'隐藏评价':'驳回评价','review-reject',id,'btn-danger-ghost'),
      row.status==='已发布'?'':decisionButton('审核并公开','review-approve',id,'btn-primary')));
}
function pointsEdit(ctx,id) {
  const row=id?ctx.state.pointProducts?.find((item)=>item.id===id):null;
  if(id&&!row)return null;
  return dialog(row?'编辑积分商品':'新增积分商品','发布后可在买家积分商城兑换。',businessForm('point-product-save',row?.id??'',
    smallText('积分商品名称','title',row?.title)+selectControl('商品主图','image',assets,row?.image??assets[2][0])
    +qtyField('兑换积分','points',row?.points??150)+qtyField('可兑换数量','stock',row?.stock??10)
    +check('启用兑换','active',row?.active!==false),'保存积分商品'),{kind:'form'});
}
const pointCarriers = [['顺丰速运','顺丰速运'],['京东物流','京东物流'],['中通快递','中通快递'],['圆通速递','圆通速递']];
function pointOrder(ctx,id) {
  const row=ctx.state.pointOrders?.find((item)=>item.id===id);
  if(!row)return null;
  let fulfill='';
  if (platform(ctx) && row.status==='待发货') {
    fulfill=section('出库发货',businessForm('point-order-ship',row.id,
      selectControl('承运商','company',pointCarriers)
      +control('物流单号','waybill','','text','autocomplete="off" minlength="6" maxlength="26" pattern="[A-Za-z0-9\\-]{6,26}" required'),
      '确认发货',false));
  } else if (platform(ctx) && row.status==='已发货') {
    fulfill=feet(decisionButton('标记已签收完成','point-order-complete',row.id,'btn-primary'));
  }
  const strip='<div class="admin-record-strip"><div>'+cell(row.title,row.id)+'</div>'+badge(row.status)+'</div>';
  return dialog('积分兑换订单',row.id,strip+section('兑换信息',fields([['购买会员',authorName(ctx,row.buyerId)],
    ['兑换数量',row.qty+' 件'],['使用积分',row.points+' 积分'],['收货地址',row.address],['兑换时间',when(row.createdAt)],
    ['承运商',row.tracking?.company],['物流单号',row.tracking?.waybill],
    ['发货时间',when(row.shippedAt)],['完成时间',when(row.completedAt)]]))+fulfill);
}
function campaignEdit(ctx,id) {
  const row=id?campaignRows(ctx).find((item)=>item.id===id):null;
  if(id&&!row)return null;
  const kind=lineage(ctx);
  if (!canEditCampaign(ctx)) return row ? dialog('企业内购活动',row.title,fields([
    ['企业',row.company],['活动说明',row.description],['生效时段',period(row.startAt,row.endAt)],['状态',enabled(row.active)]
  ])) : null;
  return dialog(row?'编辑活动':'新建活动',kind==='enterprise'?'企业内购':'社区团购',businessForm('campaign-save',row?.id??'',
    hide('kind',kind)+smallText('活动名称','title',row?.title)
    +(platform(ctx)?selectControl('关联门店','shopId',[['','全平台'],...scopeShopOptions(ctx)],row?.shopId??''):hide('shopId',ctx.actor.shopId))
    +(kind==='enterprise'?smallText('企业名称','company',row?.company,'maxlength="60"'):qtyField('成团人数','minimum',row?.minimum??2,1000))
    +control('活动减免比例（%）','discountPercent',row?.discountBps?row.discountBps/100:0,'number','min="0" max="100" step=".01"')
    +control('开始时间','startAt',dateEntry(row?.startAt),'datetime-local')
    +control('结束时间','endAt',dateEntry(row?.endAt),'datetime-local')
    +textarea('活动说明','description',row?.description,true)
    +'<fieldset class="admin-choice admin-field-full"><legend>活动商品</legend><div>'+productOptions(ctx).map(([id,name])=>'<label><input type="checkbox" name="productIds" value="'+html(id)+'"'
      +((row?.productIds??[]).includes(id)?' checked':'')+'> '+html(name)+'</label>').join('')+'</div></fieldset>'
    +check('启用活动','active',row?.active!==false),'保存活动'),{kind:'form'});
}
function memberRecord(ctx,id) {
  const row=memberRows(ctx).find((item)=>item.id===id);
  if(!row)return null;
  const data=fields([['会员等级',row.level],['会员有效期',dateOnly(memberExpiry(row))],
    ['当前积分',row.points],['成长值',row.growth],['账户状态',enabled(row.active)]]);
  const levels=['普通会员','VIP','SVIP','企业会员'];
  return dialog('会员详情',row.name,data+(platform(ctx)?section('账号维护',businessForm('member-update',id,
    selectControl('会员等级','level',levels.map((level)=>[level,level]),row.level)+check('启用账号','active',row.active!==false),'保存会员状态',false)):''));
}
function membershipOrder(ctx,id) {
  const row=memberRenewals(ctx).find((item)=>item.id===id);
  if(!row)return null;
  return dialog('会员付费记录',row.id,fields([['购买会员',row.member.name],['购买方案',row.title],
    ['支付金额',cash(row.amount)],['支付状态',row.status],['支付时间',when(row.createdAt)],['会员有效至',dateOnly(row.expiresAt)]]));
}
const records = {
  'merchant-apply':applicationForm,'application':applicationDetails,'merchant-info':merchantDetails,'shop-edit':shopForm,
  'staff-edit':employeeForm,'coupon-edit':couponForm,'coupon-issue':couponIssueForm,'promotion-edit':promotionForm,'supplier-info':supplierInfo,
  'supplier-product':supplierProductDetails,'supplier-edit':supplierEditForm,'supplier-selection':selectSupply,'supplier-import':supplierImportForm,
  'supplier-settlement':supplierSettlementDetails,invoice:invoiceDetails,transfer:transferDetails,content:contentDetails,'content-edit':contentEdit,
  review:reviewDetails,'point-edit':pointsEdit,'point-order':pointOrder,'campaign-edit':campaignEdit,member:memberRecord,
  'membership-order':membershipOrder
};
const recordScopes = {
  applications:['merchant-apply','application'],merchants:['merchant-info','shop-edit'],shops:['shop-edit'],staff:['staff-edit'],
  coupons:['coupon-edit'],'coupon-records':['coupon-issue'],promotions:['promotion-edit'],suppliers:['supplier-info'],
  'supplier-products':['supplier-product','supplier-edit'],'supplier-review':['supplier-product'],
  'supplier-settlement':['supplier-settlement'],invoices:['invoice'],transfers:['transfer'],content:['content','content-edit'],
  'ugc-comments':[],reviews:['review'],'point-products':['point-edit'],'point-orders':['point-order'],campaigns:['campaign-edit'],members:['member'],
  'member-levels':['member'],'membership-orders':['membership-order'],'points-ledger':['point-order']
};
export function operationsRecord(ctx,kind,id) {
  const surface=operationsKind(ctx.actor.role,ctx.route.id);
  const eligible=recordScopes[surface]?.includes(kind)
    || ctx.actor.role==='shop'&&ctx.route.view==='product-submit'&&['supplier-selection','supplier-import'].includes(kind);
  return eligible ? records[kind]?.(ctx,id) ?? null : null;
}
const confirmCopy = {
  'merchant-approve':'通过并启用门店','merchant-reject':'驳回入驻申请','supplier-approve':'通过供货审核',
  'supplier-reject':'驳回供货商品','invoice-approve':'审核并开票','invoice-reject':'驳回开票申请',
  'transfer-approve':'核验转账凭证','transfer-reject':'驳回转账凭证',
  'content-approve':'审核并公开','content-reject':'驳回内容','review-approve':'审核并公开评价','review-reject':'驳回评价',
  'comment-approve':'公开评论','comment-reject':'隐藏评论','point-order-complete':'确认积分订单已完成'
};
export function operationDecision(ctx,action,id) {
  if (action==='coupon-toggle'||action==='promotion-toggle') {
    const row=(action==='coupon-toggle'?coupons(ctx):promotions(ctx)).find((item)=>item.id===id);
    if(!row)return null;
    const next=row.active===false;
    const actionTitle=next?'启用':'停用';
    return dialog(actionTitle+(action==='coupon-toggle'?'优惠券':'活动'),row.title??row.name,businessForm(action,id,
      (next?hide('active','on'):'')+'<p class="admin-callout admin-field-full">确认后会实时更新买家端可用优惠。</p>',actionTitle,'modal'),{modal:true});
  }
  if (!Object.hasOwn(confirmCopy,action)) return null;
  const title=confirmCopy[action];
  let fields='';
  if (action.endsWith('-reject')) fields=textarea('处理原因','reason','',true);
  if (action==='invoice-approve') fields=smallText('发票号码（可选）','number','','maxlength="48" placeholder="留空自动生成"');
  if (!fields) fields='<p class="admin-callout admin-field-full">确认后将更新单据状态，并同步相关业务页面。</p>';
  return dialog(title,id,businessForm(action,id,fields,title,'modal'),{modal:true});
}
