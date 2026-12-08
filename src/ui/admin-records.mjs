import { btn, cash, badge, cell, control, fields, html, section, selectControl, table, when } from './admin-views.mjs';
import { categories } from '../seed/catalog.mjs';

const categoryOptions = categories.map(({id,name})=>[id,name]);
export const productTitle = (product) => product.title ?? product.name;
export const productCategory = (product) => categories.find(({id})=>id===(product.categoryId ?? product.category))?.name ?? product.categoryId ?? product.category;
const carriers = [['顺丰速运','顺丰速运'],['京东物流','京东物流'],['中通快递','中通快递'],['圆通速递','圆通速递'],['申通快递','申通快递']];
const itemQty = (item) => item.quantity ?? item.qty ?? 1;

function reasonField(label='处理原因') {
  return '<label class="admin-field admin-field-full"><span>'+label+'</span><textarea class="input admin-textarea" name="reason" rows="3" maxlength="240" required></textarea></label>';
}
function errorMarkup() {
  return '<p class="admin-form-error" role="alert" hidden></p>';
}
export function actionForm({action,id,markup,label,submitClass='btn-primary',cancel='subpage',extra=''}) {
  const cancelBtn=cancel==='subpage'?'<button class="btn" type="button" data-back-subpage>取消返回</button>'
    :cancel==='modal'?'<button class="btn" type="button" data-close-modal>取消</button>':'';
  return '<form class="admin-action-form" data-action-form="'+action+'">'
    +'<input type="hidden" name="id" value="'+html(id)+'"><div class="admin-form-grid">'+markup+'</div>'+errorMarkup()
    +'<div class="admin-action-foot">'+extra+cancelBtn+'<button class="btn '+submitClass+'" type="submit">'+html(label)+'</button></div></form>';
}
function decisionBar(kind,id,positive,negative) {
  return '<div class="admin-action-foot">'+(negative?btn(negative,'data-decision="'+kind+':no" data-id="'+html(id)+'"','btn-danger-ghost'):'')
    +btn(positive,'data-decision="'+kind+':yes" data-id="'+html(id)+'"','btn-primary')+'</div>';
}
const dialogValue = (title,desc,body,extra={}) => ({title,desc,body,...extra});
const thumb = (product) => product.image ? '<img src="'+html(product.image)+'" alt="" width="48" height="48">' : '';
export function productDetails(product,actor,shopName) {
  return dialogValue(actor.role==='platform' && product.status==='待平台审核'?'商户商品审核':'商品详情',product.id,
    '<div class="admin-record-strip">'+thumb(product)+'<div>'+cell(productTitle(product),shopName(product.shopId))+'</div>'+badge(product.status)+'</div>'
    +section('商品资料',fields([['销售类目',productCategory(product)],['品牌',product.brand],['提交时间',when(product.updatedAt??product.createdAt)],
      ['审核意见',product.reviewNote??product.reviewReason??product.reason??'—'],['商品说明',product.description??'—']]))
    +section('商品规格',table(['规格','售价','可售库存'],(product.variants??[]).map((variant)=>[
      html(variant.label??variant.name),cash(variant.price),html(variant.stock)])))
    +(actor.role==='platform'&&product.status==='待平台审核'?decisionBar('product-review',product.id,'审核通过并上架','驳回商品'):'')
    +(((actor.role==='shop' && product.status!=='待平台审核' && !product.supplierProductId)
      || (actor.role==='platform' && product.shopId==='self'))?'<div class="admin-action-foot">'
      +btn(actor.role==='platform'?'编辑商品':'编辑并重新提交','data-edit-product="'+html(product.id)+'"','btn-primary')+'</div>':''));
}
export function productForm(existing,ownPlatform=false) {
  const variantRows=existing?.variants??[];
  const source=variantRows.length?variantRows:[{}];
  const variantMarkup=source.map((variant,index)=>variantFields(index+1,variant,Boolean(variant.id))).join('');
  return dialogValue(existing?'编辑商品':(ownPlatform?'新建自营商品':'新建商品'),
    ownPlatform?'平台自营商品保存后同步到 PC 与 H5 商城。':'提交后由平台审核，通过后同步到 PC 与 H5 商城。',
    actionForm({action:ownPlatform?'product-platform-save':'product-submit',id:existing?.id??'',label:ownPlatform?'保存自营商品':'提交平台审核',markup:
      control('商品名称','title',existing?productTitle(existing):'','text','maxlength="60" required')
      +selectControl('销售类目','categoryId',categoryOptions,existing?.categoryId??existing?.category??'')
      +control('品牌','brand',existing?.brand??'','text','maxlength="36" required')
      +'<label class="admin-field admin-field-full"><span>商品说明</span><textarea class="input admin-textarea" name="description" rows="3" maxlength="220">'+html(existing?.description??'')+'</textarea></label>'
      +'<div class="admin-field-full admin-variants-block"><div class="admin-variants-head"><span>商品规格与库存</span>'
      +(source.length>=20?'':btn('添加规格','data-add-variant'))+'</div><div id="adminVariants">'+variantMarkup+'</div></div>'
    }),{kind:'form'});
}
export function variantFields(index,variant={},locked=false) {
  return '<fieldset class="admin-variant"><legend class="admin-sr">规格 '+index+'</legend>'
    +'<div class="admin-variant-head"><span data-variant-title>规格 '+index+'</span>'
    +(locked?'':btn('移除','data-remove-variant','btn-danger-ghost'))+'</div>'
    +'<input type="hidden" name="variantId" value="'+html(variant.id??'')+'">'
    +'<div class="admin-variant-grid">'
    +control('规格名称','variant',variant.label??variant.name??(index===1&&!variant.id?'标准规格':''),'text','maxlength="36" required')
    +control('销售单价（元）','price',variant.price==null?'':(variant.price/100).toFixed(2),'number','min=".01" max="999999" step=".01" required')
    +control('可售库存','stock',variant.stock??'','number','min="0" max="999999" step="1" required')
    +'</div></fieldset>';
}
export function orderDetails(order,actor,shopName) {
  const currentTracking=order.tracking;
  const logistics=order.fulfillment==='pickup'?'到店自提':'快递配送';
  const canFulfill=(actor.role==='shop'||(actor.role==='platform'&&order.shopId==='self'))&&order.status==='待发货';
  const heading='<div class="admin-record-strip"><div>'+cell(order.id,shopName(order.shopId))+'</div>'+badge(order.status)+'</div>';
  const itemTable=table(['商品 / 规格','数量','销售单价'],(order.items??[]).map((item)=>[
    cell(item.title??item.name??item.productId,item.label??item.variantName),html(itemQty(item)),cash(item.unitPrice)]));
  const giftText=(order.gifts??[]).map((g)=>g.giftName).filter(Boolean).join('、');
  const orderInfo=fields([['关联交易',order.parentId],['买家',order.buyerName??order.buyerId],['下单时间',when(order.createdAt)],
    ['配送方式',logistics],['物流公司',currentTracking?.company],['物流单号',currentTracking?.waybill??currentTracking?.number],
    ['物流地址',typeof order.address==='string'?order.address:order.address?.detail],
    ['商品总额',cash(order.goodsSubtotal)],['促销与活动优惠',cash(order.promoDiscount)],['优惠券 / 积分抵扣',cash(order.couponDiscount)+' / '+cash(order.pointDeduct)],
    ['运费',cash(order.freightAmount)],['订单实付',cash(order.payAmount)],['累计退款',cash(order.refundedAmount)],
    ['自提核销时间',when(order.pickedUpAt??order.pickupAt)],...(giftText?[['随单赠品',giftText]]:[])]);
  const trace=[
    {done:true,title:'买家提交订单',meta:when(order.createdAt)+' · '+(order.payment??'在线支付')},
    {done:Boolean(order.paidAt),title:order.status==='已取消'?'订单已取消':order.paidAt?'支付入账确认':'等待付款入账',
      meta:order.paidAt?when(order.paidAt):(order.cancelledAt?when(order.cancelledAt):'尚未入账')},
    {done:Boolean(currentTracking||order.pickupAt||order.pickedUpAt||['待收货','已完成'].includes(order.status)),
      title:order.fulfillment==='pickup'?'门店自提备货与核销':'门店配送履约',
      meta:currentTracking?(currentTracking.company+' · '+(currentTracking.waybill??currentTracking.number)+(order.shippedAt?' · '+when(order.shippedAt):''))
        :(order.pickupAt||order.pickedUpAt?'已核销 · '+when(order.pickedUpAt??order.pickupAt):'待门店履约')},
    {done:order.status==='已完成'||order.status==='已关闭（售后完成）',
      title:order.status==='已关闭（售后完成）'?'售后全额退款关闭':'买家确认收货完成',
      meta:order.receivedAt?when(order.receivedAt):(order.status==='已完成'?'已签收完成':'待确认收货')}
  ];
  const timelineHtml='<ol class="admin-timeline">'+trace.map((step)=>'<li class="'+(step.done?'done':'')+'"><strong>'+html(step.title)+'</strong><span>'+html(step.meta)+'</span></li>').join('')+'</ol>';
  let fulfillment='';
  if(canFulfill && order.fulfillment==='pickup') {
    fulfillment=section('自提核销',actionForm({action:'order-pickup',id:order.id,label:'确认核销',cancel:false,
      markup:control('买家出示的核销码','code','','text','inputmode="numeric" autocomplete="off" maxlength="12" required')}));
  } else if(canFulfill) {
    fulfillment=section('出库发货',actionForm({action:'order-ship',id:order.id,label:'确认发货',cancel:false,
      markup:selectControl('物流公司','company',carriers)+control('物流单号','waybill','','text','autocomplete="off" minlength="6" maxlength="26" pattern="[A-Za-z0-9\\-]{6,26}" required')}));
  }
  return dialogValue('订单详情',logistics,heading+section('订单信息',orderInfo)+section('履约与物流进度',timelineHtml)+section('订单商品',itemTable)+fulfillment);
}
export function refundDetails(refund,actor,shopName,order) {
  const returnWaybill=typeof refund.returnTracking==='string'?refund.returnTracking:refund.returnTracking?.waybill??refund.returnTracking?.number;
  const shipper=typeof refund.returnTracking==='object'?refund.returnTracking?.company:'';
  const heading='<div class="admin-record-strip"><div>'+cell(refund.id,shopName(refund.shopId))+'</div>'+badge(refund.status)+'</div>';
  const merchandise=refund.type==='退货退款'&&(refund.items??[]).length
    ?section('退货商品',table(['商品 / 规格','退货数量'],refund.items.map(item=>{
      const line=order?.items?.find(record=>record.productId===item.productId&&record.variantId===item.variantId);
      return [cell(line?.title??line?.name??item.productId,line?.label??line?.variantName??item.variantId),html(itemQty(item))];
    }))):'';
  const evidence=typeof refund.evidence==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(refund.evidence)
    ?section('买家凭证','<img class="admin-refund-evidence" src="'+html(refund.evidence)+'" alt="买家上传的售后凭证">'):'';
  let actions='';
  if (['platform','shop'].includes(actor.role) && refund.status==='待审核') {
    actions=decisionBar('refund-review',refund.id,refund.type==='退货退款'?'同意退货':'审核通过并退款','驳回申请');
  } else if ((actor.role==='shop'||(actor.role==='platform'&&refund.shopId==='self')) && refund.status==='待验货') {
    actions=decisionBar('refund-inspect',refund.id,'验货通过并退款','验货不通过');
  } else if (['platform','shop'].includes(actor.role) && refund.status==='退款失败') {
    actions=decisionBar('refund-retry',refund.id,'重试退款');
  } else if (refund.status==='待退货') {
    actions='<p class="admin-callout">等待买家填写回寄物流单号。</p>';
  }
  return dialogValue('售后详情',refund.type,heading+section('售后资料',fields([['关联订单',refund.orderId],
    ['退款金额',cash(refund.amount)],['申请原因',refund.reason],['回寄物流',shipper],['回寄单号',returnWaybill],
    ['申请时间',when(refund.createdAt)],['更新时间',when(refund.updatedAt)],['处理备注',refund.failureReason??refund.reviewReason??refund.inspectionReason]]))+merchandise+evidence+actions);
}
export function decisionForm(kind, decision, id) {
  const names = {
    'product-review':['审核通过并上架','驳回商品'],
    'refund-review':['审核通过','驳回申请'],
    'refund-inspect':['验货通过并退款','验货不通过'],
    'refund-retry':['重试退款','']
  };
  const title=names[kind]?.[decision==='yes'?0:1]??'确认处理';
  return dialogValue(title,id,actionForm({action:kind+':'+decision,id,label:title,cancel:'modal',
    markup:decision==='no'?reasonField():('<p class="admin-callout admin-field-full">确认后将更新该记录，并同步相关业务页面。</p>'),
    submitClass:decision==='no'?'btn-danger-ghost':'btn-primary'}),{modal:true});
}
export function configForm(name,record) {
  return dialogValue(record?'编辑配置':'新建配置',name,actionForm({action:'config',id:record?.id??'',label:'保存配置',markup:
    control('配置名称','name',record?.name??'','text','maxlength="60" required')
    +control('适用范围','scope',record?.scope??'','text','maxlength="52" required')
    +selectControl('状态','status',[['启用','启用'],['停用','停用']],record?.status??'启用')
    +'<label class="admin-field admin-field-full"><span>配置说明</span><textarea class="input admin-textarea" name="note" rows="3" maxlength="180">'+html(record?.note??'')+'</textarea></label>'
  }),{kind:'form'});
}
