const textEscape = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
export const html = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => textEscape[character]);
const amountFormat = new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const smallDate = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit'});
const fullDate = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const cash = (cents) => '¥' + amountFormat.format(Number(cents ?? 0) / 100);
export const when = (value) => value && Number.isFinite(Date.parse(value)) ? fullDate.format(new Date(value)) : '—';

const glyphs = {
  overview:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  entity:'<path d="m3 7 9-4 9 4-9 4-9-4Zm0 0v10l9 4 9-4V7M12 11v10"/>',
  order:'<path d="M8 4h8m-8 0V2m8 2V2m-8 2H5v17h14V4h-3M8 10h8m-8 5h8"/>',
  member:'<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  sellers:'<path d="M4 10h16l-2-5H6l-2 5Zm1 1v9h14v-9M10 20v-5h4v5"/>',
  supply:'<path d="M3 5h12v12H3V5Zm12 5h4l2 3v4h-6"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  marketing:'<path d="M4 4h8l8 8-8 8-8-8V4Z"/><circle cx="8.5" cy="8.5" r=".8"/>',
  site:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8m-8 5h8"/>',
  financial:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h2m6 0h2"/><circle cx="12" cy="12" r="2"/>',
  companydata:'<path d="M4 19h16M7 16v-4m5 4V6m5 10V9"/>',
  wxapp:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-12 0v11"/>',
  rewardsstore:'<path d="m12 3 2.6 5.6 6.1.8-4.5 4.4 1.1 6.2-5.3-2.9L6.7 20l1.1-6.2-4.5-4.4 6.1-.8L12 3Z"/>',
  applications:'<path d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v6H4zM17 15v6m-3-3h6"/>',
  setting:'<circle cx="12" cy="12" r="3"/><path d="M9 3h6l1 3 3 1 2 4-2 3 .5 3-4.5 3-3-1-3 1-4.5-3 .5-3-2-3 2-4 3-1 1-3Z"/>'
};
const iconAlias = { statistics:'companydata', store:'sellers', shopsetting:'setting' };
export function groupIcon(id) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(glyphs[iconAlias[id] ?? id] ?? glyphs.overview)+'</svg>';
}

export function badge(status) {
  const color = ['销售中','已完成','退款完成','启用','已通过','已公开','已发布','已开','已引入','可用','已核验'].includes(status) ? 'teal'
    : ['已发货','待收货','待验货','已使用'].includes(status) ? 'blue'
    : ['退款失败','已驳回','库存预警'].includes(status) ? 'danger'
      : String(status).startsWith('待') || status === '已锁定' ? 'gold' : 'neutral';
  return '<span class="badge badge-'+color+'">'+html(status || '—')+'</span>';
}
export function table(headers, rows, empty='当前筛选范围内暂无记录。') {
  return '<div class="table-wrap"><table class="data-table"><thead><tr>'+headers.map((label) => '<th scope="col">'+html(label)+'</th>').join('')
    +'</tr></thead><tbody>'+(rows.length ? rows.map((cells) => '<tr>'+cells.map((value, index) => {
      const label = headers[index] ?? '';
      const act = label === '操作' ? ' data-col-actions="1"' : '';
      return '<td data-label="'+html(label)+'"'+act+'>'+value+'</td>';
    }).join('')+'</tr>').join('')
      : '<tr><td class="admin-empty" colspan="'+headers.length+'">'+html(empty)+'</td></tr>')+'</tbody></table></div>';
}
export function control(label, name, val='', type='text', constraint='') {
  return '<label class="admin-field"><span>'+html(label)+'</span><input class="input" name="'+html(name)+'" type="'+type+'" value="'+html(val)+'" '+constraint+'></label>';
}
export function selectControl(label, name, values, current='') {
  return '<label class="admin-field"><span>'+html(label)+'</span><select class="select" name="'+html(name)+'">'
    +values.map(([id, title]) => '<option value="'+html(id)+'"'+(String(id)===String(current)?' selected':'')+'>'+html(title)+'</option>').join('')
    +'</select></label>';
}
export function fields(pairs) {
  return '<dl class="admin-details">'+pairs.map(([label,value])=>'<div><dt>'+html(label)+'</dt><dd>'+html(value ?? '—')+'</dd></div>').join('')+'</dl>';
}
export const btn = (label, action, css='') => '<button type="button" class="btn btn-sm '+css+'" '+action+'>'+html(label)+'</button>';
export const itemBtn = (label, kind, id, css='') => btn(label,'data-record="'+kind+'" data-id="'+html(id)+'"',css);
export const cell = (main, sub) => '<strong class="thumb-title">'+html(main)+'</strong>'+(sub ? '<small class="thumb-sub">'+html(sub)+'</small>' : '');
export const card = (content) => '<section class="card panel admin-list">'+content+'</section>';
export function section(title, content) {
  return '<section class="admin-section"><h3>'+html(title)+'</h3>'+content+'</section>';
}
export function orderTable(orders, shopName) {
  return table(['订单编号 / 买家','经营门店','履约方式','订单实付','下单时间','状态','操作'],orders.map((order)=>[
    '<div class="admin-order-identity">'+cell(order.id,order.buyerName ?? order.buyerId)+'</div>',
    html(shopName(order.shopId)),html(order.fulfillment==='pickup'?'到店自提':'快递配送'),
    '<strong class="tabular">'+cash(order.payAmount)+'</strong>',html(when(order.createdAt)),badge(order.status),itemBtn('查看','order',order.id)
  ]));
}
export function timeline(orders, seriesType, days) {
  const labels = Array.from({length:days},(_,index)=>smallDate.format(new Date(Date.now()-(days-1-index)*86400000)));
  const buckets = new Map(labels.map((label) => [label,0]));
  for (const order of orders) {
    if (!order.createdAt || !Number.isFinite(Date.parse(order.createdAt))) continue;
    if (seriesType==='revenue' && ['待付款','已取消'].includes(order.status)) continue;
    const day=smallDate.format(new Date(order.createdAt));
    if (buckets.has(day)) buckets.set(day,buckets.get(day)+(seriesType==='orders'?1:(order.payAmount??0)/100));
  }
  const values = [...buckets.values()];
  const rawMax=Math.max(...values);
  const gridMaximum=seriesType==='orders'?Math.max(4,Math.ceil(rawMax/4)*4):Math.max(100,Math.ceil(rawMax/100)*100);
  const width=550,height=220,left=54,right=22,top=18,bottom=31;
  const points=values.map((value,index)=>[left+index/(labels.length-1)*(width-left-right),top+(1-value/gridMaximum)*(height-top-bottom)]);
  const xy=points.map(([x,y])=>x.toFixed(1)+','+y.toFixed(1)).join(' ');
  const grids=[0,.25,.5,.75,1].map((ratio)=>{
    const y=top+(1-ratio)*(height-top-bottom);
    return '<line x1="'+left+'" x2="'+(width-right)+'" y1="'+y+'" y2="'+y+'"/><text x="'+(left-8)+'" y="'+(y+4)+'" text-anchor="end">'+Math.round(gridMaximum*ratio).toLocaleString('zh-CN')+'</text>';
  }).join('');
  const labelsMarkup=points.map(([x,y],index)=>'<circle cx="'+x+'" cy="'+y+'" r="3.6"><title>'+html(labels[index])+' · '
    + (seriesType==='orders'?values[index]+' 笔':cash(values[index]*100))+'</title></circle>'
    +(labels.length<9||index%2===0?'<text x="'+x+'" y="'+(height-7)+'" text-anchor="middle">'+html(labels[index])+'</text>':'')).join('');
  return '<svg class="admin-chart" role="img" aria-label="近 '+days+' 天'+(seriesType==='orders'?'订单量':'成交金额')+'趋势" viewBox="0 0 '+width+' '+height+'">'
    +'<defs><linearGradient id="adminChartArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="var(--tw-primary)" stop-opacity=".22"/><stop offset="100%" stop-color="var(--tw-primary)" stop-opacity=".01"/></linearGradient></defs>'
    +grids+'<polygon points="'+xy+' '+points.at(-1)[0]+','+(height-bottom)+' '+left+','+(height-bottom)+'" fill="url(#adminChartArea)"/>'
    +'<polyline points="'+xy+'"/>'+labelsMarkup+'</svg>';
}
export function kpi(label,value,subtitle,chip,tone='blue') {
  return '<article class="card kpi-card tone-'+tone+'"><div class="kpi-head"><span>'+html(label)+'</span>'
    +'<span class="badge badge-'+tone+'">'+html(chip)+'</span></div><div class="kpi-val tabular">'+html(value)
    +'</div><div class="kpi-foot"><span>'+html(subtitle)+'</span></div></article>';
}
