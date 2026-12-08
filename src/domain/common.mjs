export function guard(value, message) {
  if (!value) throw new Error(message);
  return value;
}

export function requireRole(actor, ...roles) {
  guard(actor && roles.includes(actor.role), '当前账号无此操作权限。');
}

export function canRead(actor, record) {
  if (actor?.role === 'platform') return true;
  if (actor?.role === 'shop') return !!actor.shopId && actor.shopId === record.shopId;
  if (actor?.role === 'merchant') return !!actor.merchantId && actor.merchantId === record.merchantId;
  return actor?.role === 'buyer' && !!actor.id && actor.id === record.buyerId;
}

export function requireBuyer(state, actor) {
  requireRole(actor, 'buyer');
  return guard(state.members.find(item => item.id === actor.id && item.active !== false), '请进入有效会员状态后继续。');
}

export function scopedItem(actor, list, id, label) {
  const item = guard(list.find(row => row.id === id), label + '不存在。');
  guard(canRead(actor, item), '当前账号无权访问该数据范围。');
  return item;
}

export function text(value, max = 120) {
  return String(value ?? '').trim().slice(0, max);
}

export function int(value, min, max, message) {
  const candidate = typeof value === 'string' && value.trim() ? Number(value) : value;
  guard(Number.isSafeInteger(candidate) && candidate >= min && candidate <= max, message);
  return candidate;
}

export function resolveVariant(state, productId, variantId, onlyPublished = true) {
  const product = guard(state.products.find(item => item.id === productId), '商品不存在。');
  if (onlyPublished) guard(product.status === '销售中', '商品当前不可购买。');
  const variant = guard(product.variants.find(item => item.id === variantId), '该商品规格不存在。');
  return { product, variant };
}

export function computeFinancials(order) {
  const netPaid = order.payAmount - order.refundedAmount;
  order.platformFee = Math.round(netPaid * order.commissionBps / 10000);
  order.netSettlement = netPaid - order.platformFee;
}

export function nextId(state, prefix) {
  state.sequence = (state.sequence || 0) + 1;
  return prefix + Date.now() + '-' + String(state.sequence).padStart(4, '0');
}

export function tracking(input) {
  const company = text(input.company || input.carrier, 32);
  const waybill = text(input.waybill || input.number, 40).toUpperCase();
  guard(/^[A-Z0-9][A-Z0-9-]{5,39}$/.test(waybill) && /\d/.test(waybill), '请输入有效运单号。');
  return { company, waybill, number: waybill };
}

