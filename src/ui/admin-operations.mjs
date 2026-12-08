const routes = [
  ['platform', /^sellers\.salesorganization\.application$/, 'applications'],
  ['platform|merchant', /^sellers\.(?:salesorganization\.list|merchantinfo)$/, 'merchants'],
  ['platform|merchant|shop', /(?:marketingdistributor|distributoraftersalesaddress)$/, 'shops'],
  ['platform|merchant|shop', /^(?:setting\.staff\.merchantstaff|setting\.merchantstaff|shopsetting\.staff\.merchantstaff)$/, 'staff'],
  ['platform|shop', /membermarketing$/, 'coupons'],
  ['platform|shop', /marketing\.coupon\.coupongive$/, 'coupon-records'],
  ['platform|shop', /(?:marketingsfullminus|marketingsfulldiscount|marketingsfullgift|marketingspluspricebuy|marketingpackage|limitedtimesale)$/, 'promotions'],
  ['platform', /^wxapp\.(?:manage\.(?:templateedit|wxshopsetting|colorstyle|openscreenad)|pcmall\.(?:design|loginpagesetting))$/, 'appearance'],
  ['platform', /^supply\.supplygoods\.supplier_goods_list$/, 'supplier-products'],
  ['platform', /^supply\.supplygoods\.suppliergoods$/, 'supplier-review'],
  ['platform', /^supply\.supplymanage\.supplier(?:_list)?$/, 'suppliers'],
  ['platform', /^financial\.settlement_supplier\.summary_supplier$/, 'supplier-settlement'],
  ['platform', /^financial\.invoice\.invoice-list$/, 'invoices'],
  ['platform', /^financial\.examine\.transfer$/, 'transfers'],
  ['platform', /^site\.(?:article\.planting|ugc\.ugcindex)$/, 'content'],
  ['platform', /^site\.ugc\.ugcreview$/, 'ugc-comments'],
  ['platform|shop', /^(?:site\.evaluate\.rate|entity\.rate)$/, 'reviews'],
  ['platform', /^rewardsstore\.rewarditem$/, 'point-products'],
  ['platform', /^rewardsstore\.rewardorder$/, 'point-orders'],
  ['platform|shop', /^(?:applications\.ec\.purchaseactivity|(?:applications|marketing)\.community\.activity)$/, 'campaigns'],
  ['platform|shop', /^(?:applications\.ec\.purchaseorder|(?:applications|marketing)\.community\.order)$/, 'campaign-orders'],
  ['platform|shop', /^member\.member\.(?:memberlist|members-lists)$/, 'members'],
  ['platform', /^member\.card\.managecard$/, 'member-levels'],
  ['platform', /^member\.card\.managecardorder$/, 'membership-orders'],
  ['platform', /^member\.card\.pointoverview$/, 'points-ledger']
];

export function operationsKind(role, id) {
  return routes.find(([roles,match]) => roles.split('|').includes(role) && match.test(id))?.[2] ?? null;
}
const value = (form,key) => String(form.get(key) ?? '').trim();
const enabled = (form,key='active') => form.get(key) === 'on';
const cents = (form,key) => Math.round(Number(value(form,key))*100);
const many = (form,key) => form.getAll(key).map((item) => String(item).trim()).filter(Boolean);
const textFields = (form,keys) => Object.fromEntries(keys.map((key) => [key,value(form,key)]));
const decisions = {
  'merchant':['merchant.review','applicationId'],
  'supplier':['supplier.review','supplierProductId'],
  'invoice':['invoice.review','invoiceId'],
  'transfer':['order.transferReview','orderId'],
  'content':['content.review','articleId'],
  'review':['review.moderate','reviewId']
};
const editingCommands = {
  'merchant-apply': (form) => ['merchant.apply',textFields(form,[
    'name','contact','phone','shopName','address','categoryId','license','merchantAccount','shopAccount'
  ])],
  'shop-save': (form,id) => ['shop.save',{shopId:id,...textFields(form,['name','address','hours','returnAddress']),
    pickup:enabled(form,'pickup'),delivery:enabled(form,'delivery'),
    ...(form.has('canSetActive')?{active:enabled(form)}:{})}],
  'staff-save': (form,id) => ['staff.save',{staffId:id,...textFields(form,['name','shopId','phone','role']),
    account:value(form,'account')||undefined,active:enabled(form)}],
  'coupon-save': (form,id) => ['coupon.save',{couponId:id,title:value(form,'title'),threshold:cents(form,'threshold'),
    discount:cents(form,'discount'),startsAt:value(form,'startsAt'),endsAt:value(form,'endsAt'),
    shopId:value(form,'shopId')||null,active:enabled(form)}],
  'coupon-toggle': (form,id) => ['coupon.enable',{couponId:id,active:enabled(form)}],
  'coupon-issue': (form) => ['coupon.issue',{memberId:value(form,'memberId'),couponId:value(form,'couponId')}],
  'promotion-save': (form,id) => ['promotion.save',{promotionId:id,...textFields(form,['title','type','startsAt','endsAt']),
    threshold:value(form,'threshold')?cents(form,'threshold'):0,
    ...(value(form,'discount')?{discount:cents(form,'discount')}:{}),
    ...(value(form,'discountRate')?{discountRate:Number(value(form,'discountRate'))}:{}),
    ...(value(form,'giftName')?{giftName:value(form,'giftName')}:{}),
    ...(value(form,'addPrice')?{addPrice:cents(form,'addPrice')}:{}),
    ...(value(form,'bundleMinQty')?{bundleMinQty:Number(value(form,'bundleMinQty'))}:{}),
    shopId:value(form,'shopId')||null,
    ...(value(form,'price')?{price:cents(form,'price')}:{}),productId:value(form,'productId')||null,active:enabled(form)}],
  'promotion-toggle': (form,id) => ['promotion.enable',{promotionId:id,active:enabled(form)}],
  'point-order-ship': (form,id) => ['points.order.fulfill',{orderId:id,company:value(form,'company'),waybill:value(form,'waybill')}],
  'point-order-complete': (form,id) => ['points.order.complete',{orderId:id}],
  'appearance-save': (form) => ['appearance.save',textFields(form,['channel','title','notice','banner','theme','rotationBanner','openingNotice'])],
  'supplier-save': (form,id) => {
    const labels=form.getAll('variantLabel'), ids=form.getAll('variantId'), prices=form.getAll('price'),
      costs=form.getAll('cost'), stocks=form.getAll('stock');
    return ['supplier.submit',{supplierProductId:id,...textFields(form,['supplierId','title','brand','categoryId']),
      variants:labels.map((label,index)=>({...(ids[index]?{id:ids[index]}:{}),label:String(label).trim(),
        price:Math.round(Number(prices[index])*100),cost:Math.round(Number(costs[index])*100),stock:Number(stocks[index])}))}];
  },
  'supplier-import': (form,id) => ['supplier.import',{supplierProductId:id,shopId:value(form,'shopId')||undefined,
    markupBps:Math.round(Number(value(form,'markup'))*100)}],
  'content-save': (form,id) => ['content.save',{articleId:id,...textFields(form,['kind','title','body','image']),
    status:enabled(form,'publish')?'已发布':'待审核'}],
  'point-product-save': (form,id) => ['points.product.save',{productId:id,...textFields(form,['title','image']),
    points:Number(value(form,'points')),stock:Number(value(form,'stock')),active:enabled(form)}],
  'campaign-save': (form,id) => ['campaign.save',{campaignId:id,...textFields(form,['kind','title','description','company']),
    shopId:value(form,'shopId')||undefined,productIds:many(form,'productIds'),active:enabled(form),
    minimum:Number(value(form,'minimum'))||undefined,startAt:value(form,'startAt')||undefined,endAt:value(form,'endAt')||undefined,
    discountBps:Math.round(Number(value(form,'discountPercent'))*100)}],
  'member-update': (form,id) => ['member.update',{memberId:id,level:value(form,'level'),active:enabled(form)}],
  'comment-approve': (form,id) => ['content.comment.moderate',{contentId:id.split('|')[0],commentId:id.split('|')[1],approved:true}],
  'comment-reject': (form,id) => ['content.comment.moderate',{contentId:id.split('|')[0],commentId:id.split('|')[1],
    approved:false,reason:value(form,'reason')}]
};

export function operationInput(action, form) {
  const id=value(form,'id')||undefined;
  if (Object.hasOwn(editingCommands,action)) return editingCommands[action](form,id);
  const [kind,decision]=action.split('-');
  if (Object.hasOwn(decisions,kind) && ['approve','reject'].includes(decision)) {
    const [type,key]=decisions[kind];
    const approved=decision==='approve';
    const payload={ [key]:id, approved };
    if (!approved) payload.reason=value(form,'reason');
    if (kind==='invoice'&&approved&&value(form,'number')) payload.number=value(form,'number');
    return [type,payload];
  }
  throw new Error('该操作当前不可用。');
}
