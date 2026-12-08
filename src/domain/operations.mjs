import { canRead, guard, int, nextId, requireRole, text } from './common.mjs';

const nowIso = () => new Date().toISOString();
const channels = ['pc', 'h5'];
const themes = ['blue', 'ice', 'teal'];
const frozenBanners = new Set(['assets/hero_retail.png', 'assets/cat_digital.png', 'assets/cat_home.png', 'assets/cat_care.png', 'assets/cat_food.png']);
const defaultAppearance = { title: '把好物选进日常', notice: '', banner: 'assets/hero_retail.png', theme: 'blue',
  rotationBanner: '', openingNotice: '', publishedAt: null };
const staffRoles = ['店长', '店员', '履约', '财务', '商品运营'];
const phonePattern = /^1\d{10}$/;
const activeShop = shop => shop.active !== false;

function phone(value) {
  const number = String(value ?? '').trim();
  guard(phonePattern.test(number), '请输入正确的 11 位手机号码。');
  return number;
}

function shopInScope(state, actor, id) {
  const shop = guard(state.shops.find(item => item.id === id), '门店不存在。');
  guard(actor.role === 'platform' ||
    actor.role === 'shop' && actor.shopId === shop.id ||
    actor.role === 'merchant' && actor.merchantId === shop.merchantId, '当前账号无权管理该门店范围。');
  return shop;
}

function platformOrOwnMarketing(state, actor, requestedShop, existing) {
  requireRole(actor, 'platform', 'shop');
  const shopId = requestedShop === undefined ? existing?.shopId ?? (actor.role === 'shop' ? actor.shopId : null) : requestedShop || null;
  if (actor.role === 'shop') {
    guard(shopId === actor.shopId && (!existing || existing.shopId === actor.shopId), '超出当前门店营销范围。');
  }
  if (shopId) guard(activeShop(shopInScope(state, actor, shopId)), '门店当前未启用。');
  return shopId;
}

function timeWindow(input, current, required = false) {
  const normalize = value => {
    if (value === undefined || value === null || value === '') return null;
    const time = Date.parse(value);
    guard(Number.isFinite(time), '活动日期格式不正确。');
    return new Date(time).toISOString();
  };
  const starts = normalize(input.startsAt === undefined ? current?.startsAt : input.startsAt);
  const ends = normalize(input.endsAt === undefined ? current?.endsAt : input.endsAt);
  guard(!required || starts && ends, '请填写活动开始与结束时间。');
  guard(!starts || !ends || starts < ends, '结束时间须晚于开始时间。');
  return { startsAt: starts, endsAt: ends };
}

function activeAt(record, time) {
  return record.active !== false &&
    (!record.startsAt || Date.parse(record.startsAt) <= time) &&
    (!record.endsAt || time < Date.parse(record.endsAt));
}

export function activeCoupons(state, actor, now = Date.now()) {
  const member = actor?.role === 'buyer' && state.members.find(item => item.id === actor.id);
  const openShopIds = new Set(state.shops.filter(activeShop).map(shop => shop.id));
  return state.coupons.filter(item => activeAt(item, now) &&
    (!item.shopId || openShopIds.has(item.shopId)) && (!member || !item.level || item.level === member.level));
}

export function activePromotions(state, now = Date.now()) {
  const openShopIds = new Set(state.shops.filter(activeShop).map(shop => shop.id));
  const productIds = new Set(state.products.filter(item => item.status === '销售中' && openShopIds.has(item.shopId)).map(item => item.id));
  return (state.promotions || []).filter(item => activeAt(item, now) &&
    (!item.shopId || openShopIds.has(item.shopId)) && (!item.productId || productIds.has(item.productId)));
}

export function visibleApplications(state, actor) {
  const rows = state.applications || [];
  if (actor?.role === 'platform') return rows;
  if (actor?.role === 'merchant') return rows.filter(item => item.merchantId === actor.merchantId || item.applicantId === actor.id);
  if (actor?.role === 'applicant') return rows.filter(item => item.applicantId === actor.id);
  return [];
}

export function visibleStaff(state, actor) {
  return (state.staff || []).filter(item => ['platform', 'merchant', 'shop'].includes(actor?.role) && canRead(actor, item));
}

export function visibleCoupons(state, actor) {
  if (actor?.role === 'platform') return state.coupons;
  if (actor?.role === 'shop') return state.coupons.filter(item => item.shopId === actor.shopId);
  return activeCoupons(state, actor);
}

export function visiblePromotions(state, actor) {
  if (actor?.role === 'platform') return state.promotions || [];
  if (actor?.role === 'shop') return (state.promotions || []).filter(item => item.shopId === actor.shopId);
  return activePromotions(state);
}

export function buyerAppearance(state, channel) {
  return { ...defaultAppearance, ...state.appearance?.[channel] };
}

function applyMerchant(state, actor, input) {
  requireRole(actor, 'platform', 'merchant', 'applicant');
  const name = guard(text(input.name ?? input.merchantName, 60), '请填写商户主体名称。');
  const contact = guard(text(input.contact ?? input.contactName, 32), '请填写申请联系人。');
  const number = phone(input.phone);
  const shopName = guard(text(input.shopName, 60), '请填写默认门店名称。');
  const address = guard(text(input.address, 120), '请填写默认门店地址。');
  const category = guard(state.categories.find(item => item.id === input.categoryId || item.name === input.categoryId), '请选择主营品类。');
  const merchantAccount = phone(input.merchantAccount || number);
  const shopAccount = phone(input.shopAccount || number);
  guard(!(state.applications || []).some(item => item.status === '待审核' &&
    (item.name === name || item.merchantAccount === merchantAccount || item.shopAccount === shopAccount)), '该主体或账号已有待审核申请。');
  const item = {
    id: nextId(state, 'AP'), name, contact, phone: number, merchantAccount, shopAccount,
    shopName, address, categoryId: category.id, applicantId: actor.id,
    license: text(input.license || input.licenseNo, 32), status: '待审核', reviewReason: '', createdAt: nowIso()
  };
  (state.applications ||= []).unshift(item);
  return item;
}

function reviewMerchant(state, actor, input) {
  requireRole(actor, 'platform');
  const item = guard(state.applications?.find(row => row.id === input.applicationId), '找不到入驻申请。');
  guard(typeof input.approved === 'boolean', '请选择入驻审核结果。');
  if (item.status === '已通过' && input.approved) return item;
  guard(item.status === '待审核', '该申请已完成审核。');
  item.reviewedAt = nowIso();
  if (!input.approved) {
    item.status = '已驳回';
    item.reviewReason = guard(text(input.reason), '请填写驳回原因。');
    return item;
  }

  guard(!state.merchants.some(row => row.name === item.name || row.account === item.merchantAccount) && item.merchantAccount !== '10000000017',
    '商户主体或商家账号已启用。');
  guard(!state.shops.some(row => row.account === item.shopAccount) &&
    !(state.staff || []).some(row => row.account === item.shopAccount), '默认门店账号已被使用。');
  const merchant = {
    id: nextId(state, 'M'), name: item.name, contact: item.contact, phone: item.phone,
    account: item.merchantAccount, status: '已启用', active: true, license: item.license || '', createdAt: item.reviewedAt
  };
  const shop = {
    id: nextId(state, 'SH'), merchantId: merchant.id, name: item.shopName, account: item.shopAccount,
    address: item.address, returnAddress: item.address, categoryId: item.categoryId,
    city: item.address.slice(0, 5), distance: 8, pickup: true, delivery: true, hours: '09:30–20:30',
    commissionBps: 500, commissionRate: .05, freight: 800, freeOver: 12900, promoAt: 0, reduction: 0,
    active: true, rating: null, fans: '0', type: '入驻门店', createdAt: item.reviewedAt
  };
  const staff = {
    id: nextId(state, 'EMP'), shopId: shop.id, merchantId: merchant.id, name: item.contact, phone: item.phone,
    account: item.shopAccount, role: '店长', active: true, createdAt: item.reviewedAt
  };
  state.merchants.unshift(merchant);
  state.shops.unshift(shop);
  (state.staff ||= []).unshift(staff);
  Object.assign(item, { status: '已通过', reviewReason: '', merchantId: merchant.id, shopId: shop.id, staffId: staff.id });
  return item;
}

function saveShop(state, actor, input) {
  const shop = shopInScope(state, actor, input.shopId || actor.shopId);
  for (const [field, label, limit] of [
    ['name', '门店名称', 60], ['address', '营业地址', 120], ['hours', '营业时间', 40], ['returnAddress', '售后地址', 120]
  ]) {
    if (input[field] !== undefined) shop[field] = guard(text(input[field], limit), '请填写' + label + '。');
  }
  for (const key of ['pickup', 'delivery']) if (typeof input[key] === 'boolean') shop[key] = input[key];
  guard(shop.pickup || shop.delivery, '需保留至少一种履约方式。');
  if (input.active !== undefined) {
    requireRole(actor, 'platform', 'merchant');
    guard(typeof input.active === 'boolean', '请选择门店启用状态。');
    shop.active = input.active;
  }
  if (input.freight !== undefined) shop.freight = int(input.freight, 0, 100000, '配送费必须为非负整数分。');
  if (input.freeOver !== undefined) shop.freeOver = int(input.freeOver, 0, 10000000, '免配送费门槛必须为非负整数分。');
  shop.updatedAt = nowIso();
  return shop;
}

function saveStaff(state, actor, input) {
  requireRole(actor, 'platform', 'merchant', 'shop');
  const existing = input.staffId ? guard(state.staff.find(item => item.id === input.staffId), '门店员工不存在。') : null;
  const shop = shopInScope(state, actor, input.shopId || existing?.shopId || actor.shopId);
  guard(!existing || existing.shopId === shop.id, '员工账号属于另一家门店。');
  const name = guard(text(input.name ?? existing?.name, 32), '请填写员工姓名。');
  const number = phone(input.phone ?? existing?.phone);
  const account = phone(input.account ?? existing?.account ?? number);
  const role = input.role || existing?.role || '店员';
  guard(staffRoles.includes(role), '请选择有效的门店员工岗位。');
  guard(!state.staff.some(item => item !== existing && (item.account === account || item.phone === number && item.shopId === shop.id)), '门店员工账号或手机号已存在。');
  const active = input.active ?? existing?.active ?? true;
  guard(typeof active === 'boolean', '请选择员工账号启用状态。');
  if (existing && existing.account === shop.account) {
    guard(account === shop.account && role === '店长' && active, '默认门店管理员须保持启用。');
  }
  const values = { shopId: shop.id, merchantId: shop.merchantId, name, phone: number, account, role, active, updatedAt: nowIso() };
  if (existing) return Object.assign(existing, values);
  const staff = { id: nextId(state, 'EMP'), ...values, createdAt: values.updatedAt };
  state.staff.unshift(staff);
  return staff;
}

function saveCoupon(state, actor, input) {
  const existing = input.couponId ? guard(state.coupons.find(item => item.id === input.couponId), '找不到此优惠券。') : null;
  const shopId = platformOrOwnMarketing(state, actor, input.shopId, existing);
  const title = guard(text(input.title ?? input.name ?? existing?.title, 60), '请填写优惠券名称。');
  const threshold = int(input.threshold ?? existing?.threshold, 0, 100000000, '券门槛须为非负整数分。');
  const discount = int(input.discount ?? existing?.discount, 1, 100000000, '券面额须为大于零的整数分。');
  const activity = timeWindow(input, existing);
  const active = input.active ?? existing?.active ?? true;
  guard(typeof active === 'boolean', '请选择优惠券启用状态。');
  const values = { title, name: title, shopId, threshold, discount, active, ...activity, updatedAt: nowIso() };
  if (existing) return Object.assign(existing, values);
  const coupon = { id: nextId(state, 'CP'), ...values, createdAt: values.updatedAt };
  state.coupons.unshift(coupon);
  return coupon;
}

function enableMarketing(state, actor, input, field, idKey) {
  const item = guard(state[field]?.find(row => row.id === input[idKey]), '找不到此营销活动。');
  platformOrOwnMarketing(state, actor, undefined, item);
  guard(typeof input.active === 'boolean', '请选择启用或停用。');
  item.active = input.active;
  item.updatedAt = nowIso();
  return item;
}

const promotionTypes = ['满减', '限时特惠', '满折', '满赠', '加价购', '组合购'];

export function describePromotion(rule) {
  if (!rule) return '';
  const yuan = cents => '¥' + (Number(cents || 0) / 100).toFixed(2);
  if (rule.type === '限时特惠') return rule.price != null ? '特惠价 ' + yuan(rule.price) : '限时立减 ' + yuan(rule.discount);
  if (rule.type === '满折') {
    const fold = rule.discountRate ? (rule.discountRate / 10).toFixed(rule.discountRate % 10 ? 1 : 0) : '9';
    return (rule.threshold ? '满 ' + yuan(rule.threshold) + ' ' : '') + '享 ' + fold + ' 折';
  }
  if (rule.type === '满赠') return (rule.threshold ? '满 ' + yuan(rule.threshold) + ' ' : '') + '赠 ' + (rule.giftName || '好礼');
  if (rule.type === '加价购') return (rule.threshold ? '满 ' + yuan(rule.threshold) + ' ' : '') + '加 ' + yuan(rule.addPrice) + ' 换购 ' + (rule.giftName || '专享好物');
  if (rule.type === '组合购') return '满 ' + (rule.bundleMinQty || 2) + ' 件组合立省 ' + yuan(rule.discount);
  return '满 ' + yuan(rule.threshold) + ' 减 ' + yuan(rule.discount);
}

export function shopPromotionsFor(state, shopId, productId = null, now = Date.now()) {
  return activePromotions(state, now).filter(item =>
    (!item.shopId || item.shopId === shopId) && (!item.productId || !productId || item.productId === productId)
  );
}

function savePromotion(state, actor, input) {
  const promotions = state.promotions ||= [];
  const existing = input.promotionId ? guard(promotions.find(item => item.id === input.promotionId), '找不到此促销活动。') : null;
  const shopId = platformOrOwnMarketing(state, actor, input.shopId, existing);
  const title = guard(text(input.title ?? input.name ?? existing?.title, 60), '请填写促销名称。');
  const type = input.type ?? existing?.type;
  guard(promotionTypes.includes(type), '请选择可用促销类型。');
  const productId = input.productId === undefined ? existing?.productId || null : input.productId || null;
  if (productId) guard(state.products.some(item => item.id === productId && (!shopId || item.shopId === shopId)), '促销商品不在当前门店范围。');
  const threshold = int(input.threshold ?? existing?.threshold ?? 0, 0, 100000000, '活动门槛须为非负整数分。');
  const specifiedPrice = input.price ?? input.salePrice ?? (input.discount !== undefined ? null : existing?.price) ?? null;
  const price = type === '限时特惠' && specifiedPrice !== null ? int(specifiedPrice, 1, 100000000, '特惠价须为正整数分。') : null;
  guard(price === null || productId, '固定特惠价需要选择指定商品。');
  let discount = 0;
  const extra = {};
  if (type === '满折') {
    extra.discountRate = int(input.discountRate ?? existing?.discountRate, 10, 99, '满折折扣须为 10 至 99 的整数（如 90 表示 9 折）。');
  } else if (type === '满赠') {
    extra.giftName = guard(text(input.giftName ?? existing?.giftName, 80), '请填写赠品名称。');
  } else if (type === '加价购') {
    extra.giftName = guard(text(input.giftName ?? existing?.giftName, 80), '请填写换购商品名称。');
    extra.addPrice = int(input.addPrice ?? existing?.addPrice, 1, 100000000, '换购加价须为正整数分。');
  } else if (type === '组合购') {
    extra.bundleMinQty = int(input.bundleMinQty ?? existing?.bundleMinQty ?? 2, 2, 20, '组合购起购件数须为 2 至 20 件。');
    discount = int(input.discount ?? existing?.discount, 1, 100000000, '组合立省金额须为正整数分。');
  } else {
    discount = price === null ? int(input.discount ?? existing?.discount, 1, 100000000, '促销减免须为正整数分。') : 0;
  }
  const activity = timeWindow(input, existing, true);
  const active = input.active ?? existing?.active ?? true;
  guard(typeof active === 'boolean', '请选择促销启用状态。');
  const values = { title, type, shopId, productId, threshold, discount, price, ...extra, active, ...activity, updatedAt: nowIso() };
  if (existing) {
    for (const stale of ['discountRate', 'giftName', 'addPrice', 'bundleMinQty']) {
      if (!Object.hasOwn(extra, stale)) delete existing[stale];
    }
    return Object.assign(existing, values);
  }
  const promotion = { id: nextId(state, 'PROM'), ...values, createdAt: values.updatedAt };
  promotions.unshift(promotion);
  return promotion;
}

function saveAppearance(state, actor, input) {
  requireRole(actor, 'platform');
  const channel = input.channel;
  guard(channels.includes(channel), '请选择商城渠道。');
  const existing = buyerAppearance(state, channel);
  const title = guard(text(input.title ?? existing.title, 40), '请输入商城主标题。');
  const notice = text(input.notice ?? input.announcement ?? existing.notice, 120);
  const banner = String(input.banner ?? existing.banner);
  const theme = String(input.theme ?? existing.theme);
  const rotationBanner = channel==='pc' ? String(input.rotationBanner ?? existing.rotationBanner) : '';
  const openingNotice = channel==='h5' ? text(input.openingNotice ?? existing.openingNotice, 120) : '';
  guard(frozenBanners.has(banner), '请选择系统内置主图素材。');
  guard(!rotationBanner || (frozenBanners.has(rotationBanner) && banner!==rotationBanner), '轮播图须选择与主图不同的素材。');
  guard(themes.includes(theme), '请选择已内置的主题配色。');
  (state.appearance ||= {})[channel] = { title, notice, banner, theme, rotationBanner, openingNotice, publishedAt: nowIso() };
  return state.appearance[channel];
}

export function visibleSupplierProducts(state, actor) {
  const rows = state.supplierProducts || [];
  if (actor?.role === 'platform') return rows;
  if (actor?.role === 'supplier') return rows.filter(item => item.supplierId === actor.supplierId);
  if (['merchant', 'shop'].includes(actor?.role)) return rows.filter(item => item.status === '销售中');
  return [];
}

function submitSupplier(state, actor, input) {
  requireRole(actor, 'platform', 'supplier');
  const existing = input.supplierProductId ? guard(state.supplierProducts.find(item => item.id === input.supplierProductId), '找不到供货商品。') : null;
  const supplierId = input.supplierId || existing?.supplierId || actor.supplierId;
  guard(actor.role === 'platform' || supplierId === actor.supplierId, '只能提报本供应商商品。');
  guard(!existing || existing.supplierId === supplierId, '不可变更原供货商品所属供应商。');
  guard(state.suppliers.some(item => item.id === supplierId && item.active), '请选择可用的供应商。');
  const title = guard(text(input.title ?? input.name ?? existing?.title, 65), '请填写供货商品名称。');
  const brand = guard(text(input.brand ?? existing?.brand, 32), '请填写商品品牌。');
  const categoryId = input.categoryId || existing?.categoryId;
  const category = guard(state.categories.find(item => item.id === categoryId), '请选择供货商品类目。');
  const raw = input.variants ?? existing?.variants;
  guard(Array.isArray(raw) && raw.length && raw.length <= 20, '请添加一至二十种供货规格。');
  const id = existing?.id || nextId(state, 'SUP');
  const variants = raw.map((row, index) => {
    const label = guard(text(row.label ?? row.name, 48), '请填写供货规格名称。');
    const price = int(row.price, 1, 100000000, '代销参考价须为正整数分。');
    const cost = int(row.cost, 1, price, '供价须为正整数分且不高于代销参考价。');
    const stock = int(row.stock, 0, 999999, '供货库存须为非负整数。');
    const variantId = row.id || existing?.variants[index]?.id || id + '-' + (index + 1);
    guard(!row.id || existing?.variants.some(item => item.id === row.id), '不可指定外部供货规格编号。');
    return { id: variantId, label, name: label, price, cost, stock };
  });
  const ids = new Set(variants.map(row => row.id));
  guard(ids.size === variants.length, '供货规格编号不能重复。');
  const imports = state.products.filter(item => item.supplierProductId === id);
  guard(!imports.some(item => item.variants.some(row => !ids.has(row.supplierVariantId))), '已引入的供货规格需保留。');
  const values = {
    id, supplierId, title, name: title, brand, categoryId, image: category.image,
    variants, status: '待平台审核', reviewReason: '', updatedAt: nowIso()
  };
  const item = existing ? Object.assign(existing, values) : { ...values, createdAt: values.updatedAt };
  if (!existing) state.supplierProducts.unshift(item);
  for (const product of imports) product.status = '供货审核中';
  synchronizeSupplierStock(state, item);
  return item;
}

function reviewSupplier(state, actor, input) {
  requireRole(actor, 'platform');
  const item = guard(state.supplierProducts.find(item => item.id === input.supplierProductId), '找不到供货商品。');
  guard(item.status === '待平台审核', '仅待平台审核供货商品可审批。');
  guard(typeof input.approved === 'boolean', '请选择供货审核结果。');
  item.status = input.approved ? '销售中' : '已驳回';
  item.reviewReason = input.approved ? '' : guard(text(input.reason), '请填写供货驳回原因。');
  item.reviewedAt = nowIso();
  for (const product of state.products.filter(row => row.supplierProductId === item.id)) {
    product.status = input.approved ? '销售中' : '供货已驳回';
    if (input.approved) updateConsignedListing(state, product, item);
  }
  synchronizeSupplierStock(state, item);
  return item;
}

function updateConsignedListing(state, product, source) {
  const category = state.categories.find(item => item.id === source.categoryId);
  const previous = new Map(product.variants.map(variant => [variant.supplierVariantId, variant]));
  let variantSequence = Math.max(product.variants.length, ...product.variants.map(variant => Number(variant.id.split('-').at(-1)) || 0));
  const markup = product.markupBps || 0;
  const variants = source.variants.map(variant => ({
    id: previous.get(variant.id)?.id || product.id + '-' + ++variantSequence,
    label: variant.label, name: variant.name,
    price: Math.round(variant.price * (10000 + markup) / 10000), stock: variant.stock,
    supplierVariantId: variant.id, supplierUnitCost: variant.cost
  }));
  const price = Math.min(...variants.map(variant => variant.price));
  Object.assign(product, {
    title: source.title, name: source.title, brand: source.brand,
    categoryId: category.id, category: category.name, cat: category.name, image: category.image, img: category.image,
    price, vipPrice: price, marketPrice: price, variants
  });
}

function importSupplier(state, actor, input) {
  requireRole(actor, 'shop', 'merchant');
  const shop = shopInScope(state, actor, input.shopId || actor.shopId);
  guard(activeShop(shop), '门店当前未启用。');
  const source = guard(state.supplierProducts.find(item => item.id === input.supplierProductId && item.status === '销售中'), '仅已获平台审核的供货商品可代销。');
  const repeated = state.products.find(item => item.supplierProductId === source.id && item.shopId === shop.id);
  if (repeated) return repeated;
  const markup = int(input.markupBps ?? 0, 0, 10000, '加价率应在 0% 至 100%。');
  const id = nextId(state, 'SP');
  const record = {
    id, shopId: shop.id, merchantId: shop.merchantId,
    description: '由审核通过的供应商供货，门店提供销售服务。',
    source: '供应商代销', supplierId: source.supplierId, supplierProductId: source.id,
    markupBps: markup, sold: 0, sales: 0, status: '销售中', variants: [], importedAt: nowIso()
  };
  updateConsignedListing(state, record, source);
  state.products.unshift(record);
  return record;
}

export function supplierVariant(state, product, variant) {
  if (!product.supplierProductId) return null;
  const source = state.supplierProducts?.find(item => item.id === product.supplierProductId);
  const original = source?.variants.find(item => item.id === variant.supplierVariantId);
  return original ? { product: source, variant: original } : null;
}

function synchronizeSupplierStock(state, source) {
  for (const product of state.products.filter(item => item.supplierProductId === source.id)) {
    for (const variant of product.variants) {
      variant.stock = source.status === '销售中' ? source.variants.find(item => item.id === variant.supplierVariantId)?.stock || 0 : 0;
    }
  }
}

export function effectiveVariant(state, product, variant, now = Date.now()) {
  const source = supplierVariant(state, product, variant);
  const stock = product.supplierProductId ? (source?.product.status === '销售中' ? source.variant.stock : 0) : variant.stock;
  const schedule = activePromotions(state, now).filter(item => item.type === '限时特惠' &&
    (!item.shopId || item.shopId === product.shopId) && (!item.productId || item.productId === product.id));
  const eligible = schedule.map(item => ({
    item, price: item.price ?? Math.max(1, variant.price - item.discount)
  })).filter(row => row.price < variant.price).sort((a, b) => a.price - b.price);
  const current = eligible[0];
  return {
    ...variant, stock,
    ...(current ? { price: current.price, regularPrice: variant.price, promotionId: current.item.id, offerEndsAt: current.item.endsAt } : {}),
    ...(source ? { supplierUnitCost: source.variant.cost } : {})
  };
}

export function adjustVariantStock(state, product, variant, delta) {
  const info = supplierVariant(state, product, variant);
  if (product.supplierProductId) guard(info, '原供货规格已变动，请联系门店。');
  const item = info?.variant || variant;
  guard(item.stock + delta >= 0, '可用库存不足，请核对商品数量。');
  item.stock += delta;
  if (info) synchronizeSupplierStock(state, info.product);
}

export function supplierSettlement(state, actor) {
  if (!['platform', 'merchant', 'shop', 'supplier'].includes(actor?.role)) return [];
  const results = new Map();
  const refundedUnits = new Map();
  const refundLedger = new Map(state.ledger.filter(item => item.type === 'refund').map(item => [item.refundId, item.id]));
  const paymentLedger = new Map(state.ledger.filter(item => item.type === 'payment').map(item => [item.orderId, item.id]));
  for (const refund of state.refunds.filter(item => item.status === '退款完成')) {
    if (!refundedUnits.has(refund.orderId)) refundedUnits.set(refund.orderId, new Map());
    const rows = refundedUnits.get(refund.orderId);
    for (const item of refund.items || []) {
      const previous = rows.get(item.variantId) || { qty: 0, ledgerIds: [] };
      previous.qty += item.qty;
      if (refundLedger.has(refund.id)) previous.ledgerIds.push(refundLedger.get(refund.id));
      rows.set(item.variantId, previous);
    }
  }
  for (const order of state.orders.filter(item => item.paidAt && (actor.role === 'supplier' || canRead(actor, item)))) {
    for (const item of order.items) {
      if (!item.supplierId || actor.role === 'supplier' && item.supplierId !== actor.supplierId) continue;
      if (!results.has(item.supplierId)) results.set(item.supplierId, {
        supplierId: item.supplierId, supplierName: state.suppliers.find(row => row.id === item.supplierId)?.name || item.supplierId,
        orderCount: 0, soldQty: 0, returnedQty: 0, grossSupplyAmount: 0, refundSupplyAmount: 0, netSupplyAmount: 0, details: []
      });
      const group = results.get(item.supplierId);
      const returned = refundedUnits.get(order.id)?.get(item.variantId);
      const returnedQty = Math.min(item.qty, returned?.qty || 0);
      const grossSupplyAmount = item.qty * item.supplierUnitCost;
      const refundSupplyAmount = returnedQty * item.supplierUnitCost;
      const netSupplyAmount = grossSupplyAmount - refundSupplyAmount;
      group.details.push({
        orderId: order.id, parentId: order.parentId, shopId: order.shopId, merchantId: order.merchantId,
        variantId: item.variantId, title: item.title, qty: item.qty, returnedQty, unitCost: item.supplierUnitCost,
        paymentLedgerId: paymentLedger.get(order.id) || null, refundLedgerIds: returned?.ledgerIds || [],
        grossSupplyAmount, refundSupplyAmount, netSupplyAmount
      });
      group.soldQty += item.qty;
      group.returnedQty += returnedQty;
      group.grossSupplyAmount += grossSupplyAmount;
      group.refundSupplyAmount += refundSupplyAmount;
      group.netSupplyAmount += netSupplyAmount;
    }
  }
  for (const group of results.values()) group.orderCount = new Set(group.details.map(item => item.orderId)).size;
  return [...results.values()];
}

function issueCoupon(state, actor, input) {
  requireRole(actor, 'platform', 'shop');
  const coupon = guard(state.coupons.find(item => item.id === input.couponId), '找不到此优惠券。');
  platformOrOwnMarketing(state, actor, undefined, coupon);
  guard(activeAt(coupon, Date.now()), '该优惠券当前未启用或不在有效期内。');
  const member = guard(state.members.find(item => item.id === input.memberId && item.active !== false), '目标会员不存在或已停用。');
  if (actor.role === 'shop') {
    guard(state.orders.some(order => order.buyerId === member.id && order.shopId === actor.shopId), '该会员不在本店经营范围内。');
  }
  const existing = (member.coupons || []).find(entry => entry.couponId === coupon.id);
  if (existing) return { ...existing, memberId: member.id, couponId: coupon.id };
  const claim = { couponId: coupon.id, status: '可用', claimedAt: nowIso(), source: '后台发放', operatorId: actor.id };
  (member.coupons ||= []).push(claim);
  return { ...claim, memberId: member.id };
}

export const operationCommands = {
  'merchant.apply': applyMerchant,
  'merchant.review': reviewMerchant,
  'shop.save': saveShop,
  'staff.save': saveStaff,
  'coupon.save': saveCoupon,
  'coupon.enable': (state, actor, input) => enableMarketing(state, actor, input, 'coupons', 'couponId'),
  'coupon.issue': issueCoupon,
  'promotion.save': savePromotion,
  'promotion.enable': (state, actor, input) => enableMarketing(state, actor, input, 'promotions', 'promotionId'),
  'appearance.save': saveAppearance,
  'supplier.submit': submitSupplier,
  'supplier.review': reviewSupplier,
  'supplier.import': importSupplier
};

