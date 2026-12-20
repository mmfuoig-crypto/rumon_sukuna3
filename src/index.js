const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256",enc.encode(s)));
const rand = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const json = (v,s=200) => new Response(JSON.stringify(v),{status:s,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
async function verifyPassword(p,stored){
 const [alg,iter,salt,want]=String(stored||"").split("$"); if(alg!=="pbkdf2_sha256") return false;
 const key=await crypto.subtle.importKey("raw",enc.encode(p),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:Uint8Array.from(salt.match(/../g).map(x=>parseInt(x,16))),iterations:Number(iter)},key,256);
 return hex(bits)===want;
}
async function passwordHash(p){const salt=crypto.getRandomValues(new Uint8Array(16));const key=await crypto.subtle.importKey("raw",enc.encode(p),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:210000},key,256);return `pbkdf2_sha256$210000$${hex(salt)}$${hex(bits)}`;}
async function session(req,env){const raw=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");if(!raw)return null;return env.DB.prepare("SELECT user_type,user_id,expires_at FROM sessions WHERE token_hash=? AND expires_at>?").bind(await sha(raw),Math.floor(Date.now()/1000)).first();}
async function developer(req,env){const s=await session(req,env);if(!s||s.user_type!=="developer")return null;return env.DB.prepare("SELECT id,name,role FROM developers WHERE id=? AND active=1").bind(s.user_id).first();}
function validImage(data){if(typeof data!=="string"||data.length>1400000)return false;return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(data);}
export default {async fetch(req,env){
 const u=new URL(req.url),p=u.pathname;
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":u.origin,"access-control-allow-headers":"content-type,authorization","access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS","vary":"Origin"}});
 try{
  if(p==="/api/health")return json({ok:true,service:"RYOMEN STORE V9",database:!!env.DB,proofStorage:"D1 (image data URL, max ~1MB)"});
  if(p==="/api/auth/login"&&req.method==="POST"){
   const b=await req.json(),id=String(b.identifier||""),pw=String(b.password||"");if(!pw||pw.length>200)return json({error:"بيانات الدخول غير صحيحة"},401);
   let row,type;if(/^\d{6}$/.test(id)){row=await env.DB.prepare("SELECT id,name,role,password_hash FROM developers WHERE id=? AND active=1").bind(id).first();type="developer";}else{row=await env.DB.prepare("SELECT id,name,phone,password_hash FROM customers WHERE phone=? AND active=1").bind(id).first();type="customer";}
   if(!row||!await verifyPassword(pw,row.password_hash))return json({error:"رقم الحساب أو كلمة المرور غير صحيحة"},401);
   const token=rand(),expires=Math.floor(Date.now()/1000)+604800;await env.DB.prepare("INSERT INTO sessions(token_hash,user_type,user_id,expires_at) VALUES(?,?,?,?)").bind(await sha(token),type,String(row.id),expires).run();
   return json({token,type,user:{id:row.id,name:row.name,role:row.role||"customer"}});
  }
  if(p==="/api/auth/register"&&req.method==="POST"){
   const b=await req.json(),name=String(b.name||"").trim(),phone=String(b.phone||"").trim(),email=String(b.email||"").trim(),gameName=String(b.gameName||"").trim(),gameId=String(b.gameId||"").trim(),pw=String(b.password||"");
   if(!name||!/^[0-9+]{8,16}$/.test(phone)||!gameName||!gameId||pw.length<8)return json({error:"راجع البيانات. كلمة المرور 8 أحرف على الأقل."},400);
   try{await env.DB.prepare("INSERT INTO customers(name,phone,email,game_name,game_id,password_hash) VALUES(?,?,?,?,?,?)").bind(name,phone,email,gameName,gameId,await passwordHash(pw)).run();}catch{return json({error:"رقم الهاتف مسجل بالفعل."},409);}return json({ok:true},201);
  }
  if(p==="/api/products"&&req.method==="GET")return json({products:(await env.DB.prepare("SELECT id,game,category,name,price,currency,image_data,enabled,purchase_limit FROM products WHERE game='freefire' AND enabled=1 ORDER BY sort_order,id").all()).results});
  const dev=await developer(req,env);
  if(p==="/api/products"&&req.method==="POST"){
   if(!dev)return json({error:"دخول المطور مطلوب"},401);const b=await req.json(),name=String(b.name||"").trim(),cat=String(b.category||"");const price=Number(b.price),limit=Math.max(1,Math.min(10000,Number(b.purchaseLimit||1)));
   if(!name||!['gems','memberships','upgrade','account'].includes(cat)||!Number.isFinite(price)||price<1||price>100000||b.imageData&&!validImage(b.imageData))return json({error:"بيانات الباقة غير صحيحة"},400);
   const r=await env.DB.prepare("INSERT INTO products(game,category,name,price,currency,image_data,purchase_limit,enabled) VALUES('freefire',?,?,?,?,?,?,1)").bind(cat,name,price,String(b.currency||"EGP"),b.imageData||null,limit).run();return json({ok:true,id:r.meta.last_row_id},201);
  }
  if(p.startsWith("/api/products/")&&req.method==="PATCH"){
   if(!dev)return json({error:"دخول المطور مطلوب"},401);const id=Number(p.split("/").pop()),b=await req.json();if(b.price!==undefined&&(!Number.isFinite(Number(b.price))||Number(b.price)<1||Number(b.price)>100000))return json({error:"السعر غير صحيح"},400);if(b.imageData&&!validImage(b.imageData))return json({error:"الصورة غير صالحة أو كبيرة"},400);
   await env.DB.prepare("UPDATE products SET name=COALESCE(?,name),price=COALESCE(?,price),enabled=COALESCE(?,enabled),image_data=COALESCE(?,image_data),purchase_limit=COALESCE(?,purchase_limit) WHERE id=? AND game='freefire'").bind(b.name??null,b.price===undefined?null:Number(b.price),b.enabled===undefined?null:(b.enabled?1:0),b.imageData??null,b.purchaseLimit===undefined?null:Number(b.purchaseLimit),id).run();return json({ok:true});
  }
  if(p==="/api/orders"&&req.method==="POST"){
   const s=await session(req,env);if(!s||s.user_type!=="customer")return json({error:"سجل دخول العميل أولاً"},401);const b=await req.json(),c=await env.DB.prepare("SELECT id,name,phone FROM customers WHERE id=? AND active=1").bind(Number(s.user_id)).first();const product=await env.DB.prepare("SELECT id,name,price,purchase_limit FROM products WHERE id=? AND game='freefire' AND enabled=1").bind(Number(b.productId)).first();
   if(!c||!product||!String(b.gameId||"").trim()||!String(b.gameName||"").trim())return json({error:"بيانات الطلب أو الباقة غير صحيحة"},400);
   const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE customer_id=? AND product_id=? AND status!='failed'").bind(c.id,product.id).first();if(count.n>=product.purchase_limit)return json({error:"وصلت للحد المسموح لشراء هذه الباقة"},409);
   const r=await env.DB.prepare("INSERT INTO orders(customer_id,customer_name,phone,game,game_id,game_name,product_id,product_name,price,note) VALUES(?,?,?,'freefire',?,?,?,?,?,?)").bind(c.id,c.name,c.phone,String(b.gameId).trim(),String(b.gameName).trim(),product.id,product.name,product.price,String(b.note||"")).run();return json({ok:true,orderId:r.meta.last_row_id,price:product.price,currency:"EGP"},201);
  }
  if(p==="/api/my/orders"&&req.method==="GET"){
   const s=await session(req,env);if(!s||s.user_type!=="customer")return json({error:"دخول العميل مطلوب"},401);const orders=(await env.DB.prepare("SELECT id,game_id,game_name,product_name,price,status,note,created_at,shipment_proof,shipped_at,shipment_message FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 100").bind(Number(s.user_id)).all()).results;return json({orders});
  }
  if(p==="/api/orders"&&req.method==="GET"){
   if(!dev)return json({error:"دخول المطور مطلوب"},401);return json({orders:(await env.DB.prepare("SELECT id,customer_id,customer_name,phone,game_id,game_name,product_name,price,status,note,created_at,shipment_proof,shipped_at,shipment_message FROM orders ORDER BY id DESC LIMIT 300").all()).results});
  }
  if(p.startsWith("/api/orders/")&&req.method==="PATCH"){
   if(!dev)return json({error:"دخول المطور مطلوب"},401);const id=Number(p.split("/").pop()),b=await req.json();if(!Number.isInteger(id)||id<1||!['pending','done','failed'].includes(b.status))return json({error:"بيانات الحالة غير صحيحة"},400);
   if(b.status==='done'&&!validImage(b.proofData))return json({error:"ارفع صورة إثبات الشحن أولاً (PNG أو JPG أو WEBP، حتى 1MB تقريباً)."},400);
   if(b.status==='done')await env.DB.prepare("UPDATE orders SET status='done',shipment_proof=?,shipped_at=CURRENT_TIMESTAMP,shipment_message=? WHERE id=?").bind(b.proofData,String(b.message||"تم شحن طلبك بنجاح."),id).run();
   else await env.DB.prepare("UPDATE orders SET status=?,shipment_proof=NULL,shipped_at=NULL,shipment_message=NULL WHERE id=?").bind(b.status,id).run();return json({ok:true});
  }
  if(p==="/api/admin/developers"&&req.method==="GET"){
   if(!dev||dev.role!=="primary")return json({error:"صلاحية المطور الأساسي مطلوبة"},403);return json({developers:(await env.DB.prepare("SELECT id,name,role,active FROM developers ORDER BY role,id").all()).results});
  }
  if(p.startsWith("/api/admin/developers/")&&req.method==="DELETE"){
   if(!dev||dev.role!=="primary")return json({error:"صلاحية المطور الأساسي مطلوبة"},403);const id=p.split("/").pop();if(id===dev.id||id==="999999")return json({error:"لا يمكن تعطيل الحساب الأساسي أو حسابك الحالي"},400);await env.DB.prepare("UPDATE developers SET active=0 WHERE id=?").bind(id).run();return json({ok:true});
  }
  if(p==="/api/support"&&req.method==="POST"){
   const s=await session(req,env);if(!s||s.user_type!=="customer")return json({error:"سجل دخول العميل أولاً"},401);const b=await req.json(),c=await env.DB.prepare("SELECT name,phone FROM customers WHERE id=?").bind(Number(s.user_id)).first();if(!b.subject||!b.body)return json({error:"اكتب الموضوع والرسالة"},400);await env.DB.prepare("INSERT INTO support_messages(customer_phone,customer_name,subject,body) VALUES(?,?,?,?)").bind(c.phone,c.name,String(b.subject).slice(0,120),String(b.body).slice(0,2000)).run();return json({ok:true},201);
  }
  if(p==="/api/support"&&req.method==="GET"){
   if(!dev)return json({error:"دخول المطور مطلوب"},401);return json({messages:(await env.DB.prepare("SELECT * FROM support_messages ORDER BY id DESC LIMIT 200").all()).results});
  }
  if(env.ASSETS)return env.ASSETS.fetch(req);return json({error:"المسار غير موجود"},404);
 }catch(e){return json({error:"خطأ داخلي في السيرفر",detail:String(e?.message||e)},500)}
}};
