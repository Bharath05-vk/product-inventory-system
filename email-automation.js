const express=require('express');
const db=require('./db');
const {safe,problem,idValue,transaction}=require('./orders');
const {rateLimit}=require('express-rate-limit');
const {randomUUID}=require('crypto');
const {createInvoicePDF,loadInvoice}=require('./invoice-pdf');
const {sendEmail,isEmailConfigured,getEmailMode}=require('./mailer');
const {getSettings}=require('./settings');
const router=express.Router();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function preferences(){const [r]=await db.query('SELECT * FROM email_preferences WHERE id=1');return r[0];}
// Store PDF bytes when queued, so retries use exactly the original document.
const validEmail = to => typeof to === "string" && to.length <= 150 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to);
async function enqueue(key,to,subject,body,pdf=null){
  if(!validEmail(to)) return false;
  await db.execute(
    "INSERT IGNORE INTO email_history(event_key,recipient,subject,body,attachment_name,attachment) VALUES (?,?,?,?,?,?)",
    [key,to,subject,body,pdf?.filename || null,pdf?.content || null]);
  return true;
}
async function orderEmail(id,manual=false){
  const snapshot=await transaction(conn=>loadInvoice(idValue(id),conn));
  if(!snapshot) { if(manual) throw problem(404,"Order not found"); return; }
  const {order:o,items,settings:s}=snapshot;
  if(!validEmail(o.email)){if(manual)throw problem(400,"Order has no valid recipient email");return;}
  const pdf=createInvoicePDF(o,items,s);
  const subject=(o.order_type==="sale"?"Sales invoice ":"Purchase receipt ")+id;
  const net=Number(o.order_total)-Number(o.returned_subtotal)-Number(o.returned_tax);
  const body=`<h1>${esc(s.company_name)}</h1><h2>${subject}</h2><p>Dear ${esc(o.party_name)},</p><p>Your document is attached as a PDF.</p><p>Net total: INR ${net.toFixed(2)}</p><p>Outstanding: INR ${(net-Number(o.paid_amount)+Number(o.refunded_amount)).toFixed(2)}</p>`;
  await enqueue(manual?"manual:"+id+":"+randomUUID():"order:"+id+":"+o.order_status+":"+o.returned_subtotal+":"+o.returned_tax,o.email,subject,body,pdf);
}
let running=false;
async function tick(){if(running || process.env.EMAIL_WORKER_ENABLED === 'false')return;running=true;try{
 const p=await preferences(),s=await getSettings();const day=new Date().toISOString().slice(0,10);
 if(p.stock_enabled){const [rows]=await db.execute('SELECT id,name,quantity FROM products WHERE quantity<=?',[s.low_stock_limit]);for(const r of rows)await enqueue(`stock:${r.id}:${r.quantity===0?'out':'low'}:${day}`,process.env.ADMIN_EMAIL,'Stock alert: '+r.name,`<p>${esc(r.name)}: ${r.quantity} units available.</p>`);}
 if(p.reminders_enabled){const [rows]=await db.execute(`SELECT o.id,o.order_type,o.party_name,p.email,o.order_total-o.returned_subtotal-o.returned_tax-o.paid_amount+o.refunded_amount balance FROM inventory_orders o LEFT JOIN business_partners p ON p.id=o.partner_id WHERE TIMESTAMPDIFF(DAY,o.created_at,NOW())>=? AND o.order_total-o.returned_subtotal-o.returned_tax-o.paid_amount+o.refunded_amount>0`,[s.reminder_days]);for(const r of rows)await enqueue(`reminder:${r.id}:${day}`,r.order_type==='sale'?r.email:process.env.ADMIN_EMAIL,'Payment reminder #'+r.id,`<p>${esc(r.party_name)} — Outstanding INR ${r.balance}</p>`);}
 const [jobs]=await db.query("SELECT * FROM email_history WHERE status='pending' ORDER BY id LIMIT 10");for(const j of jobs){const [claim]=await db.execute("UPDATE email_history SET status='sending' WHERE id=? AND status='pending'",[j.id]);if(!claim.affectedRows)continue;try{await sendEmail(j.recipient,j.subject,j.body,j.attachment ? [{filename:j.attachment_name,content:j.attachment,contentType:'application/pdf'}] : []);await db.execute("UPDATE email_history SET status='sent',sent_at=NOW(),error=NULL WHERE id=?",[j.id]);}catch(e){await db.execute("UPDATE email_history SET status='failed',error=? WHERE id=?",[String(e.message).slice(0,500),j.id]);}}
 }catch(e){console.error('Email worker:',e.message);}finally{running=false;}}
function afterOrder(id){if(process.env.EMAIL_WORKER_ENABLED === "false")return;preferences().then(p=>p.orders_enabled&&orderEmail(id)).catch(e=>console.error('Email queue:',e.message));}
router.get('/email/preferences',safe(async(req,res)=>res.json(await preferences())));
router.put('/email/preferences',safe(async(req,res)=>{const keys=['stock_enabled','orders_enabled','reminders_enabled'];if(keys.some(k=>typeof req.body?.[k]!=='boolean'))throw problem(400,'Invalid preferences');await db.execute('UPDATE email_preferences SET stock_enabled=?,orders_enabled=?,reminders_enabled=? WHERE id=1',keys.map(k=>req.body[k]));res.json(await preferences());}));
router.get('/email/history',safe(async(req,res)=>{const [r]=await db.query('SELECT id,recipient,subject,status,error,attachment_name,created_at,sent_at FROM email_history ORDER BY id DESC LIMIT 100');res.json(r);}));
const emailLimiter=rateLimit({windowMs:60000,limit:10,message:{message:"Too many email requests. Try again in a minute."}});
function emailReady(req,res,next){
  if(process.env.EMAIL_WORKER_ENABLED === "false" || !isEmailConfigured()){
    let mode="email";
    try{mode=getEmailMode();}catch{}
    return res.status(503).json({message:"Email worker is disabled or "+mode+" email credentials are missing."});
  }
  next();
}
router.post('/email/test',emailLimiter,emailReady,safe(async(req,res)=>{
  if(!await enqueue('test:'+randomUUID(),process.env.ADMIN_EMAIL,'StockFlow test','<p>Email queue test.</p>'))
    throw problem(400,"Configure a valid ADMIN_EMAIL environment variable");
  res.json({message:'Test queued'});
}));
router.post('/email/retry/:id',emailLimiter,emailReady,safe(async(req,res)=>{
  const id=idValue(req.params.id);
  const [r]=await db.execute("UPDATE email_history SET status='pending',error=NULL WHERE id=? AND status='failed'",[id]);
  if(!r.affectedRows) throw problem(409,"Only failed emails can be retried");
  res.json({message:'Retry requested'});
}));
router.post('/email/order/:id',emailLimiter,emailReady,safe(async(req,res)=>{
  await orderEmail(idValue(req.params.id),true);
  res.json({message:'Email queued with PDF attachment'});
}));
module.exports={router,tick,afterOrder};
