const express = require('express');
const db = require('./db');
const {safe,problem}=require('./orders');
const router=express.Router();
router.get('/analytics',safe(async(req,res)=>{
 const days=Number(req.query.days||30);
 if(![7,30,90].includes(days)) throw problem(400,'Choose 7, 30 or 90 days');
 const [daily]=await db.execute(`SELECT DATE_FORMAT(created_at,'%Y-%m-%d') day, SUM(IF(order_type='sale',order_total-returned_subtotal-returned_tax,0)) sales, SUM(IF(order_type='purchase',order_total-returned_subtotal-returned_tax,0)) purchases FROM inventory_orders WHERE created_at >= CURRENT_DATE - INTERVAL ? DAY GROUP BY day ORDER BY day`,[days-1]);
 const [top]=await db.execute(`SELECT i.product_name name,SUM(i.quantity-i.returned_quantity) units FROM inventory_order_items i JOIN inventory_orders o ON o.id=i.order_id WHERE o.order_type='sale' AND o.created_at >= CURRENT_DATE - INTERVAL ? DAY GROUP BY i.product_id,i.product_name HAVING units>0 ORDER BY units DESC LIMIT 5`,[days-1]);
 const [balances]=await db.execute(`SELECT order_type,SUM(order_total-returned_subtotal-returned_tax-paid_amount+refunded_amount) outstanding FROM inventory_orders GROUP BY order_type`);
 res.json({daily,top,balances});
}));
module.exports=router;
