'use strict';
const byId = id => document.getElementById(id);
const legs = byId('legs');
const result = byId('result');
const money = value => new Intl.NumberFormat('ru-RU', {style:'currency',currency:'RUB',maximumFractionDigits:2,minimumFractionDigits:0}).format(value);
let quote = null;
let revision = 0;
function line(parent, tag, value) {
  const item = document.createElement(tag);
  item.textContent = value;
  parent.append(item);
  return item;
}
function refresh() {
  revision++;
  quote = null;
  const rows = [...legs.children];
  byId('add').textContent=rows.length===10?'Добавлено 10 участков':'+ Добавить участок';
  byId('path').replaceChildren();
  rows.forEach((row,index) => {
    row.querySelector('legend').textContent = 'Участок ' + (index + 1);
    const start = row.querySelector('[name=from]');
    start.readOnly = index > 0;
    if (index) start.value = rows[index - 1].querySelector('[name=to]').value;
    row.querySelector('.remove').hidden = rows.length === 1;
    const finish = row.querySelector('[name=to]').value || 'Назначение';
    const km=Number(row.querySelector('[name=km]').value);
    const distance=km>0?' · '+km.toLocaleString('ru-RU')+' км':'';
    line(byId('path'),'p',(start.value || 'Отправление') + ' → ' + finish + ' · ' + row.querySelector('select').value+distance).className='route-line';
  });
  byId('add').disabled = rows.length >= 10;
  result.textContent = 'Здесь появятся цена, срок и разбивка по участкам.';
  byId('order-type').textContent = 'Оставьте заявку на консультацию или сначала рассчитайте маршрут, чтобы приложить его к заявке.';
}
function addLeg(values = {}) {
  const row = byId('leg-template').content.firstElementChild.cloneNode(true);
  for (const [name,value] of Object.entries(values)) row.querySelector('[name=' + name + ']').value=value;
  row.querySelector('.remove').onclick = () => { row.remove(); refresh(); byId('add').focus(); };
  legs.append(row);
  return row;
}
addLeg(); refresh();
byId('add').onclick = () => { if (legs.children.length < 10) { const row=addLeg();refresh();row.querySelector('[name=to]').focus(); } };
byId('example').onclick = () => {
  legs.replaceChildren();
  byId('weight').value=1000; byId('volume').value=3;
  addLeg({from:'Челябинск',to:'Казань',km:1000,mode:'Авто'});
  addLeg({to:'Москва',km:1000,mode:'ЖД'});refresh();
};
byId('calculator').oninput = refresh;
document.querySelectorAll('[data-mode]').forEach(button => button.onclick = () => {
  legs.firstElementChild.querySelector('select').value=button.dataset.mode;
  refresh(); location.hash='calc'; legs.firstElementChild.querySelector('input').focus();
});
async function post(url,data) {
  const order=url==='/api/order';
  const unavailable=order?'Сервер не подтвердил приём заявки. Проверьте соединение и нажмите «Отправить заявку» ещё раз.':'Сервер временно недоступен. Повторите попытку.';
  let response,payload;
  for(let attempt=0;attempt<(order?2:1);attempt++){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try {
      response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(data),signal:controller.signal});
      if(!response.headers.get('content-type')?.includes('application/json'))throw Error(unavailable);
      payload=await response.json();
      if(order&&response.ok&&!(Number.isSafeInteger(payload?.id)&&payload.id>0))throw Error(unavailable);
      break;
    } catch {
      if(!order||attempt||(response&&response.status>=400&&response.status<500))throw Error(unavailable);
      byId('notice').textContent='Нет подтверждения. Повторяем отправку…';
      await new Promise(resolve=>setTimeout(resolve,900));
    } finally {clearTimeout(timer);}
  }
  if(response.status===419) throw Error('Сессия истекла. Обновите страницу и повторите действие.');
  if(response.status===429) throw Error('Слишком много запросов. Повторите через минуту.');

  if(!response.ok) throw Error(Object.values(payload.errors || {}).flat()[0] || payload.error || 'Не удалось обработать запрос.');
  return payload;
}
byId('calculator').onsubmit = async event => {
  event.preventDefault();
  const version=revision;
  quote=null;
  byId('order-type').textContent='Дождитесь расчёта, чтобы приложить маршрут к заявке.';
  const button=event.currentTarget.querySelector('[type=submit]');
  const data={weight:byId('weight').value,volume:byId('volume').value,legs:[...legs.children].map(row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(field=>[field.name,field.value])))};
  button.disabled=true; result.textContent='Выполняется расчёт…';
  try {
    const estimate=await post('/api/calculate',data);
    if(version!==revision) return;
    quote=data; result.replaceChildren();
    line(result,'strong',money(estimate.price)).className='show-result';
    line(result,'p','Ориентировочный срок — '+estimate.days+' дн.');
    const distance=data.legs.reduce((s,l)=>s+Number(l.km),0);
    line(result,'p','Общий путь — '+distance.toLocaleString('ru-RU',{maximumFractionDigits:2})+' км');
    estimate.details.forEach((item,i)=>{
      const part=line(result,'div','');part.className='cost-line';
      line(part,'span',(i+1)+'. '+item.mode);
      line(part,'b',money(item.price));
    });
    const transfer=line(result,'div','');transfer.className='cost-line';
    line(transfer,'span','Перегрузки × '+(data.legs.length-1));
    line(transfer,'b',money(estimate.transfer));
    line(result,'p','Итоговая стоимость зависит от условий перевозки.').className='subtle';
    const link=line(result,'a','Оформить этот маршрут →');link.href='#order';link.className='primary';
    byId('order-type').textContent='К заявке будет приложен маршрут. Предварительная стоимость — '+money(estimate.price)+'.';
    if(matchMedia('(max-width:800px)').matches) result.scrollIntoView({block:'center'});
  } catch(error) { if(version===revision) {
    byId('order-type').textContent='Расчёт не выполнен. Заявка будет отправлена как запрос на консультацию.';
    result.textContent=error instanceof TypeError?'Проверьте соединение и повторите расчёт.':error.message; } }
  finally {button.disabled=false;}
};
let requestId;
byId('orderform').onsubmit = async event => {
  event.preventDefault();
  const form=event.currentTarget, button=form.querySelector('button');
  if(button.disabled)return;
  if(byId('calculator').querySelector('[type=submit]').disabled){
    byId('notice').textContent='Расчёт ещё выполняется. Дождитесь результата и повторите отправку.';
    return;
  }
  button.disabled=true; byId('notice').textContent='Сохранение…';
  try {
    requestId??=crypto.randomUUID();
    const data=await post('/api/order',{requestId,name:byId('name').value,phone:byId('phone').value,consent:byId('consent').checked,cargo:quote});
    requestId=null; form.reset(); byId('notice').textContent='Заявка № '+data.id+' отправлена. Сохраните номер заявки.';
  } catch(error) { byId('notice').textContent=error instanceof TypeError?'Нет связи с сервером. Проверьте соединение.':error.message; }
  finally { button.disabled=false; }
};
byId('orderform').addEventListener('input',()=>{byId('notice').textContent=''});
const menu=byId('menu');
function closeMenu(){byId('nav').classList.remove('open');menu.setAttribute('aria-expanded','false');}
menu.onclick=()=>menu.setAttribute('aria-expanded',String(byId('nav').classList.toggle('open')));
byId('nav').onclick=closeMenu;
document.addEventListener('click',event=>{if(!event.target.closest('header'))closeMenu()});
document.addEventListener('keydown',event=>{if(event.key==='Escape' && byId('nav').classList.contains('open')){closeMenu();menu.focus();}});
const dialog=byId('cookie-dialog');
byId('cookies').onclick=()=>dialog.showModal();
byId('close-cookie').onclick=()=>dialog.close();
byId('save-cookie').onclick=async()=>{try{await post('/api/cookies',{choice:'necessary'});dialog.close();}catch{byId('cookie-status').textContent='Не удалось сохранить выбор.';}};
