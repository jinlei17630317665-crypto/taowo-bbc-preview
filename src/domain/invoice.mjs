import {canRead,guard,int,nextId,requireBuyer,requireRole,scopedItem,text} from './common.mjs';

const activeRefund=new Set(['待审核','待退货','待验货','退款失败']);
const blockedOrder=new Set(['待付款','已取消','已关闭（售后完成）']);
const isOpen=order=>Boolean(order.paidAt)&&!blockedOrder.has(order.status);

export function visibleInvoices(state,actor) {
  return (state.invoices??[]).filter(item=>canRead(actor,item));
}

export function pendingInvoiceAmount(state,orderId,except) {
  return (state.invoices??[]).filter(item=>item.orderId===orderId&&item.status==='待开'&&item.id!==except)
    .reduce((amount,item)=>amount+item.amount,0);
}

function limitFor(state,order,except) {
  const reservedRefunds=state.refunds.filter(item=>item.orderId===order.id&&activeRefund.has(item.status))
    .reduce((total,item)=>total+item.amount,0);
  const reservedInvoices=pendingInvoiceAmount(state,order.id,except);
  const netAmount=order.payAmount-(order.refundedAmount??0);
  const issuedAmount=order.invoicedAmount??0;
  return {netAmount,issuedAmount,reservedRefunds,reservedInvoices,
    availableAmount:isOpen(order)?Math.max(0,netAmount-issuedAmount-reservedRefunds-reservedInvoices):0};
}

export function invoiceLimits(state,actor,orderId) {
  return limitFor(state,scopedItem(actor,state.orders,orderId,'订单'));
}

function requestInvoice(state,actor,input) {
  const buyer=requireBuyer(state,actor);
  const order=scopedItem(actor,state.orders,input.orderId,'订单');
  guard(isOpen(order),'当前订单不可开票。');
  const type=input.type??'个人';
  guard(['个人','企业'].includes(type),'请选择发票抬头类型。');
  const title=guard(text(input.title,72),'请填写发票抬头。');
  const taxNumber=text(input.taxNumber,24).toUpperCase();
  if(type==='企业')guard(/^[0-9A-Z]{15,20}$/.test(taxNumber),'请输入有效的企业税号。');
  const email=text(input.email,96);
  guard(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'请输入有效的电子邮箱。');
  const cap=limitFor(state,order).availableAmount;
  const amount=int(input.amount??cap,1,cap,'开票金额不能超过已支付净额。');
  const createdAt=new Date().toISOString();
  const invoice={id:nextId(state,'INV'),orderId:order.id,buyerId:buyer.id,shopId:order.shopId,
    merchantId:order.merchantId,title,type,taxNumber:type==='企业'?taxNumber:'',email,amount,status:'待开',createdAt,updatedAt:createdAt};
  state.invoices=[invoice,...(state.invoices??[])];
  return invoice;
}

function reviewInvoice(state,actor,input) {
  requireRole(actor,'platform');
  const invoice=scopedItem(actor,state.invoices??[],input.invoiceId,'发票申请');
  guard(invoice.status==='待开','只可处理待开发票。');
  guard(typeof input.approved==='boolean','请选择处理结果。');
  const timestamp=new Date().toISOString();
  if(!input.approved) {
    invoice.reason=guard(text(input.reason),'请填写驳回原因。');
    invoice.status='已驳回';
  } else {
    const order=scopedItem(actor,state.orders,invoice.orderId,'订单');
    guard(isOpen(order)&&invoice.amount<=limitFor(state,order,invoice.id).availableAmount,'当前订单可开票净额已不足。');
    const number=text(input.number,36)||'TW'+nextId(state,'FP').slice(2);
    guard(/^[A-Z0-9-]+$/i.test(number),'发票编号只能使用字母、数字和连字符。');
    guard(!state.invoices.some(row=>row.number===number),'发票编号已使用。');
    invoice.number=number;
    invoice.status='已开';
    order.invoicedAmount=(order.invoicedAmount??0)+invoice.amount;
  }
  invoice.updatedAt=timestamp;
  return invoice;
}

function issueInvoice(state,actor,input) {
  requireRole(actor,'platform');
  const order=scopedItem(actor,state.orders,input.orderId,'订单');
  guard(isOpen(order),'当前订单不可开票。');
  const amount=int(input.amount,1,limitFor(state,order).availableAmount,'开票金额不能超过已支付净额。');
  order.invoicedAmount=(order.invoicedAmount??0)+amount;
  return order;
}

export const invoiceCommands={'invoice.request':requestInvoice,'invoice.review':reviewInvoice,'invoice.issue':issueInvoice};

