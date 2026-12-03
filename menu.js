import { sections, abilityGroups, playScreens } from './structure.js';

const app = document.querySelector('#app');
const catalog = await fetch('./catalog.json').then(response => {
  if (!response.ok) throw new Error('Не удалось загрузить каталог');
  return response.json();
}).catch(() => {app.replaceChildren(document.createTextNode('Не удалось загрузить меню. Обновите страницу.'));return null});
if (catalog) start();

function start() {
  const specs = {...catalog.settings, $autonomy: {value: false}};
  const values = Object.fromEntries(Object.entries(specs).map(([key,spec]) => [key,spec.value]));
  const controls = sections.flatMap(section => section[3].flatMap(group => group[3].map(row => ({section,group,row}))));
  const depends = {pickUpRadius:'pickUpNearby',sleepWithPlayer:'companionSleep',fishingInviteMinutes:'fishingInvitations',
    jokeIntervalMinutes:'jokes',deathRecoveryAttempts:'deathRecovery',deathRecoveryDeaths:'deathRecovery'};
  const secrets = new Set(['apiKey','inworldApiKey','elevenLabsApiKey']);
  const marks = [{name:'Лагерь',x:24,y:72,z:16}];
  const drops = ['Берёзовая роща'];
  let jokesText = 'Почему Олег взял удочку в шахту? Услышал, что там есть жила.';
  const shortcuts = [['Чат','C'],['Задачи','J'],['Запись микрофона','V'],['Контур Олега','G'],['Панель настроения','N'],['Инвентарь','ПКМ по Олегу']];
  const icons = {
    talk:['01111110','11111111','11010111','11111111','11111110','01111000','00110000','00100000'],
    work:['01111000','11111100','00011110','00011011','00110001','01100000','11000000','10000000'],
    travel:['00010000','00111000','00111000','01111100','01010100','11010110','11111110','00010000'],
    display:['11111111','10000001','10111101','10100101','10000001','11111111','00011000','00111100']
  };
  function el(tag, cls, text) {
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text!==undefined) node.textContent=text;
    return node;
  }
  function link(text, route, cls='textlink') {
    const a=el('a',cls,text); a.href='#'+route; return a;
  }
  function button(text, click) {
    const b=el('button','btn',text); b.type='button'; b.addEventListener('click',click); return b;
  }
  function icon(id) {
    const cv=el('canvas','symbol'); cv.width=cv.height=8; cv.setAttribute('aria-hidden','true');
    const ctx=cv.getContext('2d');ctx.fillStyle='#b7d996';
    icons[id].forEach((s,y)=>[...s].forEach((pixel,x)=>{if(pixel==='1')ctx.fillRect(x,y,1,1)})); return cv;
  }
  function tile(title, hint, route, id) {
    const a=link('',route,'tile'); if(id)a.append(icon(id));
    const label=el('span');label.append(el('strong',null,title),el('small',null,hint));a.append(label);return a;
  }
  function heading(title) {
    const h=el('h1',null,title);h.tabIndex=-1;return h;
  }
  function home() {
    const panel=el('div','intro'); const intro=el('div','intro-title');
    intro.append(heading('Настройки компаньона'),el('p',null,'Кликабельный пример для Minecraft'));
    const side=el('div','desk'), nav=el('nav','catlist');nav.ariaLabel='Разделы настроек';
    for(const [id,title,hint] of sections) nav.append(tile(title,hint,id,id));
    const extra=el('div','home-extra'); extra.append(link('Умения и игровые экраны','guide'),link('Найти настройку','search'));
    side.append(nav,extra);panel.append(intro,side);return panel;
  }
  function page(title, parent, parentRoute, draw) {
    const panel=el('article','catalog'),crumb=el('nav','crumb');crumb.ariaLabel='Навигация';
    crumb.append(link('Настройки','home',''));
    if(parent){crumb.append(el('span',null,'/'),link(parent,parentRoute,''))}
    const head=el('div','page-head');head.append(crumb,heading(title)); panel.append(head);
    draw(panel);
    const bottom=el('div','bottom');bottom.append(link('Назад',parentRoute||'home','btn'));
    panel.append(bottom);return panel;
  }
  function category(section) {
    return page(section[1],null,'home',panel=>{
      const groups=el('div','groups');
      for(const [id,title,hint] of section[3]) groups.append(tile(title,hint,section[0]+'/'+id));
      panel.append(groups);
    });
  }
  function rowWidget(row) {
    const [key,title,note]=row, spec=specs[key], wrap=el('div','row');wrap.dataset.key=key;
    const copy=el('div'),label=el('label',null,title);label.htmlFor='opt-'+key;label.id='title-'+key;
    copy.append(label);if(note)copy.append(el('small','hint',note));
    let input;
    if(typeof spec.value==='boolean'||secrets.has(key)){
      const simulated=secrets.has(key);
      if(simulated)copy.append(el('small','hint','Демонстрационный ключ'));
      input=button('',()=>{
        values[key]=simulated ? (values[key]?'':'demo') : !values[key];
        setButton();refresh(wrap.closest('article'));
      });
      input.className='switch';input.setAttribute('role','switch');
      function setButton(){input.textContent=simulated?(values[key]?'Задан':'Пусто'):(values[key]?'Вкл.':'Выкл.');input.setAttribute('aria-checked',String(Boolean(values[key])))}
      setButton();
    }else if(key==='speechProvider'){
      input=el('select','field');
      for(const [value,name] of [['INWORLD','Inworld'],['ELEVENLABS','ElevenLabs']]){
        const opt=el('option',null,name);opt.value=value;input.append(opt);
      }
      input.value=values[key];input.onchange=()=>{values[key]=input.value;refresh(wrap.closest('article'))};
    }else{
      input=el(key==='personality'?'textarea':'input','field');
      const numeric=typeof spec.value==='number';
      if(numeric){input.type='number';input.classList.add('number');input.min=spec.min;input.max=spec.max;input.step='1'}
      else if(key==='temperature'||key==='topP'){input.placeholder='По умолчанию';input.inputMode='decimal'}
      else if(key==='apiUrl'){input.placeholder='OpenRouter по умолчанию'}
      if(key==='model')input.setAttribute('list','models');
      input.value=values[key];input.autocomplete='off';
      input.oninput=()=>{if(!numeric||(input.value!==''&&input.validity.valid))values[key]=numeric?Number(input.value):input.value};
      if(numeric)input.onblur=()=>{input.value=values[key]};
    }
    input.id='opt-'+key;input.setAttribute('aria-labelledby',label.id);wrap.append(copy,input);return wrap;
  }
  function refresh(panel) {
    if(!panel)return;
    for(const row of panel.querySelectorAll('[data-key]')){
      const key=row.dataset.key, parent=depends[key];
      const inactive=Boolean(parent&&!values[parent]);
      row.classList.toggle('disabled',inactive); row.querySelector('[id^="opt-"]').disabled=inactive;
    }
    for(const data of panel.querySelectorAll('[data-service]'))data.hidden=data.dataset.service!==values.speechProvider;
    const status=panel.querySelector('.voice-state');
    if(status){
      const provider=values.speechProvider==='INWORLD'?'Inworld':'ElevenLabs';
      const hasKey=Boolean(values[values.speechProvider==='INWORLD'?'inworldApiKey':'elevenLabsApiKey']);
      let router=!values.apiUrl.trim();
      try{if(!router)router=new URL(values.apiUrl.trim()).hostname==='openrouter.ai'}catch{}
      const mic=hasKey?provider:values.openRouterMicrophone&&router&&values.apiKey?'OpenRouter':'не настроен';
      status.textContent='Микрофон в этом примере — '+mic+'.';
    }
  }
  function detail(title) {
    const box=el('details','extra');box.append(el('summary',null,title));return box;
  }
  function markerList() {
    const box=detail('Метки этого мира'),list=el('div'),form=el('form','mark-form');
    const fields={};let edit=null;
    for(const [name,title] of [['name','Название'],['x','X'],['y','Y'],['z','Z']]){
      const lab=el('label',null,title),inp=el('input','field');inp.required=true;
      if(name!=='name'){inp.type='number';inp.step='1';inp.value=name==='y'?64:0}else inp.maxLength=24;
      lab.append(inp);fields[name]=inp;form.append(lab);
    }
    const submit=el('button','btn','Добавить');submit.type='submit';form.append(submit);
    function reset(){edit=null;fields.name.value='';submit.textContent='Добавить'}
    function draw(){
      list.replaceChildren();
      for(const m of marks){
        const line=el('div','mark-item'),acts=el('div','btnset');
        acts.append(button('Изменить',()=>{edit=m;for(const k in fields)fields[k].value=m[k];submit.textContent='Сохранить';fields.name.focus()}),
          button('Удалить',()=>{marks.splice(marks.indexOf(m),1);if(edit===m)reset();draw()}));
        line.append(el('span',null,m.name+' · '+[m.x,m.y,m.z].join(', ')),acts);list.append(line);
      }
      if(!marks.length)list.append(el('p','sub','Пока нет меток.'));
    }
    form.onsubmit=e=>{e.preventDefault();if(!fields.name.value.trim())return;const m=edit||{};for(const k in fields)m[k]=k==='name'?fields[k].value.trim():Number(fields[k].value);if(!edit)marks.push(m);reset();draw()};
    draw();box.append(list,form);return box;
  }
  function extras(id,panel) {
    if(id==='voice')panel.append(el('p','sub voice-state'));
    if(id==='model'){
      const dl=el('datalist');dl.id='models';
      for(const name of ['deepseek/deepseek-v4.1-flash','anthropic/claude-haiku-5.5','openrouter/auto','gpt-6-luna']){
        const opt=el('option');opt.value=name;dl.append(opt);
      }panel.append(dl);
    }
    if(id==='places')panel.append(markerList());
    if(id==='remarks'){
      const box=detail('Свои анекдоты'),area=el('textarea','field'),msg=el('p','notice');msg.role='status';area.ariaLabel='Текст демонстрационного файла';area.value=jokesText;
      box.append(el('p','hint','Пример содержимого файла. Отдельные истории разделяются строкой ---.'),area,button('Перечитать пример',()=>{jokesText=area.value;msg.textContent='Историй в примере: '+jokesText.split(/^---$/m).filter(t=>t.trim()).length}),msg);panel.append(box);
    }
    if(id==='death'){
      const box=detail('Где остались вещи Олега');const list=el('div');
      function draw(){list.replaceChildren();if(!drops.length){list.append(el('p','hint','Запомненных мест нет.'));return}const line=el('div','mark-item');line.append(el('span',null,drops[0]),button('Забыть',()=>{drops.pop();draw()}));list.append(line)}
      draw();box.append(list);panel.append(box);
    }
    if(id==='keys'){
      const dl=el('dl','keys');for(const [name,key] of shortcuts){const row=el('div'),dd=el('dd');dd.append(el('kbd',null,key));row.append(el('dt',null,name),dd);dl.append(row)}
      panel.append(dl,el('p','sub','Сочетания по умолчанию. Назначения клавиш меняются в управлении Minecraft.'));
    }
  }
  function groupPage(section,group,focusKey) {
    return page(group[1],section[1],section[0],panel=>{
      const advanced=detail('Параметры ответа');
      for(const row of group[3]){
        const key=row[0],widget=rowWidget(row);
        if(group[0]==='voice'&&['inworldApiKey','inworldVoiceId','elevenLabsApiKey','elevenLabsVoiceId'].includes(key)){
          widget.dataset.service=key.startsWith('inworld')?'INWORLD':'ELEVENLABS';
          if(focusKey===key)values.speechProvider=widget.dataset.service;
        }
        if(['thinking','temperature','topP'].includes(key)){advanced.append(widget);if(key===focusKey)advanced.open=true}
        else panel.append(widget);
      }
      if(group[0]==='model')panel.append(advanced);
      extras(group[0],panel);
      const provider=panel.querySelector('#opt-speechProvider');if(provider)provider.value=values.speechProvider;
      refresh(panel);
    });
  }
  function guide() {
    return page('Умения и игровые экраны',null,'home',panel=>{
      const grid=el('div','groups');grid.append(tile('Что умеет Олег','35 умений из игрового реестра','guide/abilities'),tile('Игровые экраны','Чат, задачи, инвентарь и постройки','guide/screens'));panel.append(grid);
    });
  }
  function library(part) {
    return page(part==='abilities'?'Что умеет Олег':'Игровые экраны','Умения и игровые экраны','guide',panel=>{
      if(part==='abilities'){
        for(const [name,ids] of abilityGroups){const box=detail(name+' · '+ids.length),list=el('ul','abilities');
          for(const n of ids)list.append(el('li',null,catalog.abilities[n-1]));box.append(list);panel.append(box)}
      }else{
        for(const [name,where,actions] of playScreens){const box=detail(name+' · '+where);box.append(el('p','sub',actions));panel.append(box)}
      }
    });
  }
  function searchPage(){
    return page('Найти настройку',null,'home',panel=>{
      const input=el('input','field');input.type='search';input.placeholder='Например, лодка или радиус';input.ariaLabel='Название настройки';
      const list=el('div','search-results');panel.append(input,list);
      function find(){
        list.replaceChildren();const q=input.value.toLocaleLowerCase('ru').trim();if(!q)return;
        for(const {section,group,row} of controls){
          if(![row[0],row[1],row[2],section[1],group[1]].join(' ').toLocaleLowerCase('ru').includes(q))continue;
          const a=link(row[1],section[0]+'/'+group[0]+'/'+row[0],'match');a.append(el('small',null,section[1]+' / '+group[1]));list.append(a);
        }
        if(!list.childElementCount)list.append(el('p','sub','Совпадений нет.'));
      }
      input.oninput=find;
    });
  }
  function render(){
    const [id,part,key]=location.hash.slice(1).split('/');
    const section=sections.find(s=>s[0]===id), group=section?.[3].find(g=>g[0]===part);
    let view;
    if(section)view=group?groupPage(section,group,key):category(section);
    else if(id==='guide')view=['abilities','screens'].includes(part)?library(part):guide();
    else if(id==='search')view=searchPage();
    else view=home();
    app.replaceChildren(view);app.querySelector('h1')?.focus({preventScroll:true});window.scrollTo(0,0);
    if(group&&key){const input=document.getElementById('opt-'+key);if(input){input.scrollIntoView({block:'center'});if(!input.disabled)input.focus({preventScroll:true})}}
  }
  window.addEventListener('hashchange',render);
  window.addEventListener('keydown',event=>{if(event.key==='Escape'){const back=app.querySelector('.bottom a');if(back)location.hash=back.hash}});
  render();
}
