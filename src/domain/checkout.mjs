import { computeFinancials, guard, int, nextId, requireBuyer, resolveVariant, text } from './common.mjs';
import { activeCoupons, activePromotions, adjustVariantStock, effectiveVariant } from './operations.mjs';
import { activeCampaigns } from './engagement.mjs';

const alreadyClaimed = (member, couponId) => member.coupons.find(entry => entry.couponId === couponId);
const sum = (items, field) => items.reduce((total, item) => total + item[field], 0);
export const bankPayments = new Set(['线下转账', '对公线下转账', '对公转账']);

export function claimCoupon(state, actor, input) {
  const member = requireBuyer(state, actor);
  const coupon = guard(activeCoupons(state, actor).find(item => item.id === input.couponId), '该会员暂不可领取此券。');
  const existing = alreadyClaimed(member, coupon.id);
  if (existing) return existing;
  const claim = { couponId: coupon.id, status: '可用', claimedAt: new Date().toISOString() };
  member.coupons.push(claim);
  return claim;
}

export function addCart(state, actor, input) {
  const member = requireBuyer(state, actor);
  const { product, variant } = resolveVariant(state, input.productId, input.variantId);
  const qty = int(input.qty ?? 1, 1, 9999, '采购数量需为正整数。');
  const lines = state.cart[member.id] || [];
  const existing = lines.find(item => item.variantId === variant.id);
  guard(qty + (existing?.qty || 0) <= effectiveVariant(state, product, variant).stock, '可用库存不足，请减少商品数量。');
  if (existing) {
    existing.qty += qty;
    existing.selected = true;
    return existing;
  }
  const line = { productId: product.id, variantId: variant.id, qty, selected: true };
  state.cart[member.id] = [...lines, line];
  return line;
}

export function updateCart(state, actor, input) {
  const member = requireBuyer(state, actor);
  const lines = state.cart[member.id] || [];
  const line = guard(lines.find(item => item.variantId === input.variantId), '购物车内没有该商品规格。');
  const qty = input.qty === undefined ? line.qty : int(input.qty, 0, 9999, '采购数量需为非负整数。');
  if (qty === 0) {
    state.cart[member.id] = lines.filter(item => item !== line);
    return { ...line, qty: 0 };
  }
  if (qty !== line.qty || input.selected === true) {
    const { product, variant } = resolveVariant(state, line.productId, line.variantId);
    guard(qty <= effectiveVariant(state, product, variant).stock, '可用库存不足，请减少商品数量。');
  }
  line.qty = qty;
  if (typeof input.selected === 'boolean') line.selected = input.selected;
  return line;
}

function groupLines(state, member, input, now) {
  const requested = input.lines ?? state.cart[member.id]?.filter(item => item.selected !== false) ?? [];
  guard(Array.isArray(requested) && requested.length, '请先选择要结算的商品。');
  guard(!state.flags.inventoryConflict, '库存已发生变化，请核对后重试。');
  const requestedVariants = new Map();
  const sourceQuantities = new Map();
  for (const item of requested) {
    const { product, variant } = resolveVariant(state, item.productId, item.variantId);
    const effective = effectiveVariant(state, product, variant, now);
    const qty = int(item.qty, 1, 9999, '采购数量需为正整数。');
    const previous = requestedVariants.get(variant.id)?.qty || 0;
    const stockKey = variant.supplierVariantId ? product.supplierProductId + ':' + variant.supplierVariantId : variant.id;
    const requestedStock = (sourceQuantities.get(stockKey) || 0) + qty;
    guard(requestedStock <= effective.stock, product.title + '库存不足，请修改数量。');
    sourceQuantities.set(stockKey, requestedStock);
    requestedVariants.set(variant.id, { product, variant: effective, qty: previous + qty });
  }

  const groups = new Map();
  for (const { product, variant, qty } of requestedVariants.values()) {
    const shop = guard(state.shops.find(item => item.id === product.shopId && item.active !== false), '门店暂不可下单。');
    const fulfillment = input.fulfillment?.[shop.id] ?? (typeof input.fulfillment === 'string' ? input.fulfillment : 'delivery');
    guard(['delivery', 'pickup'].includes(fulfillment) && shop[fulfillment], '该门店暂不支持所选履约方式。');
    if (!groups.has(shop.id)) {
      const address = fulfillment === 'delivery' ? text(input.address ?? member.address, 160) : shop.address;
      guard(address, '请选择收货地址。');
      groups.set(shop.id, { shop, fulfillment, address, items: [] });
    }
    groups.get(shop.id).items.push({
      productId: product.id, variantId: variant.id, sku: variant.id, categoryId: product.categoryId,
      title: product.title, name: product.title, label: variant.label, variantName: variant.label,
      qty, unitPrice: variant.price, lineTotal: variant.price * qty, image: product.image,
      ...(variant.promotionId ? { promotionId: variant.promotionId, regularUnitPrice: variant.regularPrice } : {}),
      ...(product.supplierId ? {
        supplierId: product.supplierId, supplierProductId: product.supplierProductId,
        supplierVariantId: variant.supplierVariantId, supplierUnitCost: variant.supplierUnitCost
      } : {})
    });
  }
  return [...groups.values()];
}

function allocate(total, weights) {
  let remaining = total;
  let denominator = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map(weight => {
    const portion = denominator ? Math.min(weight, Math.round(remaining * weight / denominator)) : 0;
    remaining -= portion;
    denominator -= weight;
    return portion;
  });
}

function eligibleSubtotal(coupon, items) {
  if (!coupon.categoryIds?.length) return sum(items, 'lineTotal');
  return sum(items.filter(item => coupon.categoryIds.includes(item.categoryId)), 'lineTotal');
}

function bestCoupon(coupons, selectedId, eligible) {
  return (selectedId ? coupons.filter(coupon => coupon.id === selectedId) : coupons)
    .filter(eligible)
    .sort((first, second) => second.discount - first.discount || first.id.localeCompare(second.id))[0];
}

function promotionSubtotal(rule, items) {
  return sum((rule.productId ? items.filter(item => item.productId === rule.productId) : items).filter(item => !item.isAddon), 'lineTotal');
}

function promotionQty(rule, items) {
  return (rule.productId ? items.filter(item => item.productId === rule.productId) : items)
    .filter(item => !item.isAddon)
    .reduce((total, item) => total + item.qty, 0);
}

function promotionSaving(rule, items) {
  const market = promotionSubtotal(rule, items);
  if (market <= 0 || market < (rule.threshold || 0)) return 0;
  if (rule.type === '满减') return Math.min(market, rule.discount || 0);
  if (rule.type === '满折') {
    const rate = Number(rule.discountRate);
    return rate >= 10 && rate <= 99 ? Math.min(market, Math.round(market * (100 - rate) / 100)) : 0;
  }
  if (rule.type === '组合购') {
    return promotionQty(rule, items) >= (rule.bundleMinQty || 2) ? Math.min(market, rule.discount || 0) : 0;
  }
  return 0;
}

function bestPromotion(rules, items) {
  return rules
    .map(rule => ({ rule, saving: promotionSaving(rule, items) }))
    .filter(entry => entry.saving > 0)
    .sort((first, second) => second.saving - first.saving || first.rule.id.localeCompare(second.rule.id))[0];
}

function campaignFor(state,member,groups,id) {
  if(!id)return null;
  const campaign=guard(activeCampaigns(state).find(item=>item.id===id),'该活动已结束或未启用。');
  guard(campaign.kind!=='enterprise'||member.level==='企业会员','该活动仅限企业会员。');
  guard(campaign.members.some(person=>person.buyerId===member.id),'请先报名该活动。');
  guard(groups.every(group=>(!campaign.shopId||campaign.shopId===group.shop.id)&&
    group.items.every(item=>campaign.productIds.includes(item.productId))),'所选商品不在活动可购范围。');
  return campaign;
}

export function quote(state, actor, input = {}) {
  const member = requireBuyer(state, actor);
  const now = Date.now();
  const groups = groupLines(state, member, input, now);
  const campaign=campaignFor(state,member,groups,input.campaignId);
  const active = activePromotions(state, now);
  const promotions = active.filter(rule => ['满减', '满折', '组合购'].includes(rule.type));
  const giftRules = active.filter(rule => rule.type === '满赠');
  const addonRules = active.filter(rule => rule.type === '加价购');
  const optedAddons = new Set(Array.isArray(input.addonIds) ? input.addonIds : []);
  const coupons = activeCoupons(state, actor, now).filter(coupon => alreadyClaimed(member, coupon.id)?.status === '可用');
  const explicit = text(input.couponId, 40);
  const explicitCoupon = explicit && explicit !== 'none' ? guard(coupons.find(item => item.id === explicit), '所选优惠券当前不可用。') : null;
  const shops = groups.map(({ shop, fulfillment, address, items }) => {
    const mainSubtotal = sum(items, 'lineTotal');
    const basePromotion = mainSubtotal >= shop.promoAt ? Math.min(mainSubtotal, shop.reduction) : 0;
    const matched = bestPromotion(promotions.filter(rule => rule.shopId === shop.id), items);
    const rule = matched?.rule || null;
    const scheduledPromotion = matched?.saving || 0;
    const regularPromo=Math.max(basePromotion,scheduledPromotion);
    const campaignDiscount=campaign?Math.min(mainSubtotal-regularPromo,Math.round(mainSubtotal*(campaign.discountBps??0)/10000)):0;
    const promoDiscount=regularPromo+campaignDiscount;
    const remaining = mainSubtotal - promoDiscount;
    const storeCoupon = explicit === 'none' ? null : bestCoupon(coupons.filter(item => item.shopId === shop.id),
      explicitCoupon?.shopId === shop.id ? explicitCoupon.id : null,
      coupon => eligibleSubtotal(coupon, items) >= coupon.threshold && remaining > 0);
    const couponDiscount = storeCoupon ? Math.min(remaining, eligibleSubtotal(storeCoupon, items), storeCoupon.discount) : 0;
    const gifts = giftRules
      .filter(gift => gift.shopId === shop.id && promotionSubtotal(gift, items) >= (gift.threshold || 0))
      .map(gift => ({ promotionId: gift.id, title: gift.title, giftName: gift.giftName }));
    const eligibleAddons = addonRules
      .filter(addon => addon.shopId === shop.id && promotionSubtotal(addon, items) >= (addon.threshold || 0))
      .map(addon => ({ promotionId: addon.id, title: addon.title, giftName: addon.giftName, addPrice: addon.addPrice, threshold: addon.threshold }));
    const addons = eligibleAddons.filter(addon => optedAddons.has(addon.promotionId));
    const addonItems = addons.map(addon => ({
      productId: 'ADDON-' + addon.promotionId, variantId: 'ADDON-' + addon.promotionId, sku: 'ADDON-' + addon.promotionId,
      categoryId: shop.categoryId || 'digital', title: '【加价购】' + addon.giftName, name: '【加价购】' + addon.giftName,
      label: '换购专享', variantName: '换购专享', qty: 1, unitPrice: addon.addPrice, lineTotal: addon.addPrice,
      image: 'assets/cat_' + (shop.categoryId || 'digital') + '.png', isAddon: true, promotionId: addon.promotionId
    }));
    const fullItems = [...items, ...addonItems];
    const goodsSubtotal = mainSubtotal + sum(addonItems, 'lineTotal');
    return {
      shop: structuredClone(shop), shopId: shop.id, shopName: shop.name, merchantId: shop.merchantId,
      items: fullItems, address, fulfillment, goodsSubtotal, promoDiscount, couponDiscount,
      ...(campaign?{campaignId:campaign.id,campaignType:campaign.kind,campaignName:campaign.title,campaignDiscount}:{}),
      ...(gifts.length ? { gifts } : {}),
      ...(addons.length ? { addons } : {}),
      eligibleAddons,
      freightAmount: fulfillment === 'delivery' && mainSubtotal < shop.freeOver ? shop.freight : 0,
      couponIds: couponDiscount ? [storeCoupon.id] : [],
      promotionIds: [...new Set([
        ...items.map(item => item.promotionId).filter(Boolean),
        ...(scheduledPromotion && scheduledPromotion >= basePromotion ? [rule.id] : []),
        ...gifts.map(item => item.promotionId),
        ...addons.map(item => item.promotionId)
      ])]
    };
  });
  const allItems = shops.flatMap(shop => shop.items);
  const platformMatched = bestPromotion(promotions.filter(rule => !rule.shopId), allItems);
  const platformPromotion = platformMatched?.rule || null;
  if (platformPromotion) {
    const capacities = shops.map(shop => Math.min(shop.goodsSubtotal - shop.promoDiscount - shop.couponDiscount,
      promotionSubtotal(platformPromotion, shop.items)));
    const promoAmount = Math.min(platformMatched.saving, capacities.reduce((total, amount) => total + amount, 0));
    allocate(promoAmount, capacities).forEach((value, index) => {
      if (!value) return;
      shops[index].promoDiscount += value;
      if (!shops[index].promotionIds.includes(platformPromotion.id)) shops[index].promotionIds.push(platformPromotion.id);
    });
  }
  const platformGifts = giftRules
    .filter(gift => !gift.shopId && promotionSubtotal(gift, allItems) >= (gift.threshold || 0))
    .map(gift => ({ promotionId: gift.id, title: gift.title, giftName: gift.giftName }));
  if (platformGifts.length && shops[0]) {
    shops[0].gifts = [...(shops[0].gifts || []), ...platformGifts];
    for (const gift of platformGifts) if (!shops[0].promotionIds.includes(gift.promotionId)) shops[0].promotionIds.push(gift.promotionId);
  }
  const platformCoupon = explicit === 'none' ? null : bestCoupon(coupons.filter(item => !item.shopId),
    explicitCoupon && !explicitCoupon.shopId ? explicitCoupon.id : null,
    coupon => eligibleSubtotal(coupon, allItems) >= coupon.threshold);
  const platformWeights = shops.map(shop => platformCoupon ?
    Math.min(shop.goodsSubtotal - shop.promoDiscount - shop.couponDiscount, eligibleSubtotal(platformCoupon, shop.items)) : 0);
  const platformShare = allocate(Math.min(platformCoupon?.discount || 0, platformWeights.reduce((a, b) => a + b, 0)), platformWeights);
  shops.forEach((shop, index) => {
    if (!platformShare[index]) return;
    shop.couponDiscount += platformShare[index];
    shop.couponIds.push(platformCoupon.id);
  });
  guard(!explicitCoupon || shops.some(shop => shop.couponIds.includes(explicitCoupon.id)), '这组商品未达到所选优惠券使用条件。');

  const left = shops.map(shop => shop.goodsSubtotal - shop.promoDiscount - shop.couponDiscount);
  const points = int(input.pointDeduct ?? 0, 0, member.points, '积分余额不足或抵扣金额有误。');
  const allocations = allocate(Math.min(points, left.reduce((a, b) => a + b, 0)), left);
  shops.forEach((shop, index) => {
    shop.pointDeduct = allocations[index];
    shop.payAmount = left[index] - shop.pointDeduct + shop.freightAmount;
  });
  return {
    shops, campaignDiscount:shops.reduce((amount,item)=>amount+(item.campaignDiscount??0),0),
    items: allItems,
    goodsSubtotal: sum(shops, 'goodsSubtotal'), promoDiscount: sum(shops, 'promoDiscount'),
    couponDiscount: sum(shops, 'couponDiscount'), pointDeduct: sum(shops, 'pointDeduct'),
    freightAmount: sum(shops, 'freightAmount'), payAmount: sum(shops, 'payAmount')
  };
}

export function pay(state, actor, input) {
  const member = requireBuyer(state, actor);
  const preview = quote(state, actor, input);
  if (input.expectedPayAmount !== undefined) {
    guard(Number(input.expectedPayAmount) === preview.payAmount, '结算金额已变化，请重新核对。');
  }
  const parentId = nextId(state, 'TW');
  const createdAt = new Date().toISOString();
  const payment = text(input.payment || '微信支付', 32);
  guard(['微信支付', '支付宝'].includes(payment) || bankPayments.has(payment), '请选择可用付款方式。');
  const held = bankPayments.has(payment) && preview.payAmount > 0;
  const orders = preview.shops.map(({ shop, eligibleAddons: _unused, ...group }, index) => {
    const id = parentId + '-' + String(index + 1).padStart(2, '0');
    const order = {
      ...group, id, parentId, buyerId: member.id, buyerName: member.name,
      createdAt, paidAt: null, status: '待付款', payment,
      channel: (input.channel || actor.channel) === 'h5' ? 'h5' : 'pc',
      pickupCode: group.fulfillment === 'pickup' ? String(100000 + (state.sequence * 37 + index) % 900000) : null,
      refundedAmount: 0, invoicedAmount: 0, commissionBps: shop.commissionBps,
      commissionRate: shop.commissionBps / 10000, platformFee: 0, netSettlement: 0,
      ...(held ? { reservedStock: true, transferStatus: '待提交凭证', paymentStatus: '待提交凭证' } : {})
    };
    for (const item of order.items) {
      if (item.isAddon) continue;
      const { product, variant } = resolveVariant(state, item.productId, item.variantId);
      adjustVariantStock(state, product, variant, -item.qty);
    }
    if (!held) postPayment(state, order, createdAt);
    return order;
  });
  for (const couponId of new Set(orders.flatMap(order => order.couponIds))) {
    const claim = alreadyClaimed(member, couponId);
    claim.status = held ? '已锁定' : '已使用';
    claim.parentId = parentId;
    claim.orderId = orders.find(order => order.couponIds.includes(couponId)).id;
  }
  member.points -= preview.pointDeduct;
  if (!input.lines) {
    const purchased = new Set(orders.flatMap(order => order.items.map(item => item.variantId)));
    state.cart[member.id] = (state.cart[member.id] || []).filter(item => !purchased.has(item.variantId) || item.selected === false);
  }
  state.orders.unshift(...orders);
  return { parentId, orders, payAmount: preview.payAmount, paid: !held };
}

export function postPayment(state, order, paidAt) {
  guard(order.status === '待付款' && !order.paidAt && !state.ledger.some(item => item.id === 'PAY-' + order.id), '该订单已入账或无法重复核验。');
  order.paidAt = paidAt;
  order.status = '待发货';
  order.reservedStock = false;
  computeFinancials(order);
  state.ledger.unshift({
    id: 'PAY-' + order.id, type: 'payment', orderId: order.id, parentId: order.parentId, amount: order.payAmount,
    buyerId: order.buyerId, shopId: order.shopId, merchantId: order.merchantId, createdAt: paidAt,
    payment: order.payment, ...(order.transferReference ? { transferReference: order.transferReference } : {})
  });
}

