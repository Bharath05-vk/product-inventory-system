// Tests can run without MySQL/SMTP; PDF and origin checks are pure functions.
const assert = require("node:assert/strict");
const Module = require("node:module");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const original = Module._load;
Module._load = function(name, parent, ...rest) {
  if (parent?.filename.endsWith("invoice-pdf.js") && ["./db","./settings"].includes(name)) return {};
  return original.call(this,name,parent,...rest);
};
const { createInvoicePDF } = require("../invoice-pdf");
Module._load = original;
const items=Array.from({length:50},(_,i)=>({ product_name:"Item ("+(i+1)+")",quantity:2,returned_quantity:1,unit_price:100,line_total:200 }));
const pdf=createInvoicePDF({id:42,order_type:"sale",order_status:"partially_returned",created_at:new Date("2027-01-02"),party_name:"Test Customer",created_by:"admin",subtotal:10000,tax_amount:1800,tax_name:"GST",tax_rate:18,order_total:11800,returned_subtotal:5000,returned_tax:900,paid_amount:7000,refunded_amount:1200},items,{company_name:"StockFlow Test",address:"Test address",invoice_footer:"Thank you"});
assert.equal(pdf.filename,"INV-SO-0042.pdf");
const content=pdf.content.toString("ascii");
assert(content.startsWith("%PDF-1.4"));
assert(content.includes("Outstanding: INR 100.00"));
assert(content.includes("Item \\(50\\)"));
assert.match(content,/\/Count [2-9]/);
const xref=Number(content.match(/startxref\n(\d+)/)[1]);assert.equal(content.slice(xref,xref+4),"xref");
if(process.env.TEST_PDF_PATH) fs.writeFileSync(process.env.TEST_PDF_PATH,pdf.content);
const {apiSecurity}=require("../security");
function status(method,origin,site) {
  let code=200, next=false;
  apiSecurity({method,headers:{origin,"sec-fetch-site":site}},
    {setHeader(){},status(n){code=n;return this},json(){}},()=>next=true);
  return {code,next};
}
assert.deepEqual(status("POST","http://127.0.0.1:5173","same-origin"),{code:200,next:true});
assert.deepEqual(status("POST","https://untrusted.example","cross-site"),{code:403,next:false});
assert.deepEqual(status("PUT","https://untrusted.example","same-site"),{code:403,next:false});
assert.deepEqual(status("DELETE",undefined,"cross-site"),{code:403,next:false});
console.log("PASS: multipage PDF, escaped text, net totals, cross-reference and untrusted-origin rejection.");

// Test the backup command assembly and error handling using a simulated subprocess.
const { EventEmitter } = require("node:events");
let exitCode=0, spawnOptions;
Module._load=function(name,parent,...rest) {
  if(parent?.filename.endsWith(path.sep + "backup.js")){
    if(name==="express") return {Router:()=>({get(){}})};
    if(name==="express-rate-limit") return {rateLimit:()=>()=>{}};
    if(name==="./orders") return {safe:f=>f,problem:(status,message)=>Object.assign(new Error(message),{status})};
    if(name==="./audit"||name==="./db") return {};
    if(name==="node:child_process") return {spawn:(command,args,options)=>{
      spawnOptions={command,args,options};
      const child=new EventEmitter(); child.stdout=new EventEmitter();child.stderr={resume(){}};
      child.kill=()=>{};
      queueMicrotask(()=>{if(exitCode===0)child.stdout.emit("data",Buffer.from("-- test dump"));child.emit("close",exitCode);});
      return child;
    }};
  }
  return original.call(this,name,parent,...rest);
};
const backup=require("../backup");Module._load=original;
process.env.DB_NAME="inventory_db";process.env.DB_USER="test";process.env.DB_PASSWORD="test-only-password";
(async()=>{
  assert.throws(()=>backup.databaseName("bad;database"));
  assert.equal((await backup.backupDatabase()).toString(),"-- test dump");
  assert.equal(spawnOptions.options.shell,false);
  assert(!spawnOptions.args.join(" ").includes("test-only-password"));
  assert(!spawnOptions.args.includes("sessions"));
  assert(spawnOptions.args.includes("--hex-blob"));
  assert.equal(backup.TABLES.length,16);
  exitCode=1;await assert.rejects(backup.backupDatabase(),/Backup failed/);
  console.log("PASS: backup allowlist, no password argument, no shell, spawn failure handling (simulated).");
})().catch(error=>{console.error(error);process.exitCode=1;});

async function testEmailQueue() {
  let queued, deliveries=[], updateCalls=[];
  const routes={};
  const order={id:1,order_type:"sale",party_name:"Demo",created_by:"admin",created_at:new Date(),order_status:"completed",order_total:100,returned_subtotal:0,returned_tax:0,paid_amount:50,refunded_amount:0,email:"demo@example.com"};
  const fakeDb={
    async execute(sql,params){
      if(sql.startsWith("INSERT IGNORE INTO email_history")) {queued=params;return [{affectedRows:1}];}
      updateCalls.push(sql);
      return [{affectedRows:1}];
    },
    async query(sql){
      if(sql.includes("email_preferences")) return [[{stock_enabled:0,orders_enabled:1,reminders_enabled:0}]];
      if(sql.includes("email_history WHERE status")) return [[{id:1,recipient:queued[1],subject:queued[2],body:queued[3],attachment_name:queued[4],attachment:queued[5]}]];
      throw Error(sql);
    }
  };
  const orig=Module._load;
  Module._load=function(name,parent,...rest) {
    if(parent?.filename.endsWith("email-automation.js")){
      if(name==="express") return {Router:()=>({get(){},put(){},post(url,...handlers){routes[url]=handlers;}})};
      if(name==="express-rate-limit") return {rateLimit:()=>()=>{}};
      if(name==="./db")return fakeDb;
      if(name==="./orders")return {safe:f=>f,problem:(status,message)=>Object.assign(new Error(message),{status}),idValue:Number,transaction:fn=>fn(fakeDb)};
      if(name==="./settings")return {getSettings:async()=>({company_name:"StockFlow"})};
      if(name==="./invoice-pdf")return {createInvoicePDF,loadInvoice:async()=>({order,items:[],settings:{company_name:"StockFlow"}})};
      if(name==="./mailer")return {sendEmail:async(...args)=>deliveries.push(args)};
    }
    return orig.call(this,name,parent,...rest);
  };
  const email=require("../email-automation");Module._load=orig;
  process.env.EMAIL_USER="demo@example.com";process.env.EMAIL_PASS="test";
  delete process.env.EMAIL_WORKER_ENABLED;
  await routes["/email/order/:id"].at(-1)({params:{id:"1"}},{json(){}});
  assert.equal(queued[4],"INV-SO-0001.pdf");
  assert(Buffer.isBuffer(queued[5]));
  await email.tick();
  assert.equal(deliveries.length,1);
  assert.equal(deliveries[0][3][0].filename,queued[4]);
  assert.deepEqual(deliveries[0][3][0].content,queued[5]);
  assert(updateCalls.some(sql=>sql.includes("status='sent'")));
  console.log("PASS: manual invoice stores PDF in queue and sends identical PDF bytes (simulated SMTP).");
}
testEmailQueue().catch(error=>{console.error(error);process.exitCode=1;});

async function testDualModeConfig() {
  const savedEnv = { ...process.env };
  const origFetch = global.fetch;
  try {
    // db-config TLS verification checks
    const dbConfig = require("../db-config");
    delete process.env.DB_SSL;
    delete process.env.DB_SSL_CA;
    delete process.env.DB_SSL_CA_PEM;
    assert.deepEqual(dbConfig.sslOptions(), {});
    process.env.DB_SSL = "true";
    assert.deepEqual(dbConfig.sslOptions(), { ssl: { rejectUnauthorized: true } });
    process.env.DB_SSL_CA_PEM = "-----BEGIN CERTIFICATE-----\\nTEST\\n-----END CERTIFICATE-----";
    const pemOpts = dbConfig.sslOptions();
    assert.equal(pemOpts.ssl.rejectUnauthorized, true);
    assert.equal(pemOpts.ssl.ca, "-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----");

    // security.js multi-origin HTTPS checks in production mode
    const secPath = require.resolve("../security");
    delete require.cache[secPath];
    process.env.NODE_ENV = "production";
    process.env.APP_ORIGIN = "https://stockflow.vercel.app, https://alt.stockflow.example";
    process.env.TRUSTED_ORIGINS = "https://custom.stockflow.example";
    const prodSec = require("../security");
    function prodStatus(origin, site = "same-origin") {
      let code = 200, next = false;
      prodSec.apiSecurity({ method: "POST", headers: { origin, "sec-fetch-site": site } },
        { setHeader() {}, status(n) { code = n; return this; }, json() {} }, () => next = true);
      return { code, next };
    }
    assert.deepEqual(prodStatus("https://stockflow.vercel.app"), { code: 200, next: true });
    assert.deepEqual(prodStatus("https://custom.stockflow.example"), { code: 200, next: true });
    assert.deepEqual(prodStatus("https://evil.example"), { code: 403, next: false });

    delete require.cache[secPath];
    process.env.APP_ORIGIN = "http://insecure.example";
    assert.throws(() => require("../security"), /must use HTTPS/);
    delete require.cache[secPath];

    // mailer.js dual-mode SMTP fallback and Brevo HTTPS REST API checks
    const mailerPath = require.resolve("../mailer");
    delete require.cache[mailerPath];
    const mailer = require("../mailer");

    process.env.EMAIL_MODE = "smtp";
    delete process.env.EMAIL_FROM;
    process.env.EMAIL_USER = "local@example.com";
    process.env.EMAIL_PASS = "test-pass";
    assert.equal(mailer.getSenderAddress(), "local@example.com");
    assert.equal(mailer.isEmailConfigured(), true);

    process.env.EMAIL_MODE = "brevo";
    delete process.env.EMAIL_FROM;
    process.env.BREVO_API_KEY = "super-secret-brevo-key";
    assert.equal(mailer.getSenderAddress(), "");
    assert.equal(mailer.isEmailConfigured(), false);
    await assert.rejects(() => mailer.verifyEmail(), /EMAIL_FROM/);

    process.env.EMAIL_FROM = "verified@example.com";
    process.env.EMAIL_FROM_NAME = "StockFlow Cloud";
    assert.equal(mailer.isEmailConfigured(), true);

    let capturedUrl, capturedOptions;
    global.fetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return { ok: true, json: async () => ({ messageId: "<brevo-test-id>" }) };
    };
    const samplePdf = Buffer.from("%PDF-1.4 sample");
    const sent = await mailer.sendEmail(
      "customer@example.com",
      "Invoice #42",
      "<p>Attached</p>",
      [{ filename: "INV-SO-0042.pdf", content: samplePdf, contentType: "application/pdf" }]
    );
    assert.equal(sent.messageId, "<brevo-test-id>");
    assert.equal(capturedUrl, "https://api.brevo.com/v3/smtp/email");
    assert.equal(capturedOptions.method, "POST");
    assert.equal(capturedOptions.headers["api-key"], "super-secret-brevo-key");
    const body = JSON.parse(capturedOptions.body);
    assert.deepEqual(body.sender, { name: "StockFlow Cloud", email: "verified@example.com" });
    assert.deepEqual(body.to, [{ email: "customer@example.com" }]);
    assert.equal(body.attachment[0].name, "INV-SO-0042.pdf");
    assert.equal(body.attachment[0].content, samplePdf.toString("base64"));

    global.fetch = async () => ({
      ok: false,
      status: 401,
      json: async () => ({ message: "Key not valid" })
    });
    await assert.rejects(
      () => mailer.sendEmail("customer@example.com", "Fail", "<p>x</p>"),
      error => error.message.includes("HTTP 401") && !error.message.includes("super-secret-brevo-key")
    );

    process.env.EMAIL_MODE = "unknown";
    assert.throws(() => mailer.getEmailMode(), /Unsupported EMAIL_MODE/);

    console.log("PASS: dual-mode TLS, multi-origin HTTPS security, SMTP fallback and Brevo REST PDF API (mocked).");
  } finally {
    global.fetch = origFetch;
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) delete process.env[k];
    }
    Object.assign(process.env, savedEnv);
  }
}
testDualModeConfig().catch(error=>{console.error(error);process.exitCode=1;});
