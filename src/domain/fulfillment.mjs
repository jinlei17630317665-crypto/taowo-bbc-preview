import { computeFinancials, guard, int, nextId, requireBuyer, requireRole, resolveVariant, scopedItem, text, tracking } from './common.mjs';
import { adjustVariantStock } from './operations.mjs';
import { pendingInvoiceAmount } from './invoice.mjs';
import { campaignReady } from './engagement.mjs';
import { bankPayments, postPayment } from './checkout.mjs';

const recoverableOrder = new Set(['待发货', '待收货', '已完成']);
const activeRefund = new Set(['待审核', '待退货', '待验货', '退款失败']);

function openRefund(state, orderId) {
  return state.refunds.some(item => item.orderId === orderId && activeRefund.has(item.status));
}

function restoreStock(state, refund, order) {
  const restored = refund.type === '退货退款' ? refund.items :
    order.status === '待发货' && order.refundedAmount + refund.amount === order.payAmount ? refund.items : [];
  for (const item of restored) {
    if (item.isAddon || String(item.productId || '').startsWith('ADDON-')) continue;
    const { product, variant } = resolveVariant(state, item.productId, item.variantId, false);
    adjustVariantStock(state, product, variant, item.qty);
  }
  refund.restoredItems = restored.map(item => ({ ...item }));
}

function restoreOrderDeductions(state, order) {
  const member = state.members.find(item => item.id === order.buyerId);
  if (!member) return;
  if (order.pointDeduct > 0) {
    member.points += order.pointDeduct;
    order.restoredPoints = (order.restoredPoints || 0) + order.pointDeduct;
  }
  if (order.receiptPoints) {
    member.points = Math.max(0, member.points - order.receiptPoints);
    member.growth = Math.max(0, member.growth - order.receiptPoints);
    order.revokedReceiptPoints = order.receiptPoints;
  }
  order.updatedAt = new Date().toISOString();
  releaseOrderCoupons(state, member, order);
}

function releaseOrderCoupons(state, member, order) {
  for (const claim of member.coupons) {
    if (!['已使用', '已锁定'].includes(claim.status)) continue;
    const direct = !claim.parentId && claim.orderId === order.id;
    const shared = claim.parentId === order.parentId && order.couponIds?.includes(claim.couponId);
    if (!direct && !shared) continue;
    const outstanding = shared && state.orders.find(item => item.parentId === order.parentId &&
      item.couponIds?.includes(claim.couponId) && !['已取消', '已关闭（售后完成）'].includes(item.status));
    if (outstanding) {
      if (claim.orderId === order.id) claim.orderId = outstanding.id;
    } else {
      claim.status = '可用';
      delete claim.orderId;
      delete claim.parentId;
    }
  }
}

function recordRefund(state, refund, order) {
  guard(activeRefund.has(refund.status), '当前售后单不可执行退款。');
  guard(refund.amount <= order.payAmount - order.refundedAmount - order.invoicedAmount - pendingInvoiceAmount(state, order.id), '退款金额超过可退上限。');
  refund.attempts += 1;
  refund.updatedAt = new Date().toISOString();
  if (state.flags.refundFailure) {
    refund.status = '退款失败';
    refund.failureReason = '退款通道暂时不可用，请重试。';
    return refund;
  }
  if (refund.type === '退货退款') guard(refund.returnTracking?.waybill && refund.inspectedAt, '退货须提交回寄运单并完成门店验货。');
  restoreStock(state, refund, order);
  refund.status = '退款完成';
  refund.failureReason = '';
  order.refundedAmount += refund.amount;
  if (order.refundedAmount === order.payAmount) {
    order.status = '已关闭（售后完成）';
    restoreOrderDeductions(state, order);
  }
  computeFinancials(order);
  state.ledger.unshift({
    id: 'REF-' + refund.id, type: 'refund', orderId: order.id, parentId: order.parentId, refundId: refund.id,
    buyerId: order.buyerId, shopId: order.shopId, merchantId: order.merchantId,
    amount: refund.amount, createdAt: refund.updatedAt
  });
  return refund;
}

function requireFulfiller(actor, record) {
  requireRole(actor, 'shop', 'platform');
  guard(actor.role === 'shop' || record.shopId === 'self', '仅对应门店或平台自营管理员可操作此单据。');
}

export function ship(state, actor, input) {
  requireRole(actor, 'shop', 'platform');
  const order = scopedItem(actor, state.orders, input.orderId, '订单');
  requireFulfiller(actor, order);
  guard(order.status === '待发货', '仅待发货订单可发货。');
  guard(campaignReady(state,order),'社区活动尚未成团，暂不可发货。');
  guard(order.fulfillment === 'delivery', '该订单须按自提方式核销。');
  guard(!openRefund(state, order.id), '售后处理中，暂不可发货。');
  const record = tracking(input);
  guard(record.company, '请填写承运商。');
  order.tracking = record;
  order.shippedAt = new Date().toISOString();
  order.status = '待收货';
  return order;
}

export function pickup(state, actor, input) {
  requireRole(actor, 'shop', 'platform');
  const order = scopedItem(actor, state.orders, input.orderId, '订单');
  requireFulfiller(actor, order);
  guard(order.status === '待发货', '仅待发货订单可核销。');
  guard(campaignReady(state,order),'社区活动尚未成团，暂不可核销。');
  guard(order.fulfillment === 'pickup', '该订单须通过配送发货。');
  guard(!openRefund(state, order.id), '售后处理中，暂不可自提核销。');
  guard(order.pickupCode && order.pickupCode === text(input.code ?? input.pickupCode, 16), '自提核销码有误。');
  order.pickupAt = new Date().toISOString();
  order.status = '待收货';
  return order;
}

export function receive(state, actor, input) {
  const member = requireBuyer(state, actor);
  const order = scopedItem(actor, state.orders, input.orderId, '订单');
  guard(order.status === '待收货', '仅待收货订单可确认收货。');
  guard(!openRefund(state, order.id), '售后处理中，暂不可确认收货。');
  order.receivedAt = new Date().toISOString();
  order.status = '已完成';
  order.receiptPoints = Math.floor((order.payAmount - order.refundedAmount) / 100);
  member.points += order.receiptPoints;
  member.growth += order.receiptPoints;
  return order;
}

export function cancel(state, actor, input) {
  const member = requireBuyer(state, actor);
  const order = scopedItem(actor, state.orders, input.orderId, '订单');
  guard(order.status === '待付款', '仅待付款订单可取消。');
  guard(order.transferStatus !== '待审核', '转账凭证正在审核，暂不可取消订单。');
  if (order.reservedStock) {
    for (const item of order.items) {
      if (item.isAddon || String(item.productId || '').startsWith('ADDON-')) continue;
      const { product, variant } = resolveVariant(state, item.productId, item.variantId, false);
      adjustVariantStock(state, product, variant, item.qty);
    }
    order.reservedStock = false;
    if (order.pointDeduct > 0) {
      member.points += order.pointDeduct;
      order.restoredPoints = (order.restoredPoints || 0) + order.pointDeduct;
    }
  }
  order.status = '已取消';
  order.cancelledAt = new Date().toISOString();
  order.updatedAt = order.cancelledAt;
  if (order.transferStatus) {
    order.transferStatus = '已取消';
    order.paymentStatus = '已取消';
  }
  releaseOrderCoupons(state, member, order);
  return order;
}

function payableTransferOrders(state, selected) {
  return state.orders.filter(item => item.parentId === selected.parentId && item.buyerId === selected.buyerId &&
    item.status === '待付款' && bankPayments.has(item.payment) && item.reservedStock);
}

function submitTransferProof(state, actor, input) {
  requireBuyer(state, actor);
  const selected = scopedItem(actor, state.orders, input.orderId, '订单');
  guard(selected.status === '待付款' && ['待提交凭证', '已驳回'].includes(selected.transferStatus), '仅待提交凭证或已驳回的转账订单可提交。');
  const reference = String(input.reference ?? '').trim().toUpperCase();
  guard(/^[A-Z0-9][A-Z0-9-]{5,49}$/.test(reference) && /\d/.test(reference), '请输入有效的银行交易流水号。');
  guard(!state.orders.some(item => item.parentId !== selected.parentId && item.transferReference === reference &&
    ['待审核', '已核验'].includes(item.transferStatus)), '该银行交易流水号已提交，请勿重复使用。');
  const orders = payableTransferOrders(state, selected);
  guard(orders.length && orders.every(item => ['待提交凭证', '已驳回'].includes(item.transferStatus)), '已有凭证正在审核。');
  const timestamp = new Date().toISOString();
  const amount = orders.reduce((total, order) => total + order.payAmount, 0);
  for (const order of orders) Object.assign(order, {
    transferStatus: '待审核', paymentStatus: '待审核', transferReference: reference, transferAmount: amount,
    transferReason: '', transferSubmittedAt: timestamp
  });
  return { ...selected, affectedOrders: orders.length, orders };
}

function reviewTransfer(state, actor, input) {
  requireRole(actor, 'platform');
  const selected = scopedItem(actor, state.orders, input.orderId, '订单');
  guard(selected.status === '待付款' && selected.transferStatus === '待审核', '仅待审核转账凭证可核验。');
  guard(typeof input.approved === 'boolean', '请选择转账审核结果。');
  const orders = payableTransferOrders(state, selected);
  guard(orders.length && orders.every(item => item.transferStatus === '待审核' && item.transferReference === selected.transferReference), '订单凭证已变更，请重新核对。');
  const timestamp = new Date().toISOString();
  if (input.approved) {
    for (const order of orders) {
      postPayment(state, order, timestamp);
      Object.assign(order, { transferStatus: '已核验', paymentStatus: '已核验', transferReason: '', transferReviewedAt: timestamp });
    }
    const member = state.members.find(item => item.id === selected.buyerId);
    for (const claim of member.coupons) {
      if (claim.status === '已锁定' && claim.parentId === selected.parentId &&
        orders.some(order => order.couponIds.includes(claim.couponId))) claim.status = '已使用';
    }
  } else {
    const reason = guard(text(input.reason), '请填写转账凭证驳回原因。');
    for (const order of orders) Object.assign(order, {
      transferStatus: '已驳回', paymentStatus: '已驳回', transferReason: reason, transferReviewedAt: timestamp
    });
  }
  return { ...selected, affectedOrders: orders.length, orders };
}

export const transferCommands = {
  'order.transferProof': submitTransferProof,
  'order.transferReview': reviewTransfer
};

function returnableItems(state, order, amount, explicitItems) {
  const restored = state.refunds.filter(item => item.orderId === order.id && item.status === '退款完成')
    .flatMap(item => item.restoredItems??[]);
  const available = new Map(order.items.map(item => [item.variantId, {
    productId: item.productId, variantId: item.variantId,
    qty: item.qty - restored.filter(row => row.variantId === item.variantId).reduce((total, row) => total + row.qty, 0)
  }]));
  if (explicitItems !== undefined) {
    guard(Array.isArray(explicitItems) && explicitItems.length, '请选择需退回的商品。');
    const requested = new Map();
    for (const item of explicitItems) {
      const eligible = guard(available.get(item.variantId), '退回规格不属于该订单。');
      guard(!item.productId||item.productId===eligible.productId,'退回商品与订单规格不一致。');
      const qty = int(item.qty, 1, 9999, '退回数量需为正整数。');
      const alreadyRequested = requested.get(item.variantId)?.qty || 0;
      guard(alreadyRequested + qty <= eligible.qty, '退回数量超过可退数量。');
      requested.set(item.variantId, { ...eligible, qty: alreadyRequested + qty });
    }
    return [...requested.values()];
  }
  return amount === order.payAmount - order.refundedAmount ?
    [...available.values()].filter(item => item.qty > 0) : [];
}

function refundLimit(state,order) {
  return Math.max(0,order.payAmount-order.refundedAmount-order.invoicedAmount-pendingInvoiceAmount(state,order.id));
}

export function refundPreview(state,actor,orderId,items) {
  const order=scopedItem(actor,state.orders,orderId,'订单');
  const availableAmount=refundLimit(state,order);
  if(!items)return {availableAmount,selectedAmount:availableAmount};
  const fullItems=returnableItems(state,order,order.payAmount-order.refundedAmount);
  const selected=returnableItems(state,order,availableAmount,items);
  const selectedByVariant=new Map(selected.map(item=>[item.variantId,item.qty]));
  if(fullItems.every(item=>item.qty===selectedByVariant.get(item.variantId)))return {availableAmount,selectedAmount:availableAmount};
  const gross=BigInt(order.items.reduce((sum,item)=>sum+item.unitPrice*item.qty,0));
  const net=BigInt(Math.max(0,order.payAmount-order.freightAmount));
  let before=0n, partial=0n;
  for(const line of order.items){
    const price=BigInt(line.unitPrice);
    const available=fullItems.find(item=>item.variantId===line.variantId)?.qty??0;
    const used=BigInt(line.qty-available)*price+before;
    const take=BigInt(selectedByVariant.get(line.variantId)??0)*price;
    if(gross&&take)partial+=net*(used+take)/gross-net*used/gross;
    before+=price*BigInt(line.qty);
  }
  return {availableAmount,selectedAmount:Math.min(availableAmount,Number(partial))};
}

export function requestRefund(state, actor, input) {
  requireBuyer(state, actor);
  const order = scopedItem(actor, state.orders, input.orderId, '订单');
  guard(recoverableOrder.has(order.status), '该订单状态暂不可申请售后。');
  guard(!openRefund(state, order.id), '该订单已有售后正在处理中。');
  const type = input.type;
  guard(['仅退款', '退货退款'].includes(type), '请选择有效的售后类型。');
  const reason = guard(text(input.reason, 200), '请填写售后原因。');
  const preliminary=refundPreview(state,actor,order.id,type==='退货退款'?input.items:undefined);
  const limit=preliminary.selectedAmount;
  const amount = int(input.amount ?? limit, 1, limit, '退款金额超过可退上限。');
  const items = returnableItems(state, order, amount, input.items);
  if (type === '退货退款') guard(items.length, '部分退货请指定回寄商品与数量。');
  guard(!input.evidence||typeof input.evidence==='string'&&input.evidence.length<=480000&&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(input.evidence), '凭证需使用 PNG、JPEG 或 WebP 图片。');
  const createdAt = new Date().toISOString();
  const refund = {
    id: nextId(state, 'RF'), orderId: order.id, buyerId: actor.id, shopId: order.shopId, merchantId: order.merchantId,
    type, reason, amount, items, restoredItems: [], createdAt, updatedAt: createdAt, status: '待审核', attempts: 0,
    ...(input.evidence?{evidence:input.evidence}:{})
  };
  state.refunds.unshift(refund);
  return refund;
}

export function reviewRefund(state, actor, input) {
  requireRole(actor, 'platform', 'shop');
  const refund = scopedItem(actor, state.refunds, input.refundId, '售后单');
  guard(refund.status === '待审核', '仅待审核售后单可审核。');
  guard(typeof input.approved === 'boolean', '请选择审核结果。');
  if (!input.approved) {
    refund.reviewReason = guard(text(input.reason), '请填写驳回原因。');
    refund.status = '已驳回';
  } else if (refund.type === '退货退款') {
    refund.status = '待退货';
  } else {
    return recordRefund(state, refund, scopedItem(actor, state.orders, refund.orderId, '订单'));
  }
  refund.updatedAt = new Date().toISOString();
  return refund;
}

export function sendBack(state, actor, input) {
  requireBuyer(state, actor);
  const refund = scopedItem(actor, state.refunds, input.refundId, '售后单');
  guard(refund.type === '退货退款' && refund.status === '待退货', '仅待退货售后单可填写回寄运单。');
  refund.returnTracking = tracking(input.returnTracking || input);
  refund.status = '待验货';
  refund.updatedAt = new Date().toISOString();
  return refund;
}

export function inspect(state, actor, input) {
  requireRole(actor, 'shop', 'platform');
  const refund = scopedItem(actor, state.refunds, input.refundId, '售后单');
  requireFulfiller(actor, refund);
  guard(refund.type === '退货退款' && refund.status === '待验货' && refund.returnTracking?.waybill, '请等待买家填写回寄运单后再验货。');
  guard(typeof input.passed === 'boolean', '请选择门店验货结果。');
  if (!input.passed) {
    refund.inspectionReason = guard(text(input.reason), '请填写验货未通过原因。');
    refund.previousReturnTracking = refund.returnTracking;
    delete refund.returnTracking;
    refund.status = '待退货';
    refund.updatedAt = new Date().toISOString();
    return refund;
  }
  refund.inspectedAt = new Date().toISOString();
  return recordRefund(state, refund, scopedItem(actor, state.orders, refund.orderId, '订单'));
}

export function retry(state, actor, input) {
  requireRole(actor, 'platform', 'shop');
  const refund = scopedItem(actor, state.refunds, input.refundId, '售后单');
  guard(refund.status === '退款失败', '仅退款失败的售后单可重试。');
  return recordRefund(state, refund, scopedItem(actor, state.orders, refund.orderId, '订单'));
}

