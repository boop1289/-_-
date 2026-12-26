const defaults=[['Авто',3.2,650,'economy'],['ЖД',1.8,800,'economy'],['Авиа',15,3500,'speed']];
const statuses=['Новая','В работе','Завершена','Отменена'];
const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const money=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(n)+' ₽';
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors 'self'; img-src 'self' data:"};
function html(content,status=200){return new Response(content,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})}
function json(data,status=200,extra={}){return Response.json(data,{status,headers:{...headers,...extra}})}
function page(title,body,status=200){
 return html(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} | ТриМаршрут</title><link rel="stylesheet" href="/static/style.css?v=log3"></head><body><main class="simple"><a href="/">← Главная</a><section class="panel"><h1>${title}</h1>${body}</section></main><footer><div class="wrap copyright">© 2026 Денис Розенберг. Все права защищены.</div></footer></body></html>`,status)
}
const info={
 about:['О проекте','<p>«ТриМаршрут» помогает сравнить варианты доставки по автомобильным, железнодорожным и авиационным маршрутам. Калькулятор учитывает расстояние и стоимость перегрузки. Укажите длину каждого участка вручную.</p><p>Оставьте заявку, чтобы обсудить условия. Стоимость и срок предварительные. Отправка заявки не бронирует транспорт.</p><a class="primary" href="/#calc">Рассчитать стоимость</a>'],
 contacts:['Связь с диспетчером','<p>Укажите имя и телефон для обратной связи. Если вы уже рассчитали маршрут, его можно отправить вместе с контактами.</p><a class="primary" href="/#order">Оставить заявку</a>'],
 offers:['Предложения','<p>Сравните доставку одним видом транспорта с маршрутом через терминал. В калькуляторе перегрузка стоит 1 200 ₽ и занимает половину суток.</p><a class="primary" href="/#calc">Рассчитать стоимость</a>'],
 privacy:['Конфиденциальность и cookies','<p>Владелец сайта «ТриМаршрут» Денис Розенберг получает ваше имя и телефон, чтобы связаться с вами по заявке. Если вы выполнили расчёт, к заявке прикрепляются города, расстояния, виды транспорта, вес и объём груза, предварительная стоимость и срок. Для расчёта без отправки заявки контакты не нужны.</p><p>При отправке сайт сохраняет номер заявки, время, статус и подтверждение согласия. Заявки хранятся в базе данных приложения. Временная база на Render очищается при перезапуске сервера. На Cloudflare используется база D1. Используйте только тестовые данные. Имя и телефон шифруются. Просмотреть контакты в панели может только владелец сайта. Данные не используются для рекламных рассылок.</p><p>Заявки старше 30 дней удаляются при следующей отправке заявки или открытии панели владельцем. Чтобы отозвать согласие или исправить данные, сообщите владельцу номер заявки при обратном звонке.</p><p>После входа владельца сайт хранит идентификатор сеанса в защищённом cookie до одного часа или до выхода из панели. Настройка cookies хранится 180 дней. Рекламных cookies нет.</p>']
};
async function rates(db){
 const {results}=await db.prepare('SELECT mode,rate,speed FROM tariffs').all();
 return defaults.map(([mode,rate,speed,priority])=>({mode,rate,speed,priority,...results.find(t=>t.mode===mode)}));
}
function options(pairs,chosen){return pairs.map(([v,label])=>`<option value="${v}"${chosen===v?' selected':''}>${label}</option>`).join('')}
function services(url,list){
 const mode=url.searchParams.get('mode'),priority=url.searchParams.get('priority');
 const search=`<form action="/services"><label>Транспорт<select name="mode">${options([['','Все'],...list.map(t=>[t.mode,t.mode])],mode)}</select></label><label>Приоритет<select name="priority">${options([['','Любой'],['speed','Скорость'],['economy','Экономия']],priority)}</select></label><button class="primary">Подобрать</button></form>`;
 const matches=list.filter(t=>(!mode||mode===t.mode)&&(!priority||priority===t.priority));
 return page('Подбор перевозки',search+'<p>Минимальная стоимость участка — 1 500 ₽. Каждая перегрузка добавляет 1 200 ₽ и половину суток.</p>'+(matches.map(t=>`<div class="panel"><h2>${t.mode}</h2><p>${money(t.rate)} за тонно-километр. Скорость ${t.speed} км/сутки.</p><a href="/#calc">К калькулятору</a></div>`).join('')||'<p>Нет подходящих услуг.</p>'));
}
class Invalid extends Error {}
function check(ok,msg='Проверьте параметры груза и маршрута.'){if(!ok)throw new Invalid(msg)}
function number(v,lo,hi){
 check(typeof v==='number'||(typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v)));
 const n=Number(v);check(Number.isFinite(n)&&n>=lo&&n<=hi);return n;
}
function city(v){
 check(typeof v==='string'&&v.trim().length<=100&&/^[\p{L}\p{M} .’'()-]+$/u.test(v.trim())&&/\p{L}/u.test(v),'Введите названия городов без номеров телефонов и других личных данных.');return v.trim();
}
function calculate(cargo,list){
 const weight=number(cargo?.weight,.01,100000),volume=number(cargo?.volume,0,1000);
 check(Array.isArray(cargo.legs)&&cargo.legs.length>=1&&cargo.legs.length<=10);
 const mass=Math.max(weight/1000,volume/5),rows=[];
 let sum=0,time=0,previous='';
 for(const leg of cargo.legs){
  const from=city(leg?.from),to=city(leg?.to),km=number(leg.km,1,30000),t=list.find(t=>t.mode===leg.mode);
  check(t&&from.toLowerCase()!==to.toLowerCase()&&(!previous||from.toLowerCase()===previous),'Проверьте последовательность городов маршрута.');
  const raw=Math.max(1500,km*mass*t.rate);
  const cents=Math.round((raw+Number.EPSILON*raw)*100);
  rows.push({from,to,km,mode:t.mode,price:cents/100});sum+=cents;time+=km/t.speed;previous=to.toLowerCase();
 }
 const transfer=1200*(rows.length-1);
 return {weight,volume,rows,estimate:{price:(sum+transfer*100)/100,days:Math.max(1,Math.ceil(time+.5*(rows.length-1))),transfer,details:rows.map(r=>({route:r.from+' → '+r.to,mode:r.mode,price:r.price}))}};
}
function readContact(data){
 check(data?.consent===true,'Подтвердите согласие на обработку данных.');
 check(typeof data.name==='string'&&data.name.length<=100,'Укажите имя.');
 const name=data.name.trim().replace(/ +/g,' ');
 check(/^[\p{L}][\p{L}\p{M} .’'\-]{0,99}$/u.test(name),'Введите имя без цифр и специальных символов.');
 check(typeof data.phone==='string'&&data.phone.length<=40,'Укажите телефон.');
 const input=data.phone.trim();
 check(/^\+?[\d ()-]+$/.test(input),'Укажите номер телефона с кодом страны.');
 let phone=input.replace(/[ ()-]/g,'');
 if(/^8\d{10}$/.test(phone))phone='+7'+phone.slice(1);
 else if(/^\d{10}$/.test(phone))phone='+7'+phone;
 else if(!phone.startsWith('+'))phone='+'+phone;
 check(/^\+[1-9]\d{6,14}$/.test(phone)&&(!phone.startsWith('+7')||/^\+7[3489]\d{9}$/.test(phone))&&!/^\+\d?(\d)\1{6,}$/.test(phone),'Проверьте номер телефона и код страны.');
 return {name,phone,consent:'contacts-v1'};
}
async function contactKey(secret){
 return crypto.subtle.importKey('raw',Uint8Array.from(atob(secret),c=>c.charCodeAt(0)),'AES-GCM',false,['encrypt','decrypt']);
}
const utf8=new TextEncoder();
async function sealContact(secret,ref,contact){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const buffer=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(ref)},await contactKey(secret),utf8.encode(JSON.stringify(contact)));
 return btoa(String.fromCharCode(...iv,...new Uint8Array(buffer)));
}
async function contactBlock(secret,o){
 if(!o.contact_data)return '<h3>№ '+o.id+' · Учебная заявка</h3><p>Контакты не указаны</p>';
 try{
  const packed=Uint8Array.from(atob(o.contact_data),c=>c.charCodeAt(0));
  const decoded=await crypto.subtle.decrypt({name:'AES-GCM',iv:packed.slice(0,12),additionalData:utf8.encode(o.ref)},await contactKey(secret),packed.slice(12));
  const {name,phone}=JSON.parse(new TextDecoder().decode(decoded));
  return '<h3>№ '+o.id+' · '+escapeHTML(name)+'</h3><p><a href="tel:'+escapeHTML(phone)+'">'+escapeHTML(phone)+'</a></p>';
 }catch{return '<h3>Заявка № '+o.id+'</h3><p>Не удалось прочитать контакты.</p>'}
}
async function record(db,data,secret){
 const contact=readContact(data);
 const result=data.cargo==null?null:calculate(data.cargo,await rates(db));
 // A retry after losing the response must return the original order number.
 const requestId=data.requestId??crypto.randomUUID();
 check(typeof requestId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId),'Обновите страницу и повторите отправку.');
 const ref=await digest(JSON.stringify([requestId,contact,data.cargo??null])),now=Date.now();
 const sealed=await sealContact(secret,ref,contact);
 const stmts=[db.prepare('DELETE FROM orders WHERE created_at < ?').bind(now-30*86400000),
 db.prepare('INSERT INTO orders(ref,price,days,weight,volume,created_at,contact_data) VALUES (?,?,?,?,?,?,?) ON CONFLICT(ref) DO NOTHING').bind(ref,result?.estimate.price??null,result?.estimate.days??null,result?.weight??null,result?.volume??null,now,sealed)];
 for(const [i,l] of (result?.rows||[]).entries())stmts.push(db.prepare('INSERT INTO legs(ref,position,start_city,end_city,mode,km,cost) VALUES(?,?,?,?,?,?,?) ON CONFLICT(ref,position) DO NOTHING').bind(ref,i+1,l.from,l.to,l.mode,l.km,l.price));
 stmts.push(db.prepare('SELECT id FROM orders WHERE ref=?').bind(ref));
 const responses=await db.batch(stmts);
 return json({id:responses.at(-1).results[0].id},201);
}
const cookieName='__Host-trim_session';
async function digest(value){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function matchOwnerCode(seed,code,now){
 if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(seed),x=>x.charCodeAt(0)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const current=Math.floor(now/30);
 let match=null;
 for(const step of [current-1,current,current+1]){
  const buffer=new ArrayBuffer(8);
  new DataView(buffer).setBigUint64(0,BigInt(step));
  const bytes=new DataView(await crypto.subtle.sign('HMAC',key,buffer));
  const offset=bytes.getUint8(31)&15;
  const expected=(bytes.getUint32(offset)&0x7fffffff)%1000000;
  if(expected===Number(code))match=step;
 }
 return match;
}
function loginPage(requireCode,error='',status=200){
 const codeField=requireCode?'<label for="otp">Одноразовый код</label><input id="otp" name="otp" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6 цифр" required>':'';
 return page('Вход для администратора',`<form class="dispatch-login" action="/admin/login" method="post"><label for="username">Логин</label><input id="username" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="64" required><label for="password">Пароль</label><input id="password" name="password" type="password" required autocomplete="current-password" maxlength="128">${codeField}${error?'<div role="alert">'+error+'</div>':''}<button type="submit" class="primary">Войти</button></form>`,status)
}
function backToPanel(token=''){
 return new Response(null,{status:303,headers:{...headers,Location:'/admin','Set-Cookie':cookieName+'='+token+'; Path=/; Max-Age='+(token?3600:0)+'; Secure; HttpOnly; SameSite=Lax'}})
}
async function dispatcher(req,url,env){
 const db=env.DB,secret=env.DISPATCHER_DIGEST,now=Math.floor(Date.now()/1000);
 const requireCode=env.DISPATCHER_AUTH!=='password';
 const seed=requireCode?env.OWNER_TOTP_KEY:'';
 const showLogin=(...args)=>loginPage(requireCode,...args);
 const sessionKey=token=>digest(secret+'|admin-v4|'+(requireCode?seed:'password')+'|'+token);
 if(!/^[a-f0-9]{64}$/.test(secret||'')||(requireCode&&!/^[-A-Za-z0-9+/]{43}=$/.test(seed||'')))return page('Вход для диспетчера','<p>Вход временно недоступен.</p>',503);
 if(req.method==='POST'&&url.pathname==='/admin/login'){
  if(req.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')return showLogin('Проверьте форму входа.',400);
  const scope=await digest(secret+'|login|'+(req.headers.get('cf-connecting-ip')||'shared')+'|'+Math.floor(now/300));
  const attempts=await db.batch([
    db.prepare('DELETE FROM login_attempts WHERE expires <= ?').bind(now),
    db.prepare('INSERT INTO login_attempts(scope,tries,expires) VALUES(?,1,?) ON CONFLICT(scope) DO UPDATE SET tries=tries+1 RETURNING tries').bind(scope,now+300)
  ]);
  if(attempts[1].results[0].tries>8)return showLogin('Слишком много попыток. Попробуйте через пять минут.',429);
  const form=await req.formData(),password=form.get('password'),username=form.get('username');
  const actual=await digest(typeof password==='string'&&password.length<=128?password:'');
  let diff=0;
  for(let i=0;i<64;i++)diff|=actual.charCodeAt(i)^secret.charCodeAt(i);
  const validLogin=typeof username==='string'&&username.trim()==='admin'&&password&&diff===0;
  if(!requireCode&&!validLogin)return showLogin('Проверьте логин и пароль.',401);
  if(requireCode){
   const step=await matchOwnerCode(seed,form.get('otp'),now);
   const denied=()=>showLogin('Проверьте логин, пароль и код. Если код уже использован, дождитесь следующего.',401);
   if(!validLogin||step===null)return denied();
   const used=await db.prepare('INSERT INTO owner_access(id,last_step) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET last_step=excluded.last_step WHERE last_step<excluded.last_step RETURNING last_step').bind(step).all();
   if(!used.results.length)return denied();
  }
  const token=crypto.randomUUID()+crypto.randomUUID();
  await db.batch([
   db.prepare('DELETE FROM dispatcher_sessions'),
   db.prepare('DELETE FROM login_attempts WHERE scope=?').bind(scope),
   db.prepare('INSERT INTO dispatcher_sessions(session_key,expires) VALUES(?,?)').bind(await sessionKey(token),now+3600)
  ]);
  return backToPanel(token);
 }
 const token=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 if(token&&/^[a-f0-9-]{72}$/.test(token)){
  const key=await sessionKey(token);
  if(req.method==='POST'&&url.pathname==='/admin/logout'){
   await db.prepare('DELETE FROM dispatcher_sessions WHERE session_key=?').bind(key).run();
   return backToPanel();
  }
  const session=await db.prepare('SELECT 1 FROM dispatcher_sessions WHERE session_key=? AND expires>?').bind(key,now).all();
  if(session.results.length)return admin(req,url,db,env.ORDER_CONTACT_KEY);
 }
 return req.method==='POST'?showLogin('Войдите в панель, чтобы продолжить.',403):showLogin();
}
function filters(params){
 const state=params.get('status'),mode=params.get('mode'),id=params.get('id')?.trim()||'';
 return {
  status:statuses.includes(state)?state:'',
  mode:defaults.some(t=>t[0]===mode)?mode:'',
  id:/^[1-9]\d{0,14}$/.test(id)?id:'',
  page:Math.max(1,Math.min(1000000,parseInt(params.get('page'),10)||1))
 };
}
function panelUrl(f,notice=''){
 const query=new URLSearchParams();
 for(const key of ['status','mode','id','page'])if(f[key]&&f[key]!==1)query.set(key,f[key]);
 if(notice)query.set('saved',notice);
 return '/admin'+(query.size?'?'+query:'');
}
function routeView(o,legs){
 if(o.price===null)return '<div class="consult">Консультация без расчёта</div>';
 const distance=legs.reduce((sum,l)=>sum+l.km,0);
 const transfer=Math.round((o.price-legs.reduce((sum,l)=>sum+l.cost,0))*100)/100;
 const format=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});
 return `<div class="cargo">${format(o.weight)} кг · ${format(o.volume)} м³ · ${format(distance)} км</div>
 <ol class="stops">${legs.map(l=>`<li><div><b>${escapeHTML(l.start_city)} → ${escapeHTML(l.end_city)}</b><small>${escapeHTML(l.mode)} · ${format(l.km)} км</small></div><strong>${money(l.cost)}</strong></li>`).join('')}</ol>
 ${legs.length>1?`<div class="amount">Перегрузки × ${legs.length-1}<b>${money(transfer)}</b></div>`:''}
 <div class="amount total"><span>Итого · ${o.days} дн.</span><strong>${money(o.price)}</strong></div>`;
}
function orderView(o,contact,legs,query){
 const date=new Date(o.created_at).toLocaleString('ru-RU',{timeZone:'Asia/Yekaterinburg',dateStyle:'short',timeStyle:'short'});
 return `<article class="order-card" id="order-${o.id}">
 <div class="card-top"><span class="badge s${statuses.indexOf(o.status)}">${escapeHTML(o.status)}</span><time>${date} · ЕКБ</time></div>
 <div class="customer">${contact}</div>
 ${routeView(o,legs)}
 <form class="change" method="post" action="/admin/orders/${o.id}${query}"><label>Статус<select name="status">${options(statuses.map(s=>[s,s]),o.status)}</select></label><button class="primary">Сохранить</button></form>
 <div class="tools"><button type="button" class="text-btn" data-print>Распечатать</button>
 <details><summary>Удалить заявку</summary><form action="/admin/orders/${o.id}/delete${query}" method="post"><input type="hidden" name="ref" value="${escapeHTML(o.ref)}"><label class="check"><input type="checkbox" name="confirm" value="yes" required><span>Удалить заявку № ${o.id} и её данные без возможности восстановления</span></label><button class="outline" type="submit">Подтвердить удаление</button></form></details></div></article>`;
}
async function ordersView(db,secret,f){
 const where=[],args=[];
 if(f.mode){where.push('EXISTS (SELECT 1 FROM legs WHERE legs.ref=orders.ref AND legs.mode=?)');args.push(f.mode)}
 if(f.id){where.push('id=?');args.push(Number(f.id))}
 const condition=()=>where.length?' WHERE '+where.join(' AND '):'';
 const prepare=sql=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
 const counts=(await prepare('SELECT status, count(*) AS n FROM orders'+condition()+' GROUP BY status').all()).results;
 const total=counts.reduce((sum,r)=>sum+r.n,0);
 const count=state=>state?(counts.find(r=>r.status===state)?.n||0):total;
 const pages=Math.max(1,Math.ceil(count(f.status)/25));
 f.page=Math.min(pages,f.page);
 if(f.status){where.push('status=?');args.push(f.status)}
 const {results:orders}=await db.prepare('SELECT * FROM orders'+condition()+' ORDER BY id DESC LIMIT 25 OFFSET ?').bind(...args,(f.page-1)*25).all();
 const legs=orders.length?(await db.prepare('SELECT * FROM legs WHERE ref IN ('+orders.map(()=>'?').join(',')+') ORDER BY position').bind(...orders.map(o=>o.ref)).all()).results:[];
 const link=changes=>escapeHTML(panelUrl({...f,...changes}));
 const query=link({}).slice('/admin'.length);
 const cards=await Promise.all(orders.map(async o=>orderView(o,await contactBlock(secret,o),legs.filter(l=>l.ref===o.ref),query)));
 return `<section id="orders" aria-label="Заявки">
 <nav class="counters" aria-label="Отбор по статусу">${['',...statuses].map((s,i)=>`<a href="${link({status:s,page:1})}" ${f.status===s?'aria-current="page"':''}><span>${['Всего','Новые','В работе','Завершены','Отменены'][i]}</span><b>${count(s)}</b></a>`).join('')}</nav>
 <form class="filters" action="/admin" method="get">
 <input type="hidden" name="status" value="${escapeHTML(f.status)}">
 <label>Номер заявки<input type="text" inputmode="numeric" name="id" maxlength="15" pattern="[1-9][0-9]{0,14}" placeholder="Например, 12" value="${f.id}"></label>
 <label>Транспорт<select name="mode">${options([['','Все виды'],...defaults.map(t=>[t[0],t[0]])],f.mode)}</select></label>
 <button class="primary">Найти</button><a href="/admin">Сбросить</a></form>
 <div class="order-list">${cards.join('')||`<div class="empty"><b>${f.status||f.mode||f.id?'Подходящих заявок нет':'Заявок пока нет'}</b><p>${f.status||f.mode||f.id?'<a href="/admin">Сбросить фильтры</a>':'Здесь появятся маршруты и запросы на консультацию.'}</p></div>`}</div>
 ${pages>1?`<div class="pager">${f.page>1?`<a href="${link({page:f.page-1})}">← Новее</a>`:''}<span>${f.page} из ${pages}</span>${f.page<pages?`<a href="${link({page:f.page+1})}">Ранее →</a>`:''}</div>`:''}</section>`;
}
async function tariffsView(db){
 const list=await rates(db);
 return `<p>Изменения действуют для новых расчётов. Суммы в сохранённых заявках останутся прежними.</p>
 <div class="rate-grid">${list.map((t,i)=>`<form class="rate" method="post" action="/admin/tariffs/${i+1}"><h2>${['Автомобиль','Железная дорога','Авиация'][i]}</h2><label>Ставка, ₽ за т·км<input type="number" step="0.01" name="rate" min="0.01" max="100000" required value="${t.rate}"></label><label>Скорость, км/сутки<input type="number" name="speed" min="1" max="100000" required value="${t.speed}"></label><button class="primary">Сохранить</button></form>`).join('')}</div>
 <p class="subtle">Минимум за участок — 1 500 ₽. Каждая перегрузка добавляет 1 200 ₽ и половину суток.</p>`;
}
async function admin(req,url,db,secret){
 const f=filters(url.searchParams);
 if(req.method==='POST'){
  const form=await req.formData(),status=form.get('status');
  const sm=url.pathname.match(/^\/admin\/orders\/(\d+)$/),tm=url.pathname.match(/^\/admin\/tariffs\/([1-3])$/);
  const del=url.pathname.match(/^\/admin\/orders\/(\d+)\/delete$/);
  let target;
  if(del){
   check(form.get('confirm')==='yes'&&typeof form.get('ref')==='string','Подтвердите удаление заявки.');
   const result=await db.prepare('DELETE FROM orders WHERE id=? AND ref=? RETURNING id').bind(Number(del[1]),form.get('ref')).all();
   target=panelUrl(f,result.results.length?'deleted':'missing');
  }else if(sm){
   check(statuses.includes(status));
   const result=await db.prepare('UPDATE orders SET status=? WHERE id=? RETURNING id').bind(status,Number(sm[1])).all();
   target=panelUrl(f,result.results.length?'status':'missing');
  }else if(tm){
   const mode=defaults[Number(tm[1])-1][0],rate=number(form.get('rate'),.01,100000),speed=number(form.get('speed'),1,100000);
   await db.prepare('INSERT INTO tariffs(mode,rate,speed) VALUES(?,?,?) ON CONFLICT(mode) DO UPDATE SET rate=excluded.rate,speed=excluded.speed').bind(mode,rate,speed).run();
   target='/admin?view=tariffs&saved=tariff';
  }else return page('Страница не найдена','',404);
  return new Response(null,{status:303,headers:{Location:target,...headers}});
 }
 await db.prepare('DELETE FROM orders WHERE created_at < ?').bind(Date.now()-30*86400000).run();
 const tariffs=url.searchParams.get('view')==='tariffs';
 const notices=new Map([['deleted','Заявка удалена.'],['status','Статус заявки обновлён.'],['tariff','Тариф сохранён.'],['missing','Заявка больше не доступна.']]);
 const flash=notices.get(url.searchParams.get('saved'));
 return page('Панель диспетчера',`<div class="dispatch-bar"><nav><a href="/admin" ${!tariffs?'aria-current="page"':''}>Заявки</a><a href="/admin?view=tariffs" ${tariffs?'aria-current="page"':''}>Тарифы</a></nav><form action="/admin/logout" method="post"><button type="submit" class="outline">Выйти</button></form></div>
 ${flash?`<p class="feedback" role="status">${flash}</p>`:''}
 ${tariffs?await tariffsView(db):await ordersView(db,secret,f)}<script defer src="/static/admin.js?v=3"></script>`);
}
const limits=new Map();
function accept(req,path){
 const minute=Math.floor(Date.now()/60000),key=(req.headers.get('cf-connecting-ip')||'shared')+path;
 if(limits.size>2000)limits.clear();
 const obj=limits.get(key);
 if(!obj||obj.minute!==minute){limits.set(key,{minute,n:1});return true}
 return ++obj.n<=(path==='/api/order'?10:60);
}
async function handle(req,env){
 const url=new URL(req.url),path=url.pathname,db=env.DB;
 if(!['GET','POST','HEAD'].includes(req.method))return new Response(null,{status:405});
 if(req.method==='POST'){
  if(req.headers.get('origin')!==url.origin||Number(req.headers.get('content-length'))>24576)return json({error:'Недопустимый запрос.'},403);
 }
 if(path==='/admin'||path.startsWith('/admin/')){
  return dispatcher(req,url,env);
 }
 if(req.method==='POST'&&['/api/cookies','/api/order','/api/calculate'].includes(path)){
  if(!accept(req,path))return json({error:'Слишком много запросов.'},429);
  check(req.headers.get('content-type')?.split(';')[0]==='application/json');
  const raw=await req.text();check(raw.length<24000);
  const data=JSON.parse(raw);
  if(path==='/api/calculate')return json(calculate(data,await rates(db)).estimate);
  if(path==='/api/order'&&!env.ORDER_CONTACT_KEY)return json({errors:{server:['Приём заявок не настроен. Расчёт доступен без заявки.']}},503);
  if(path==='/api/order')return record(db,data,env.ORDER_CONTACT_KEY);
  check(['necessary','all'].includes(data?.choice));
  return json({ok:true},200,{'Set-Cookie':'trimarshrut_consent='+data.choice+'; Max-Age=15552000; Path=/; HttpOnly; Secure; SameSite=Lax'});
 }
 if(req.method!=='POST'){
  if(path==='/')return html(files['home.html']);
  const type={'/static/style.css':'text/css; charset=utf-8','/static/admin.js':'text/javascript; charset=utf-8','/static/app.js':'text/javascript; charset=utf-8','/static/train.webp':'image/webp'}[path];
  if(type){
   const asset=files[path.slice(8)],body=type==='image/webp'?Uint8Array.from(atob(asset),c=>c.charCodeAt(0)):asset;
   return new Response(body,{headers:{...headers,'Content-Type':type,'Cache-Control':'public, max-age=900'}});
  }
  if(path==='/services')return services(url,await rates(db));
  if(Object.hasOwn(info,path.slice(1)))return page(...info[path.slice(1)]);
 }
 return page('Страница не найдена','<p>Перейдите на главную страницу для расчёта.</p>',404);
}
export default {async fetch(req,env){
 try{return await handle(req,env)}
 catch(e){
  if(e instanceof Invalid||e instanceof SyntaxError)return json({errors:{input:[e instanceof Invalid?e.message:'Проверьте запрос.']}},422);
  return json({errors:{server:['Сервис временно недоступен. Повторите попытку.']}},500);
 }
}};
