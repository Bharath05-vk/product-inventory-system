const express=require('express');
const db=require('./db');
const {safe,problem}=require('./orders');
const {sendEmail}=require('./mailer');
const {getSettings}=require('./settings');
const router=express.Router();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function preferences(){const [r]=await db.query('SELECT * FROM email_preferences WHERE id=1');return r[0];}
async function enqueue(key,to,subject,body){if(!to||!/^\S+@\S+\.\S+$/.test(to))return;await db.execute('INSERT IGNORE INTO email_history(event_key,recipient,subject,body) VALUES (?,?,?,?)',[key,to,subject,body]);}
async function orderEmail(id,manual=false){
 const [rows]=await db.execute('SELECT o.*,p.email FROM inventory_orders o LEFT JOIN business_partners p ON p.id=o.partner_id WHERE o.id=?',[id]);
 const o=rows[0];if(!o||!o.email){if(manual)throw problem(400,'Order has no recipient email');return;}
 const [items]=await db.execute('SELECT * FROM inventory_order_items WHERE order_id=?',[id]);
 const s=await getSettings();
 const subject=(o.order_type==='sale'?'Sales invoice ':'Purchase receipt ')+id;
 const body=`<h1>${esc(s.company_name)}</h1><h2>${subject}</h2><p>${esc(o.party_name)} — ${esc(o.order_status)}</p><table border="1" cellpadding="6"><tr><th>Product</th><th>Qty</th><th>Returned</th><th>Unit price</th></tr>${items.map(i=>`<tr><td>${esc(i.product_name)}</td><td>${i.quantity}</td><td>${i.returned_quantity}</td><td>INR ${i.unit_price}</td></tr>`).join('')}</table><p>Original total: INR ${o.order_total}; Tax: INR ${o.tax_amount}</p><p>Net total: INR ${(Number(o.order_total)-Number(o.returned_subtotal)-Number(o.returned_tax)).toFixed(2)}</p><p>Outstanding: INR ${(Number(o.order_total)-Number(o.returned_subtotal)-Number(o.returned_tax)-Number(o.paid_amount)+Number(o.refunded_amount)).toFixed(2)}</p>`;
 await enqueue(manual?'manual:'+id+':'+Date.now():'order:'+id+':'+o.order_status+':'+o.returned_subtotal+':'+o.returned_tax,o.email,subject,body);
}
let running=false;
async function tick(){if(running)return;running=true;try{
 const p=await preferences(),s=await getSettings();const day=new Date().toISOString().slice(0,10);
 if(p.stock_enabled){const [rows]=await db.execute('SELECT id,name,quantity FROM products WHERE quantity<=?',[s.low_stock_limit]);for(const r of rows)await enqueue(`stock:${r.id}:${r.quantity===0?'out':'low'}:${day}`,process.env.ADMIN_EMAIL,'Stock alert: '+r.name,`<p>${esc(r.name)}: ${r.quantity} units available.</p>`);}
 if(p.reminders_enabled){const [rows]=await db.execute(`SELECT o.id,o.order_type,o.party_name,p.email,o.order_total-o.returned_subtotal-o.returned_tax-o.paid_amount+o.refunded_amount balance FROM inventory_orders o LEFT JOIN business_partners p ON p.id=o.partner_id WHERE TIMESTAMPDIFF(DAY,o.created_at,NOW())>=? AND o.order_total-o.returned_subtotal-o.returned_tax-o.paid_amount+o.refunded_amount>0`,[s.reminder_days]);for(const r of rows)await enqueue(`reminder:${r.id}:${day}`,r.order_type==='sale'?r.email:process.env.ADMIN_EMAIL,'Payment reminder #'+r.id,`<p>${esc(r.party_name)} — Outstanding INR ${r.balance}</p>`);}
 const [jobs]=await db.query("SELECT * FROM email_history WHERE status='pending' ORDER BY id LIMIT 10");for(const j of jobs){const [claim]=await db.execute("UPDATE email_history SET status='sending' WHERE id=? AND status='pending'",[j.id]);if(!claim.affectedRows)continue;try{await sendEmail(j.recipient,j.subject,j.body);await db.execute("UPDATE email_history SET status='sent',sent_at=NOW(),error=NULL WHERE id=?",[j.id]);}catch(e){await db.execute("UPDATE email_history SET status='failed',error=? WHERE id=?",[String(e.message).slice(0,500),j.id]);}}
 }catch(e){console.error('Email worker:',e.message);}finally{running=false;}}
function afterOrder(id){preferences().then(p=>p.orders_enabled&&orderEmail(id)).catch(e=>console.error('Email queue:',e.message));}
router.get('/email/preferences',safe(async(req,res)=>res.json(await preferences())));
router.put('/email/preferences',safe(async(req,res)=>{const keys=['stock_enabled','orders_enabled','reminders_enabled'];if(keys.some(k=>typeof req.body[k]!=='boolean'))throw problem(400,'Invalid preferences');await db.execute('UPDATE email_preferences SET stock_enabled=?,orders_enabled=?,reminders_enabled=? WHERE id=1',keys.map(k=>req.body[k]));res.json(await preferences());}));
router.get('/email/history',safe(async(req,res)=>{const [r]=await db.query('SELECT id,recipient,subject,status,error,created_at,sent_at FROM email_history ORDER BY id DESC LIMIT 100');res.json(r);}));
router.post('/email/test',safe(async(req,res)=>{await enqueue('test:'+Date.now(),process.env.ADMIN_EMAIL,'StockFlow test','<p>Email queue test.</p>');res.json({message:'Test queued'});}));
router.post('/email/retry/:id',safe(async(req,res)=>{await db.execute("UPDATE email_history SET status='pending' WHERE id=? AND status='failed'",[req.params.id]);res.json({message:'Retry requested'});}));
router.post('/email/order/:id',safe(async(req,res)=>{await orderEmail(req.params.id,true);res.json({message:'Email queued'});}));
module.exports={router,tick,afterOrder};
