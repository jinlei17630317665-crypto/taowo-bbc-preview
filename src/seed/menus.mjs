import data from './menus.json' with { type: 'json' };

export const menusByRole = data;

const handlers = [
  [/^overview$/, 'overview'],
  [/salesorganization\.application$/, 'merchant-review'],
  [/salesorganization\.list$|sellers\.merchantinfo$|marketingdistributor$/, 'shops'],
  [/goodsaudit$|suppliergoods$/, 'product-review'],
  [/goodsphysical$/, 'products'],
  [/tradenormal(?:shop)?orders$|normalordersupload$/, 'orders'],
  [/aftersaleslist$|aftersalesrefundlist$|refunderrorlogs$/, 'refunds'],
  [/summary(?:_supplier)?$|bspay\.trades$|adapay_trades$|servicepayment$|tradepayment$/, 'finance'],
  [/membermarketing$/, 'coupon'],
  [/templateedit$|pcmall\.design$|loginpagesetting$/, 'appearance']
];

function viewFor(role, id) {
  if (role === 'shop' && id === 'entity.goodsphysical') return 'product-submit';
  return handlers.find(([rule]) => rule.test(id))?.[1] ?? 'config';
}

function flatten(role, nodes, parents = []) {
  return nodes.flatMap((node) => {
    if (node.children?.length) return flatten(role, node.children, [...parents,node]);
    return [{ ...node, role, view:viewFor(role,node.id),
      group:parents[0]?.id ?? node.id, guide:[...parents.map(({name}) => name),node.name] }];
  });
}

const routes = Object.fromEntries(Object.entries(data).map(([role,nodes]) => [
  role, new Map(flatten(role,nodes).map((node) => [node.id,node]))
]));

export function routesFor(role) {
  return Object.hasOwn(routes,role) ? [...routes[role].values()] : [];
}

export function getRoute(role,id) {
  return Object.hasOwn(routes,role) ? routes[role].get(id) : undefined;
}
