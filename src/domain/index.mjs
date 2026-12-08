import { canRead, guard, int, nextId, requireRole, scopedItem, text } from './common.mjs';
import { addCart, claimCoupon, pay, quote, updateCart } from './checkout.mjs';
import { cancel, inspect, pickup, receive, requestRefund, retry, reviewRefund, sendBack, ship, transferCommands } from './fulfillment.mjs';
import { invoiceCommands } from './invoice.mjs';
import { engagementCommands } from './engagement.mjs';
import { operationCommands } from './operations.mjs';
import { configurationCommands } from './configuration.mjs';
import { getRoute } from '../seed/menus.mjs';

export { quote };
export { visibleInvoices, invoiceLimits } from './invoice.mjs';
export { visibleConfigs } from './configuration.mjs';
export { refundPreview } from './fulfillment.mjs';

export const visibleOrders = (state, actor) => state.orders.filter(item => canRead(actor, item));
export const visibleRefunds = (state, actor) => state.refunds.filter(item => canRead(actor, item));
export const visibleLedger = (state, actor) => state.ledger.filter(item => canRead(actor, item));

export function visibleProducts(state, actor) {
  if (actor?.role === 'platform') return state.products.slice();
  if (actor?.role === 'shop') return state.products.filter(product => actor.shopId === product.shopId);
  if (actor?.role === 'merchant') {
    const shops = new Set(state.shops.filter(shop => shop.merchantId === actor.merchantId).map(shop => shop.id));
    return state.products.filter(product => shops.has(product.shopId));
  }
  if (state.flags.empty) return [];
  const activeShops = new Set(state.shops.filter(shop => shop.active !== false).map(shop => shop.id));
  return state.products.filter(product => product.status === '销售中' && activeShops.has(product.shopId));
}

export function settlement(state, actor) {
  if (!['platform', 'merchant', 'shop'].includes(actor?.role)) return [];
  const rows = new Map();
  for (const order of visibleOrders(state, actor)) {
    if (!order.paidAt) continue;
    if (!rows.has(order.shopId)) rows.set(order.shopId, {
      shopId: order.shopId, shopName: order.shopName, merchantId: order.merchantId,
      orderCount: 0, payAmount: 0, refundedAmount: 0, platformFee: 0, netSettlement: 0
    });
    const row = rows.get(order.shopId);
    row.orderCount += 1;
    row.payAmount += order.payAmount;
    row.refundedAmount += order.refundedAmount;
    row.platformFee += order.platformFee;
    row.netSettlement += order.netSettlement;
  }
  return [...rows.values()];
}

function submitProduct(state, actor, input) {
  requireRole(actor, 'shop');
  const shop = guard(state.shops.find(row => row.id === actor.shopId && row.active !== false), '当前账号没有经营门店权限。');
  guard(!input.shopId || input.shopId === shop.id, '不能提报其他门店范围的商品。');
  const existing = input.productId ? scopedItem(actor, state.products, input.productId, '商品') : null;
  guard(!existing?.supplierProductId,'代销商品请通过供货选品维护。');
  const id = existing?.id ?? nextId(state, 'SP');
  const title = guard(text(input.title ?? input.name ?? existing?.title, 80), '请填写商品名称。');
  const brand = guard(text(input.brand ?? existing?.brand, 40), '请填写商品品牌。');
  const categoryId = input.categoryId || input.category || existing?.categoryId;
  const category = guard(state.categories.find(row => row.id === categoryId || row.name === categoryId), '请选择有效的商品类目。');
  const supplied = input.variants ?? existing?.variants;
  guard(Array.isArray(supplied) && supplied.length && supplied.length <= 20, '至少添加一种、至多添加二十种商品规格。');
  const variants = supplied.map((variant, index) => {
    const label = guard(text(variant.label ?? variant.name, 48), '请填写规格名称。');
    const specified = text(variant.id, 80);
    const known = existing?.variants.find(item => item.id === specified);
    guard(!specified || known || !state.products.some(item => item.variants.some(row => row.id === specified)), '规格编号已被使用。');
    return {
      id: known?.id || specified || existing?.variants[index]?.id || id + '-' + (index + 1),
      label, name: label,
      price: int(variant.price, 1, 100000000, '售价需为大于零的整数分。'),
      stock: int(variant.stock, 0, 999999, '库存需为非负整数。')
    };
  });
  const newVariants = new Set(variants.map(row => row.id));
  guard(newVariants.size === variants.length, '规格编号不能重复。');
  if (existing) {
    const retained = state.orders.some(order => order.status !== '已取消' && order.status !== '已关闭（售后完成）' &&
      order.items.some(item => item.productId === id && !newVariants.has(item.variantId)));
    guard(!retained, '仍有订单关联原规格，请保留原规格。');
  }
  const price = Math.min(...variants.map(variant => variant.price));
  const next = {
    ...existing, id, shopId: shop.id, merchantId: shop.merchantId, title, name: title, brand,
    categoryId: category.id, category: category.name, cat: category.name, image: category.image, img: category.image,
    description: text(input.description ?? existing?.description, 220),
    price, vipPrice: price, marketPrice: Math.max(price, existing?.marketPrice || 0),
    sold: existing?.sold || 0, sales: existing?.sold || 0, variants, status: '待平台审核',
    reviewReason: '', updatedAt: new Date().toISOString()
  };
  if (existing) Object.assign(existing, next);
  else state.products.unshift(next);
  return next;
}

function reviewProduct(state, actor, input) {
  requireRole(actor, 'platform');
  const product = scopedItem(actor, state.products, input.productId, '商品');
  guard(product.status === '待平台审核', '仅待平台审核商品可审批。');
  guard(typeof input.approved === 'boolean', '请选择审批结果。');
  product.reviewReason = input.approved ? '' : guard(text(input.reason), '请填写审核驳回原因。');
  product.status = input.approved ? '销售中' : '已驳回';
  product.reviewedAt = new Date().toISOString();
  return product;
}

function setFlag(state, actor, input) {
  requireRole(actor, 'platform');
  guard(Object.hasOwn(state.flags, input.key) && typeof input.value === 'boolean', '请选择有效的预览异常状态。');
  state.flags[input.key] = input.value;
  return state.flags;
}

function platformSaveProduct(state,actor,input) {
  requireRole(actor,'platform');
  const product=submitProduct(state,{role:'shop',id:actor.id,shopId:'self'},input);
  return reviewProduct(state,actor,{productId:product.id,approved:true});
}

function importProducts(state,actor,input) {
  requireRole(actor,'shop','platform');
  const list=input.products;
  guard(Array.isArray(list)&&list.length>0&&list.length<=60,'一次可导入 1–60 款商品。');
  guard(new Set(list.map(item=>item.title)).size===list.length,'导入文件中存在重复商品名称。');
  return list.map(input=>{
    const product=actor.role==='platform'?platformSaveProduct(state,actor,input):submitProduct(state,actor,input);
    product.importedAt=new Date().toISOString();
    return product;
  });
}

function shipBatch(state,actor,input) {
  requireRole(actor,'platform','shop');
  const list=input.orders;
  guard(Array.isArray(list)&&list.length>0&&list.length<=100,'一次可处理 1–100 笔配送订单。');
  guard(new Set(list.map(item=>item.orderId)).size===list.length,'导入文件中存在重复订单。');
  return list.map(item=>{
    const order=scopedItem(actor,state.orders,item.orderId,'订单');
    const operator=actor.role==='platform'?{role:'shop',id:actor.id,shopId:order.shopId}:actor;
    return ship(state,operator,item);
  });
}

function maintainMember(state,actor,input) {
  requireRole(actor,'platform','shop');
  const route=guard(getRoute(actor.role,input.routeId),'当前账号不能办理此会员业务。');
  const member=guard(state.members.find(record=>record.id===input.memberId),'会员不存在。');
  guard(actor.role==='platform'||state.orders.some(order=>order.buyerId===member.id&&canRead(actor,order)),'当前会员不在该门店范围。');
  const value=guard(text(input.value,120),'请填写处理内容。');
  if(/发券|优惠券/.test(route.name)){
    const coupon=guard(state.coupons.find(item=>item.id===value&&
      (actor.role==='platform'||item.shopId===actor.shopId)),'该券不在经营范围。');
    claimCoupon(state,{role:'buyer',id:member.id},{couponId:coupon.id});
  } else if(/标签/.test(route.name)){
    member.tags=[...new Set([...(member.tags??[]),value])].slice(0,30);
  } else if(/短信/.test(route.name)){
    state.memberContacts=[{id:nextId(state,'MSG'),memberId:member.id,shopId:actor.shopId??null,
      content:value,status:'已记录',createdAt:new Date().toISOString()},...(state.memberContacts??[])];
  } else {
    requireRole(actor,'platform');
    if(/手机号/.test(route.name)){
      guard(/^1\d{10}$/.test(value)&&!state.members.some(item=>item.id!==member.id&&item.phone===value),'请填写未使用的 11 位手机号。');
      member.phone=value;
    } else if(/延期/.test(route.name)){
      guard(['VIP','SVIP','企业会员'].includes(member.level),'该会员无付费权益可延期。');
      const until=Math.max(Date.now(),Date.parse(member.validUntil)||0);
      member.validUntil=new Date(until+int(value,1,3650,'延期天数须为 1–3650。')*86400000).toISOString();
    } else if(/权益/.test(route.name)){
      member.entitlements=[...new Set([...(member.entitlements??[]),value])].slice(0,30);
    } else if(/批量更新/.test(route.name)){
      guard(['普通会员','VIP','SVIP','企业会员'].includes(value),'请输入有效会员等级。');
      member.level=value;
    } else {
      throw new Error('此路由只可查看会员资料。');
    }
  }
  return member;
}

const commands = new Map([
  ['product.submit', submitProduct], ['product.review', reviewProduct],
  ['coupon.claim', claimCoupon], ['cart.add', addCart], ['cart.update', updateCart],
  ['checkout.pay', pay], ['order.ship', ship], ['order.pickup', pickup],
  ['order.receive', receive], ['order.cancel', cancel],
  ['refund.request', requestRefund], ['refund.review', reviewRefund], ['refund.sendback', sendBack],
  ['refund.inspect', inspect], ['refund.retry', retry], ['debug.set', setFlag],
  ['product.platformSave',platformSaveProduct],['product.import',importProducts],['order.shipBatch',shipBatch],['member.maintain',maintainMember],
  ...Object.entries(configurationCommands), ...Object.entries(invoiceCommands), ...engagementCommands,
  ...Object.entries(operationCommands), ...Object.entries(transferCommands)
]);

export function apply(state, actor, type, input = {}) {
  const handler = guard(commands.get(type), '当前操作暂不可用。');
  const draft = structuredClone(state);
  const result = handler(draft, actor, input);
  if (type !== 'debug.set') {
    const log={id:nextId(draft,'AUD'),type,actorId:actor.id,role:actor.role,shopId:actor.shopId??null,
      merchantId:actor.merchantId??null,buyerId:actor.role==='buyer'?actor.id:null,at:new Date().toISOString(),
      reference:result?.id??result?.parentId??input.orderId??input.routeId??null};
    draft.auditLog=[log,...(draft.auditLog??[])].slice(0,1000);
  }
  Object.assign(state, draft);
  return structuredClone(result);
}

