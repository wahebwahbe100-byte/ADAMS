(()=>{
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
// Direct file previews need the filename, hosted links use the canonical directory.
if (location.protocol === 'file:') {
  for (const link of $$('a[href="./"], a[href^="./#"]')) {
    link.setAttribute('href', 'index.html' + link.getAttribute('href').slice(2));
  }
}
const menu=$('#menu'), hamburger=$('#hamburger');
const servicesMenu=menu.querySelector('.drop');
const servicesLink=servicesMenu.querySelector('.ddtoggle');
const wideMenu=matchMedia('(min-width:1081px)');
function showServices(open) {
  servicesMenu.classList.toggle('open', open && wideMenu.matches);
}
function mobile(open) {
  menu.classList.toggle('open',open);
  hamburger.setAttribute('aria-expanded',String(open));
  hamburger.setAttribute('aria-label',open?'Menü schließen':'Menü öffnen');
  if(!open) showServices(false);
}
hamburger.addEventListener('click',()=>mobile(!menu.classList.contains('open')));
wideMenu.addEventListener('change',()=>mobile(false));
servicesMenu.addEventListener('pointerenter',e=>{
  if(e.pointerType==='mouse') showServices(true);
});
servicesMenu.addEventListener('pointerleave',()=>{
  if(!servicesMenu.querySelector(':focus-visible')) showServices(false);
});
servicesMenu.addEventListener('focusout',e=>{
  if(!servicesMenu.contains(e.relatedTarget)) showServices(false);
});
servicesLink.addEventListener('focus',()=>{
  if(servicesLink.matches(':focus-visible')) showServices(true);
});
servicesLink.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown' && wideMenu.matches){
    e.preventDefault();
    showServices(true);
    servicesMenu.querySelector('.dropmenu a').focus();
  }
});
document.addEventListener('click',e=>{
  if(!e.target.closest('header')||e.target.closest('a')) mobile(false);
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape') return;
  if(servicesMenu.classList.contains('open')){
    if(servicesMenu.contains(document.activeElement)) servicesLink.focus();
    showServices(false);
  }else if(menu.classList.contains('open')){
    mobile(false);
    hamburger.focus();
  }
});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function startCarousel(hero) {
  const slides = [...hero.querySelectorAll('.slide')];
  const buttons = [...hero.querySelectorAll('.tracks button')];
  const toggle = hero.querySelector('.playback');
  if (slides.length < 2 || !toggle || buttons.length !== slides.length) return;

  const cycle = Number(hero.dataset.interval) || 4000;
  let index = 0, timer, progress, pointer;
  let paused = reduced.matches;
  let onScreen = true;
  let pending = 0;
  const bar = hero.querySelector('.slidebar');
  bar.hidden = false;

  function stopClock() {
    clearTimeout(timer);
    progress?.cancel();
    progress = null;
  }

  function tick() {
    stopClock();
    if (paused || pointer || !onScreen || document.hidden) return;
    if (!reduced.matches) {
      progress = buttons[index].firstElementChild.animate?.(
        [{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
        {duration:cycle,fill:'forwards'}
      );
    }
    timer = setTimeout(() => change(index+1, false), cycle);
  }

  function setPaused(state) {
    paused = state;
    toggle.classList.toggle('paused',paused);
    toggle.setAttribute('aria-label', paused ? 'Automatischen Bildwechsel starten' : 'Automatischen Bildwechsel anhalten');
    tick();
  }

  async function change(target, manual=true) {
    const next = (target + slides.length) % slides.length;
    const id = ++pending;
    stopClock();
    const photo = slides[next].querySelector('img');
    if (!photo.complete && photo.decode) {
      try { await photo.decode(); } catch { /* Leave the slide text usable on image errors. */ }
    }
    if (pending !== id) return;
    if (!manual && (paused || pointer || document.hidden || !onScreen)) return;
    index = next;
    slides.forEach((slide,i) => {
      const active = i === index;
      slide.classList.toggle('show',active);
      slide.inert = !active;
      slide.setAttribute('aria-hidden',String(!active));
      buttons[i].setAttribute('aria-pressed',String(active));
    });
    hero.querySelector('.count strong').textContent = String(index+1).padStart(2,'0');
    if (manual) {
      $('#bildstatus').textContent = 'Bild '+(index+1)+' von '+slides.length+' – '+photo.alt;
    }
    tick();
  }

  toggle.addEventListener('click',() => setPaused(!paused));
  buttons.forEach((button,i) => button.addEventListener('click',() => change(i)));
  hero.querySelectorAll('[data-dir]').forEach(button => {
    button.addEventListener('click',() => change(index+Number(button.dataset.dir)));
  });
  hero.addEventListener('focusin',event => {
    if (event.target.matches(':focus-visible') || event.target.closest('.herocopy')) setPaused(true);
  });
  hero.addEventListener('keydown',event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    setPaused(true);
    hero.querySelector('[data-dir="'+direction+'"]').focus({preventScroll:true});
    change(index+direction);
  });
  hero.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.pointerType === 'mouse' || event.target.closest('.slidebar')) return;
    pointer = {id:event.pointerId,x:event.clientX,y:event.clientY};
    stopClock();
  });
  function lift(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    pointer = null;
    if (event.type === 'pointerup' && Math.abs(dx) > 48 && Math.abs(dx) > 1.65*Math.abs(dy)) {
      change(index+(dx < 0 ? 1 : -1));
    } else tick();
  }
  hero.addEventListener('pointerup',lift);
  hero.addEventListener('pointercancel',lift);
  document.addEventListener('visibilitychange',tick);
  reduced.addEventListener('change',() => setPaused(reduced.matches));
  if ('IntersectionObserver' in window) {
    const view = new IntersectionObserver(([entry]) => {
      onScreen = entry.intersectionRatio >= .18;
      tick();
    },{threshold:.18});
    view.observe(hero);
  }
  setPaused(paused);
}
if ($('.hero')) startCarousel($('.hero'));

// Each section has its own sequence. Single-column cards appear without waiting for earlier rows.
function observeSections() {
  if (reduced.matches || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting) continue;
      target.classList.add('arrived');
      observer.unobserve(target);
    }
  },{rootMargin:'0px 0px -3% 0px',threshold:.04});

  function reveal(selector, direction='up', step=0) {
    for (const item of $$(selector)) {
      if (item.getBoundingClientRect().bottom < 0) continue;
      item.dataset.enter = direction;
      if (step) {
        const pos = [...item.parentElement.children].indexOf(item);
        item.style.setProperty('--wait', Math.min(420, step*pos)+'ms');
      }
      observer.observe(item);
    }
  }

  reveal('.services > .eyebrow, .process .eyebrow, .faq .eyebrow, .regions h2');
  reveal('.services > h2, .process h2, .faq h2','up',75);
  reveal('.card','up',95);
  reveal('.city','up',85);
  reveal('.art, .intro, .inquiry-info','left');
  reveal('.story, .choicebox, .inquiry form','right');
  reveal('.scopeitems article, .qagrid details','right',100);
  reveal('.phase','right',130);
  reveal('.legal > h2, .legal > p, .legal > .btn');
  reveal('.service-row .service-photo', 'up');
  reveal('.service-row .service-copy', 'up', 90);
  reveal('.project-link .wrap');
  reveal('footer .wrap > *','up',70);

  function showImmediately(item) {
    if (!item) return;
    observer.unobserve(item);
    item.removeAttribute('data-enter');
  }
  document.addEventListener('focusin',event => showImmediately(event.target.closest('[data-enter]')));
  reduced.addEventListener('change',event => {
    if (!event.matches) return;
    observer.disconnect();
    $$('[data-enter]').forEach(showImmediately);
  },{once:true});
}
observeSections();
// Only the service, location key and predefined checkbox numbers travel in the link.
const projects={
  "abriss": {
    "service": "Abriss",
    "action": "abreißen",
    "options": [
      "Garagen und Schuppen",
      "Häuser und Anbauten",
      "Gewerbegebäude"
    ],
    "tips": [
      "Gebäudeart und ungefähre Grundfläche",
      "Freistehend oder an ein Gebäude angebaut",
      "Angaben zu Keller, Bodenplatte und Zufahrt"
    ]
  },
  "entsorgung": {
    "service": "Entsorgung",
    "action": "entsorgen",
    "options": [
      "Bauschutt",
      "Holz und Metall",
      "Sperrmüll und Möbel"
    ],
    "tips": [
      "Materialarten und geschätzte Menge",
      "Lose, in Säcken oder bereits getrennt",
      "Lagerort, Etage und Weg zum Fahrzeug"
    ]
  },
  "entruempelung": {
    "service": "Entrümpelung",
    "action": "entrümpeln",
    "options": [
      "Keller und Dachböden",
      "Wohnungen und Garagen",
      "Büros und Gewerberäume"
    ],
    "tips": [
      "Anzahl, Größe und Füllstand der Räume",
      "Stockwerk, Treppe und Aufzug",
      "Schwere Gegenstände und Möbel zur Demontage"
    ]
  },
  "hausaufloesung": {
    "service": "Hausauflösung",
    "options": [
      "das Sortieren persönlicher Gegenstände",
      "den Abtransport von Möbeln und Hausrat",
      "die Räumung der Nebenräume und die Vorbereitung der Übergabe"
    ],
    "tips": [
      "Anzahl der Zimmer und Nebenräume",
      "Möbel und Gegenstände, die bleiben sollen",
      "Gewünschter Räumungs- oder Übergabetermin"
    ]
  }
};
const towns={"berlin": "Berlin", "hamburg": "Hamburg", "luebeck": "Lübeck"};
const pageKey=document.body.dataset.page;
// Both the preview and the editable form use the same wording.
function germanList(parts, conjunction='und'){
  if(parts.length<2) return parts[0] || '';
  return parts.slice(0,-1).join(', ')+' '+conjunction+' '+parts[parts.length-1];
}
function requestText(project,ids){
  if(!project || !Array.isArray(project.options)) return '';
  const selected=project.options.filter((_,index)=>ids.includes(String(index+1)));
  if(!selected.length) return '';
  const greeting='Guten Tag,\n\n';
  if(project.action){
    const items=germanList(selected.flatMap(label=>label.split(' und ')));
    return greeting+'ich möchte '+items+' '+project.action+' lassen. Bitte senden Sie mir dafür ein Angebot.';
  }
  return greeting+'ich plane eine Hausauflösung. Bitte berücksichtigen Sie in Ihrem Angebot '+germanList(selected,'sowie')+'.';
}
const choices=$$('.choicebox input');
if(choices.length && projects[pageKey]){
  const links=$$('a[href^="kontakt.html"]');
  const preview=$('.choice-preview');
  const stacked=matchMedia('(max-width:860px)');
  function placePreview(){
    if(stacked.matches) $('.choicebox .btn').before(preview);
    else $('.choice > div:first-child').append(preview);
  }
  function shareChoices(){
    const selected=choices.flatMap((c,i)=>c.checked?[String(i+1)]:[]);
    const query=new URLSearchParams({leistung:pageKey});
    if(selected.length) query.set('auswahl',selected.join(','));
    for(const a of links) a.href='kontakt.html?'+query.toString();
    const text=requestText(projects[pageKey],selected);
    preview.hidden=!text;
    preview.querySelector('p').textContent=text;
  }
  placePreview();
  stacked.addEventListener('change',placePreview);
  choices.forEach(c=>c.addEventListener('change',shareChoices));
  window.addEventListener('pageshow',shareChoices);
  shareChoices();
}

const form=$('#request');
if(!form)return;
const submit=form.querySelector('button[type="submit"]'),notice=$('.notice'),draft=$('.draft'),msg=form.elements.message;
const service=form.elements.service, city=form.elements.city;
const params=new URLSearchParams(location.search);
const requested=projects[params.get('leistung')];
const town=towns[params.get('ort')];
const tips=$$('.inquiry-tips li span');
const general=tips.map(t=>t.textContent);
let generatedText='',canPost=false;
if(typeof town==='string' && !city.value) city.value=town;
if(requested?.service && (!service.value || service.value===requested.service)){
  service.value=requested.service;
  const ids=(params.get('auswahl')||'').split(',');
  generatedText=requestText(requested,ids);
  if(generatedText && !msg.value) msg.value=generatedText;
}
function fitRequest(){
  msg.classList.toggle('has-request',Boolean(generatedText));
  if(!CSS.supports('field-sizing','content')){
    msg.rows=4;
    if(generatedText) msg.style.height=Math.ceil(Math.min(384,msg.scrollHeight+2))+'px';
    else msg.style.removeProperty('height');
  }
}
function updateTips(){
  const hints=Object.values(projects).find(p=>p.service===service.value)?.tips||general;
  tips.forEach((tip,i)=>tip.textContent=hints[i]);
}
function updateLength(){
  $('#length').textContent=msg.value.length+' / '+msg.maxLength;
}
service.addEventListener('change',()=>{
  // Keep the visitor's edits when changing services.
  if(generatedText && msg.value.startsWith(generatedText)){
    msg.value=msg.value.slice(generatedText.length).replace(/^\n+/, '');
    msg.dispatchEvent(new Event('input',{bubbles:true}));
  }
  generatedText='';
  fitRequest();
  updateTips();
  draft.hidden=true;
});
msg.addEventListener('input',updateLength);
function updateContact(){updateLength();updateTips();fitRequest()}
updateContact();
window.addEventListener('pageshow',updateContact);

function report(text,err=false){notice.textContent=text;notice.classList.toggle('error',err)}
const recipient = document.querySelector('.direct-contact a[href^="mailto:"]').getAttribute('href');
function offline() {
  canPost=false;
  submit.querySelector('span').textContent='E-Mail vorbereiten';
  report('Sie senden die vorbereitete Anfrage in Ihrem E-Mail-Programm.');
}
function showDraft(v, failure=false) {
  const info=['ADAMS ABBRUCH','Anfrage – '+v.service,'','Name: '+v.name,'E-Mail: '+v.email,'Einsatzort: '+v.city,'',v.message].join('\r\n');
  draft.hidden=false;
  draft.querySelector('pre').textContent=info;
  const composer=draft.querySelector('.email-draft');
  const subject=encodeURIComponent('Projektanfrage – '+v.service);
  const target=recipient+'?subject='+subject+'&body='+encodeURIComponent(info);
  const long=target.length>1900;
  composer.href=long?recipient+'?subject='+subject:target;
  draft.querySelector('button').onclick=()=>{
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([info],{type:'text/plain;charset=utf-8'}));
    link.download='ADAMS-Anfrage.txt';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
  report((failure?'Der Versand konnte nicht bestätigt werden. ':'')+
    (long?'Kopieren Sie den Text unten in Ihre E-Mail oder fügen Sie die Textdatei an.':'Öffnen Sie den Entwurf und senden Sie ihn in Ihrem E-Mail-Programm.'),failure);
}
if(location.protocol==='file:'||window.adamsPreview) offline();
else fetch('anfrage.php?status=1',{headers:{Accept:'application/json'},cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
  if(data?.ready===true){canPost=true;submit.querySelector('span').textContent='Anfrage senden';report('')}else offline();
}).catch(offline);
form.addEventListener('input',e=>{e.target.setCustomValidity('');draft.hidden=true;if(canPost)report('');else offline()});
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(submit.disabled)return;
  for(const key of ['name','email','city','message']){
    const field=form.elements[key];
    if(field.value.trim().length<(key==='message'?5:1)){field.setCustomValidity('Bitte prüfen Sie Ihre Eingabe.');field.reportValidity();return}
  }
  const body=new FormData(form),v=Object.fromEntries(body);
  if(!canPost){showDraft(v);return}
  submit.disabled=true;
  draft.hidden=true;
  report('Anfrage wird übermittelt …');
  try {
    const response=await fetch('anfrage.php',{method:'POST',headers:{Accept:'application/json'},body});
    if(response.status===429){report('Zu viele Anfragen. Bitte warten Sie einige Minuten oder rufen Sie uns an.',true);return}
    const data=await response.json();
    if(!response.ok||!data?.ok)throw new Error();
    form.reset();generatedText='';updateContact();
    report('Vielen Dank! Ihre Anfrage wurde zum Versand übergeben. Vorgang '+data.reference+'.');
  }catch{showDraft(v,true)}
  finally{submit.disabled=false}
});
})();
