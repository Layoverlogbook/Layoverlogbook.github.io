/* SwapSwipe: trip swaps with a swipe, on their own tab (#tab-swap in app.html).
   Crew offer trips from their roster (the swap sheet). Other crew of the same airline and rank swipe through them:
   right = ask for the trip, left = skip. What they give in exchange is the flight on their own roster on the same dates.
   The owner gets the request and accepts or declines it. Accepted = a match, with a private chat for the two.
   Data and access rules live in the database (swap_offers, swap_requests, swap_messages and the swap_* functions). */
(()=>{
"use strict";
const S={view:"swipe",deck:null,inbox:null,mine:null,busy:false,chat:null,poll:0,n:0,want:null,gone:new Set()};
const el=id=>document.getElementById(id);
const airline=()=>myAirline()[0];
const shown=()=>{ const t=el("tab-swap"); return !!t&&!t.hidden; };
/* profile pictures are stored files: loadImgs() fetches them, like in the crew feed */
const avHTML=(name,av)=>`<span class="sw-av">${pav(name||"Crew",av)}</span>`;   /* same round picture as the feed: the letter shows until the photo has loaded */
const nightsTxt=n=>n>0?(n===1?"1 night":n+" nights"):"";

/* ---- a trip as a photo card, like a profile of the place: its pictures behind, the flight in front.
   Tap the right side for the next picture, the left side to go back. ---- */
const P={trip:Object.create(null),list:Object.create(null),at:Object.create(null),ok:new Set()};   /* by airport code, and nothing else */
const placeOf=o=>(o.code&&typeof destOf==="function"&&destOf(o.code))||(o.city&&o.city!==o.code?{code:"",name:o.city,cc:""}:null);
function tripHTML(o,x){
  if(!o) return "";
  x=x||{}; const k=o.code||o.city||"", d=placeOf(o), name=o.city||(d&&d.name)||k, flag=d&&d.cc&&window.LayoverWorld?LayoverWorld.flag(d.cc):""; P.trip[k]=o;
  return `<div class="sw-pics" data-swpic="${esc(k)}" aria-hidden="true"></div>
    <div class="sw-head"><div class="sw-bars" aria-hidden="true"></div><p class="sw-tag">${x.tag||""}</p><a class="sw-credit" target="_blank" rel="noopener" hidden></a></div>
    <div class="sw-info">${x.top||""}
      <p class="sw-spot" hidden></p>
      <div class="sw-city"><b>${esc(name)}</b>${o.code&&o.code!==name?` <span>${esc(o.code)}</span>`:""}${flag?` <i aria-hidden="true">${flag}</i>`:""}</div>
      <div class="sw-when">${esc(o.when)}</div>
      ${o.kind||o.nights?`<div class="sw-chips">${[o.kind,nightsTxt(o.nights)].filter(Boolean).map(t=>`<span>${esc(t)}</span>`).join("")}</div>`:""}
      ${(o.lines||[]).length?`<ul class="sw-legs">${o.lines.map(l=>`<li>${esc(l)}</li>`).join("")}</ul>`:""}
      ${o.note?`<p class="sw-note"><b>Looking for</b> ${esc(o.note)}</p>`:""}${x.end||""}
    </div>`;
}
/* get the pictures of every card in a box, and show the one each card is at */
function dress(box){
  box.querySelectorAll(".sw-pics").forEach(p=>{
    const k=p.dataset.swpic, c=p.closest(".sw-card"), note=c.querySelector(".sw-note");
    if(note&&note.scrollHeight>note.clientHeight+3&&!c.querySelector(".sw-more")) note.insertAdjacentHTML("beforeend",'<button type="button" class="sw-more">more</button>');
    if(P.list[k]) return paint(c);
    const d=P.trip[k]&&placeOf(P.trip[k]); if(!d||!window.LayoverPostcard) return;
    LayoverPostcard.place(d).then(l=>{ if(!P.list[k]) P.list[k]=l.slice(0,6); if(p.isConnected) paint(c); }).catch(()=>{});   /* no picture: the card keeps its colours */
  });
}
function paint(c,step){
  const p=c.querySelector(".sw-pics"), k=p&&p.dataset.swpic, l=k!=null&&P.list[k]; if(!l||!l.length) return;
  const i=P.at[k]=((P.at[k]||0)+(step||0)+l.length)%l.length, x=l[i], a=c.querySelector(".sw-credit"), s=c.querySelector(".sw-spot"), name=c.querySelector(".sw-city b").textContent;
  c.querySelector(".sw-bars").innerHTML=l.length>1?l.map((_,n)=>`<i${n===i?' class="on"':""}></i>`).join(""):"";
  a.textContent="Photo: "+x.by; a.href=x.l; a.hidden=false;
  s.textContent=x.t; s.hidden=!x.t||x.t===name;
  const im=new Image(), had=P.ok.has(x.img); im.alt=""; im.draggable=false; im.className=had?"in now":"";
  im.onload=()=>{ P.ok.add(x.img); if(!im.isConnected) return; if(P.at[k]!==i) return im.remove();
    im.classList.add("in"); setTimeout(()=>{ while(im.isConnected&&im.previousSibling) im.previousSibling.remove(); },had?0:450);
    if(l.length>1&&c.classList.contains("top")) new Image().src=l[(i+1)%l.length].img; };   /* the next one is ready when she taps */
  im.onerror=()=>{ im.remove(); const n=l.indexOf(x); if(n>=0) l.splice(n,1); if(P.at[k]>=l.length) P.at[k]=0;
    if(l.length) paint(c); else { c.querySelector(".sw-bars").innerHTML=""; a.hidden=s.hidden=true; } };
  im.src=x.img; p.append(im);
}

async function load(force){
  const jobs=[];
  /* S.gone: trips swiped while this was loading must not come back */
  if(force||!S.deck) jobs.push(rpc("swap_deck",{p_airline:airline()}).then(d=>S.deck=(d||[]).filter(o=>!S.gone.has(o.id))));
  if(force||!S.inbox) jobs.push(rpc("swap_inbox").then(d=>S.inbox=d||{incoming:[],sent:[],matches:[]}));
  if(force||!S.mine) jobs.push(rpc("swap_my_offers").then(d=>S.mine=d||[]));
  await Promise.all(jobs);
}

function frame(body){
  const inc=S.inbox?S.inbox.incoming.length:0, mat=S.inbox?S.inbox.matches.length:0;
  const tab=(v,t,n)=>`<button type="button" data-swview="${v}" aria-selected="${S.view===v}">${t}${n?` <span class="sw-n">${n}</span>`:""}</button>`;
  return `<div class="sw">
    <div class="seg sw-tabs" role="tablist" aria-label="SwapSwipe">${tab("swipe","Swipe")}${tab("requests","Requests",inc)}${tab("matches","Matches",mat)}</div>
    <div class="sw-body">${body}</div>
  </div>`;
}

function swipeBody(){
  const d=S.deck||[];
  if(!d.length) return `<div class="card sw-empty"><h2>No trips to swipe right now</h2>
    <p class="hint">When other ${esc(myAirline()[1])} crew with your rank (${esc(rankName())}) offer trips, they show up here as cards to swipe.${(S.mine||[]).length?" Your own trips look like this to them:":" Tap Offer my trips so they can find yours."}</p>
    ${(S.mine||[]).length?mineRow():""}</div>`;
  const cards=d.slice(0,3).map((o,i)=>`<article class="sw-card${i===0?" top":""}" data-swcard="${o.id}" style="--i:${i}">
      ${tripHTML(o,{tag:o.base?esc(o.base)+" base":"Trip to swap"})}
      <span class="sw-stamp yes" aria-hidden="true">WANT IT</span><span class="sw-stamp no" aria-hidden="true">SKIP</span>
    </article>`).reverse().join("");
  return `<div class="sw-stack">${cards}</div>
    <div class="sw-btns"><button type="button" class="sw-b no" data-swdo="left" aria-label="Skip this trip">✕</button>
      <span class="hint"><b>${d.length>=40?"40+":d.length} ${esc(myAirline()[1])} ${d.length===1?"trip":"trips"} · ${esc(rankName())}</b><br>Swipe right if you want it</span>
      <button type="button" class="sw-b yes" data-swdo="right" aria-label="Ask for this trip">✓</button></div>`;
}

function mineRow(){
  const mine=S.mine||[];
  return `<div class="sw-row">${mine.map(o=>`<article class="sw-card sw-mini">
      ${tripHTML(o,{tag:"Your trip",end:`<button class="btn sm" type="button" data-swremove="${o.id}" style="justify-self:start">Remove</button>`})}
    </article>`).join("")}</div>`;
}
function reqStack(inc){
  return `<div class="sw-stack">${inc.slice(0,3).map((r,i)=>`<article class="sw-card${i===0?" top":""}" data-swreq="${r.id}" style="--i:${i}">
        ${r.give?tripHTML(r.give,{tag:"A crew member gives you",end:`<div class="sw-for"><small>For your</small> <b>${esc(r.mine.code||r.mine.city)}</b> ${esc(r.mine.when)}</div>`})
          :tripHTML(r.mine,{tag:"A crew member wants your trip",end:`<div class="sw-for"><b>No trip offered in exchange.</b> You can talk about it after you accept.</div>`})}
        <span class="sw-stamp yes" aria-hidden="true">ACCEPT</span><span class="sw-stamp no" aria-hidden="true">DECLINE</span>
      </article>`).reverse().join("")}</div>
    <div class="sw-btns"><button type="button" class="sw-b no" data-swreqdo="0" aria-label="Decline this request">✕</button>
      <span class="hint"><b>${inc.length} ${inc.length===1?"request":"requests"}</b><br>Swipe right to accept</span>
      <button type="button" class="sw-b yes" data-swreqdo="1" aria-label="Accept this request">✓</button></div>`;
}
function requestsBody(){
  const ib=S.inbox||{incoming:[],sent:[]}, mine=S.mine||[];
  const inc=ib.incoming;
  const stack=inc.length?reqStack(inc)
    :`<div class="card"><p class="hint">No requests yet. When someone swipes right on one of your trips, it shows here as a card: swipe right to accept, left to decline.</p></div>`;
  const sent=ib.sent.length?`<div class="card"><h3 class="sw-h3">You asked for</h3><ul class="list sw-list">${ib.sent.map(s=>`<li><span><b>${esc(s.trip.code||s.trip.city)}</b> ${esc(s.trip.when)}</span><span class="sw-st ${s.status}">${{declined:"Declined",closed:"No longer possible"}[s.status]||"Waiting"}</span></li>`).join("")}</ul></div>`:"";
  const off=`<div class="card"><h3 class="sw-h3">Your trips, as crew see them</h3>${mine.length?mineRow():`<p class="hint">You don't offer any trips yet.</p>`}
    <button class="btn ghost" type="button" data-swapgo style="justify-self:start">Offer more trips</button></div>`;
  return stack+sent+off;
}

function matchesBody(){
  const m=(S.inbox&&S.inbox.matches)||[];
  if(!m.length) return `<div class="card"><p class="hint">No matches yet. A match happens when a crew member accepts your request, or you accept theirs. Then you can talk it through here.</p></div>`;
  return `<div class="card"><ul class="list sw-matches">${m.map(x=>`<li><button type="button" class="sw-match" data-swchat="${x.id}">
      ${avHTML(x.name,x.av)}<span><b>${esc(x.name)}</b><small>${esc((x.trip.code||x.trip.city)+" "+x.trip.when)}${x.give?" ⇄ "+esc(x.give.code||x.give.city):""}</small>
      <small class="sw-last">${x.last?esc((x.last.me?"You: ":"")+x.last.t):"Say hello and agree the details"}</small></span></button></li>`).join("")}</ul></div>
    <p class="hint" style="font-size:.8125rem">Always agree swaps through your airline's official process.</p>`;
}

const oops=e=>`<div class="card"><p class="hint">${esc(e.message)}</p><button class="btn ghost" type="button" data-swretry style="justify-self:start">Try again</button></div>`;
/* fresh: show what's already here straight away, then the newest from the server */
async function render(fresh){
  const box=el("swapBox"); if(!box||!ready()) return;
  const draw=()=>{ if(box.querySelector(".sw-card.drag")) return;   /* never pull a card out from under a finger */
    box.innerHTML=frame(S.view==="swipe"?swipeBody():S.view==="requests"?requestsBody():matchesBody()); fit(box); bindDrag(box); pics(box); dress(box); };
  const had=S.deck&&S.inbox;
  if(had) draw(); else box.innerHTML=frame(`<div class="card"><p class="hint">Loading trips…</p></div>`);
  try{ await load(fresh===true); draw(); seenMatches(); if(S.want){ const id=S.want; S.want=null; openChat(id); } }
  catch(e){ if(!had||fresh!==true) box.innerHTML=frame(oops(e)); }   /* offline with trips already on screen: keep them */
}
function fit(box){
  const s=box.querySelector(".sw-stack"), b=box.querySelector(".sw-btns"), bar=document.querySelector(".tabbar"); if(!s||!b||!bar) return;
  const room=bar.getBoundingClientRect().top-(s.getBoundingClientRect().top+scrollY)-b.offsetHeight-26;
  s.style.minHeight=Math.round(Math.max(230,Math.min(560,room)))+"px";
  /* a card that is longer than the screen (a small phone, a long note) scrolls behind ✕ and ✓: they stay above the bottom bar */
  b.style.bottom=Math.round(innerHeight-bar.getBoundingClientRect().top+8)+"px"; b.classList.toggle("over",s.offsetHeight>Math.max(room,0)+4);
}
addEventListener("resize",()=>{ const b=el("swapBox"); if(b&&shown()) fit(b); });
const pics=el=>{ try{ if(typeof loadImgs==="function") loadImgs(el); }catch(e){} };
const redraw=()=>{ if(shown()) render(); };

/* ---- opening the tab: an account, an invite code, a crew name, an airline and a rank are needed first, like in the Lounge ---- */
const ready=()=>!!DB.cloud&&Crew.member===true&&!!Crew.me&&ranked();
function step(s){
  el("swapGuest").hidden=s!=="guest"; el("crewJoinCard").hidden=s!=="join"; el("crewNameCard").hidden=s!=="name"; el("crewRankCard").hidden=s!=="rank";
  el("swapOffer").hidden=s!=="go"; if(s!=="go") el("swapBox").innerHTML="";
}
async function openTab(){
  if(typeof LayoverChat!=="undefined"&&!el("chatPanel").hidden) LayoverChat.close();
  if(!DB.cloud) return step("guest");
  if(Crew.member===null||Crew.rank===undefined){   /* opened before the Lounge, so the app doesn't know yet who this is */
    step("wait"); el("swapBox").innerHTML=`<div class="card"><p class="hint">Loading trips…</p></div>`;
    try{ crewMe((await Promise.all([rpc("crew_feed",{p_dest:destKey(),p_before:null}),loadRank()]))[0]); }
    catch(e){ if(shown()) el("swapBox").innerHTML=oops(e); return; }
    if(!shown()) return;
  }
  if(!Crew.member) return step("join");
  if(!Crew.me) return step("name");
  if(!ranked()) return step("rank");
  step("go"); render(true); clearTimeout(tidyT); tidyT=setTimeout(tidy,2500);
}

/* ---- swiping: drag the top card, or the ✕ / ✓ buttons ---- */
function bindDrag(box){
  const c=box.querySelector(".sw-card.top"); if(!c) return;
  let x0=0,y0=0,dx=0,down=false,far=0;
  c.addEventListener("pointerdown",e=>{ if(e.button||e.target.closest("a,button")) return; down=true; x0=e.clientX; y0=e.clientY; dx=far=0; c.setPointerCapture(e.pointerId); c.classList.add("drag"); });
  c.addEventListener("pointermove",e=>{ if(!down) return; dx=e.clientX-x0; const dy=e.clientY-y0; far=Math.max(far,Math.abs(dx),Math.abs(dy));
    c.style.transform=`translate(${dx}px,${dy*.3}px) rotate(${dx/18}deg)`; c.style.setProperty("--yes",Math.max(0,Math.min(1,dx/110))); c.style.setProperty("--no",Math.max(0,Math.min(1,-dx/110))); });
  const end=e=>{ if(!down) return; down=false; c.classList.remove("drag");
    if(far<8&&e.type==="pointerup"){ const r=c.getBoundingClientRect(); paint(c,e.clientX<r.left+r.width*.35?-1:1); }   /* a tap, not a swipe */
    if(Math.abs(dx)>110) (c.dataset.swreq?answer(c,dx>0):decide(c,dx>0));
    else { c.style.transform=""; c.style.setProperty("--yes",0); c.style.setProperty("--no",0); } };
  c.addEventListener("pointerup",end); c.addEventListener("pointercancel",end);
}
const wait=()=>toast("One moment, your last answer is still being sent.");
async function decide(card,right){
  if(S.busy) return wait();
  const id=+card.dataset.swcard, o=(S.deck||[]).find(x=>x.id===id); if(!o) return render();   /* withdrawn meanwhile */
  let give=null;
  if(right){ give=await askFor(o); if(give===undefined){ card.style.transform=""; card.style.setProperty("--yes",0); return; } }
  card.style.transform=`translate(${right?600:-600}px,40px) rotate(${right?25:-25}deg)`; card.style.opacity="0";
  S.busy=true;
  try{
    /* the flight I give goes on SwapSwipe as well, together with the request or not at all */
    const r=give?await rpc("swap_ask",{p_offer:id,p_airline:airline(),p_base:myBase(),p_trip:tripData(give)}):await rpc("swap_swipe",{p_offer:id,p_right:right,p_give:null});
    S.gone.add(id); S.deck=(S.deck||[]).filter(x=>x.id!==id); if(!S.deck.length) S.deck=null;   /* the last card: there may be more */
    if(give) S.mine=null;
    if(right){ S.inbox=null;
      if(r&&r.status==="accepted"){ toast("It's a match! You can talk it through now."); seenPop("m"+r.id); S.view="matches"; S.want=r.id; }   /* they asked for the same exchange, or said yes already */
      else toast(r&&r.status==="declined"?"The crew member already said no to this one.":"Request sent. If the crew member accepts, it's a match and you'll see it in Matches."); }
  }catch(e){ toast(e.message); if(!e.offline) S.deck=null; }   /* no longer offered: load the trips again, so this one doesn't block the rest */
  finally{ S.busy=false; setTimeout(()=>render(),right||!give?220:0); }
}
async function answer(card,yes){
  if(S.busy) return wait(); S.busy=true;
  const id=+card.dataset.swreq;
  card.style.transform=`translate(${yes?600:-600}px,40px) rotate(${yes?25:-25}deg)`; card.style.opacity="0";
  try{ await rpc("swap_decide",{p_request:id,p_accept:yes}); S.inbox=null; seenPop(id);
    if(S.pop){ S.pop.list=S.pop.list.filter(r=>r.id!==id); S.busy=false;
      if(yes){ closePop(); toast("It's a match! You can talk it through now."); S.view="matches"; S.want=id; showTab("swap"); }
      else { toast("Declined."); S.pop.list.length?drawPop():closePop(); }
      badge(); return; }
    if(yes){ toast("It's a match! You can talk it through now."); S.view="matches"; S.busy=false; await render(); openChat(id); }
    else { toast("Declined."); S.busy=false; render(); }
    badge();
  }catch(err){ S.busy=false; toast(err.message); card.style.transform=""; card.style.opacity="";
    if(!err.offline){ S.inbox=null;   /* answered on another phone, or not possible any more: the next one comes up */
      if(S.pop){ seenPop(id); S.pop.list=S.pop.list.filter(r=>r.id!==id); S.pop.list.length?drawPop():closePop(); } else render(); } }
}
/* a trip of my roster, if it is on SwapSwipe already */
const upAs=t=>(S.mine||[]).find(m=>m.when===t.when&&(m.code||"")===t.code);
/* are the days of a trip on my roster? A month counts from 5 duties, as when it is read (mergeRead in app.html) */
function onRoster(o){
  const v=rosterView(), c=cardDates(o), n={}; (v?v.rows:[]).forEach(r=>{ const m=r.k.slice(0,7); n[m]=(n[m]||0)+1; });
  return [c.d1,c.d2].every(d=>n[d.slice(0,7)]>=5);
}
/* after a right swipe: what I give is the flight on my own roster on the same dates. A flight on another date is never
   offered as a choice. Resolves to that trip, null to ask without one, undefined if cancelled. */
function askFor(o){
  const mine=tripsOnDates(o,swapTrips().filter(t=>t.start>Date.now())), n=mine.length, c=cardDates(o), known=n>0||onRoster(o);
  const same=n===1&&mine[0].when===o.when&&mine[0].lines.join()===(o.lines||[]).join();   /* we are both on that flight */
  const late=n===1&&(mine[0].d1>c.d2||mine[0].d2<c.d1);   /* no day in common on the cards, but one lands after the other leaves */
  const say=same?"This trip is on your roster too: same flights, same dates. There is nothing to swap."
    :late?"You give this flight from your roster: one of the two lands after the other leaves, so you can't fly both."
    :n===1?"You give the flight on your roster on the same dates:"
    :n?`You have ${n} trips on your roster on the same dates. Tap the one you give, and agree on the rest in the chat after you match.`
    :known?"Your roster has no flight to give on these dates."
    :"These dates aren't on your roster in the app yet. Add them, and the flight you have on the same dates goes in exchange.";
  const text=(ic,t,more)=>`<span class="ic" aria-hidden="true">${ic}</span><span><b>${t}</b>${more.filter(Boolean).map(x=>`<small>${x}</small>`).join("")}</span>`;
  const opt=(go,...x)=>`<button type="button" class="swap-opt" data-swgo="${go}">${text(...x)}</button>`;
  const mineText=m=>text("✈️",esc((m.code||m.city)+" · "+m.when),[[m.kind,nightsTxt(m.nights)].filter(Boolean).join(" · "),...m.lines].map(esc));
  return new Promise(res=>{
    const w=document.createElement("div"); w.className="sw-pick";
    w.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swPickT"><h2 id="swPickT">Ask for ${esc(o.code||o.city)} · ${esc(o.when)}</h2>
      <p class="hint">${say}</p>
      <div class="sw-opts">${n===1?`<div class="swap-opt">${mineText(mine[0])}</div>`:mine.map((m,i)=>`<button type="button" class="swap-opt" data-swgo="${i}">${mineText(m)}</button>`).join("")}
      ${known?"":opt("roster","📅","Add my roster",["Upload the screenshots, then ask again"])}${n?"":opt("ask","💬","No trip, just ask",["Talk about the exchange after you match"])}</div>
      ${mine.every(upAs)?"":`<p class="hint">${n>1?"The one you give":"Your flight"} also goes on SwapSwipe, so other crew of your rank can ask for it. You can remove it under Requests.</p>`}
      ${n===1?`<button class="btn" type="button" data-swgo="0">${same?"Ask anyway":"Send request"}</button>`:""}
      <button class="btn ghost" type="button" data-swgo="">Cancel</button></div><div class="backdrop"></div>`;
    document.body.appendChild(w); const t0=Date.now();
    w.addEventListener("click",e=>{
      if(Date.now()-t0<500) return;   /* the second tap of a double tap on ✓ must not send a request nobody has read */
      const b=e.target.closest("[data-swgo]"), go=b?b.dataset.swgo:e.target.classList.contains("backdrop")?"":null; if(go===null) return;
      w.remove(); res(go==="ask"?null:mine[go]);   /* Cancel and Add my roster: undefined */
      if(go==="roster"){ showTab("today"); setTimeout(()=>el("myRoster").scrollIntoView({behavior:"smooth",block:"center"}),150); }
    });
  });
}

/* ---- private chat of a match ---- */
function openChat(id){
  const m=((S.inbox&&S.inbox.matches)||[]).find(x=>x.id===id); if(!m) return;
  closeChat();
  const w=document.createElement("div"); w.className="sw-chat"; w.id="swChat";
  w.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swChatT">
    <div class="sw-chathead">${avHTML(m.name,m.av)}<span><b id="swChatT">${esc(m.name)}</b><small>${esc((m.trip.code||m.trip.city)+" "+m.trip.when)}${m.give?" ⇄ "+esc((m.give.code||m.give.city)+" "+m.give.when):""}</small></span>
      <button class="btn ghost sm" type="button" data-swclose>Close</button></div>
    <div class="sw-msgs" id="swMsgs" aria-live="polite"><p class="hint">Loading…</p></div>
    <form class="sw-say" id="swSay"><input id="swSayT" maxlength="1000" placeholder="Write a message" autocomplete="off"><button class="btn" type="submit">Send</button></form>
    <p class="hint" style="font-size:.75rem;margin:0">Only the two of you see this chat. Agree the swap through your airline's official process.</p></div><div class="backdrop"></div>`;
  document.body.appendChild(w); pics(w);
  S.chat={id,last:0,msgs:[]};
  w.addEventListener("click",e=>{ if(e.target.closest("[data-swclose]")||e.target.classList.contains("backdrop")) closeChat(); });
  el("swSay").addEventListener("submit",async e=>{
    e.preventDefault(); const t=el("swSayT").value.trim(); if(!t) return;
    el("swSayT").value="";
    try{ await rpc("swap_say",{p_request:id,p_body:t}); await pull(); }catch(err){ toast(err.message); el("swSayT").value=t; }
  });
  pull(); S.poll=setInterval(()=>{ if(!document.hidden) pull(); },5000);
}
async function pull(){
  const c=S.chat; if(!c) return;
  if(c.busy){ c.again=true; return; } c.busy=true;
  try{
    const add=(await rpc("swap_chat",{p_request:c.id,p_after:c.last})||[]).filter(m=>m.id>c.last);
    if(S.chat!==c) return;
    if(add.length){ c.msgs.push(...add); c.last=add[add.length-1].id; }
    const box=el("swMsgs"); if(!box) return;
    box.innerHTML=c.msgs.length?c.msgs.map(m=>`<div class="sw-msg${m.me?" me":""}"><span>${esc(m.t)}</span><small>${new Date(m.at).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</small></div>`).join("")
      :`<p class="hint">It's a match. Say hello and agree which flights you swap.</p>`;
    if(add.length) box.scrollTop=box.scrollHeight;
  }catch(e){ const box=el("swMsgs"); if(box&&!c.msgs.length) box.innerHTML=`<p class="hint">${esc(e.message)}</p>`; }
  finally{ c.busy=false; if(c.again){ c.again=false; if(S.chat===c) pull(); } }
}
function closeChat(){ clearInterval(S.poll); S.chat=null; const w=el("swChat"); if(w) w.remove(); if(S.view==="matches"){ S.inbox=null; redraw(); } }

/* ---- a new swap request pops up over the Lounge: swipe right to accept, left to decline, or Later ---- */
const seenPop=id=>{ const a=lsGet("lay.swapPopSeen",[])||[]; if(!a.includes(id)){ a.push(id); lsSet("lay.swapPopSeen",a.slice(-200)); } };
async function popRequests(){
  if(S.pop||S.chat||document.hidden) return;
  const tab=el("tab-crew"); if(!tab||tab.hidden||typeof Crew==="undefined"||Crew.member!==true) return;
  let ib; try{ ib=await rpc("swap_inbox"); }catch(e){ return; }
  const seen=new Set(lsGet("lay.swapPopSeen",[])||[]), list=(ib.incoming||[]).filter(r=>!seen.has(r.id));
  if(!list.length||S.pop||tab.hidden) return;
  S.inbox=ib; S.pop={list}; drawPop();
}
/* someone said yes to a trip I asked for: say so, wherever in the app I am, and open the chat from there */
async function popMatch(){
  if(S.pop||S.chat||document.hidden||el("swMatch")||(el("login")&&!el("login").hidden)) return false;
  let ib; try{ ib=await rpc("swap_inbox"); }catch(e){ return false; }
  const seen=new Set(lsGet("lay.swapPopSeen",[])||[]), since=lsGet("lay.swapSeen",null), m=(ib.matches||[]).find(x=>!x.i_own&&!seen.has("m"+x.id)&&Date.parse(x.at)>(since?Date.parse(since):Date.now()-7*864e5));
  if(!m||S.pop||S.chat) return false;
  S.inbox=ib; seenPop("m"+m.id);
  const w=document.createElement("div"); w.id="swMatch"; w.className="sw-pick";
  w.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swMatchT"><h2 id="swMatchT">It's a match!</h2>
    <div class="sw-chathead">${avHTML(m.name,m.av)}<span><b>${esc(m.name)}</b><small>said yes to ${esc((m.trip.code||m.trip.city)+" · "+m.trip.when)}${m.give?"<br>You give "+esc((m.give.code||m.give.city)+" · "+m.give.when):""}</small></span></div>
    <button class="btn" type="button" data-swtalk="${m.id}">Open the chat</button>
    <button class="btn ghost" type="button" data-swtalk="">Later</button></div><div class="backdrop"></div>`;
  document.body.appendChild(w); pics(w);
  w.addEventListener("click",e=>{ const b=e.target.closest("[data-swtalk]"); if(!b&&!e.target.classList.contains("backdrop")) return; w.remove();
    if(b&&b.dataset.swtalk){ S.view="matches"; S.want=+b.dataset.swtalk; if(typeof closeProfile==="function") closeProfile(); showTab("swap"); } else toast("You'll find it on SwapSwipe, under Matches."); });
  return true;
}
function drawPop(){
  let w=el("swPop");
  if(!w){ w=document.createElement("div"); w.id="swPop"; w.className="sw-pop"; document.body.appendChild(w);
    w.addEventListener("click",e=>{ if(e.target.closest("[data-swlater]")||e.target.classList.contains("backdrop")){ S.pop.list.forEach(r=>seenPop(r.id)); closePop(); toast("It's waiting on SwapSwipe, under Requests."); } }); }
  const n=S.pop.list.length;
  w.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swPopT">
    <h2 id="swPopT">${n===1?"New swap request":n+" new swap requests"}</h2>
    <p class="hint">Swipe right to accept and match, left to decline.</p>
    ${reqStack(S.pop.list)}
    <button class="btn ghost" type="button" data-swlater>Later</button></div><div class="backdrop"></div>`;
  bindDrag(w); pics(w); dress(w);
}
function closePop(){ const w=el("swPop"); if(w) w.remove(); S.pop=null; }

/* ---- what's waiting: requests to answer and new messages, as a number on the SwapSwipe tab ---- */
function seenMatches(){ if(S.view==="matches"){ lsSet("lay.swapSeen",new Date().toISOString()); badge(); } }
async function badge(){
  if(typeof DB==="undefined"||!DB.cloud) return;
  try{
    const n=+await rpc("swap_badge",{p_seen:lsGet("lay.swapSeen",null)})||0;
    const d=el("swapTabN"), more=n>S.n; S.n=n; d.hidden=!n; d.textContent=n>9?"9+":n;
    if(n) d.parentNode.setAttribute("aria-label","SwapSwipe, "+n+" waiting"); else d.parentNode.removeAttribute("aria-label");
    if(more&&shown()&&S.inbox&&!S.busy&&!S.chat){ S.inbox=null; render(); }   /* something new arrived while the tab is open */
    if(n&&!await popMatch()) popRequests();
  }catch(e){}
}
/* My trips on SwapSwipe follow my roster: one that isn't on it any more (swapped, moved to another day, a new roster read) comes off.
   Only for months the roster covers, and only once the flight times are known, because those can still move a trip: a flight without
   known times only holds back the trips around it. */
let tidyT=null;
async function tidy(){
  if(typeof DB==="undefined"||!DB.cloud||Crew.member===false||!navigator.onLine) return;
  const R=window.RosterCheck, ds=R&&R.result?R.result.duties:[]; if(!ds.length) return;
  const guess=ds.filter(d=>d.kind==="FLY"&&d.release>Date.now()&&(d.estimated||[]).some(f=>/Utc$/.test(f)));
  if((guess.length&&(tidy.n=(tidy.n||0)+1)<=4)||(typeof lookupBusy!=="undefined"&&lookupBusy)){ clearTimeout(tidyT); tidyT=setTimeout(tidy,15000); return; }
  try{
    const trips=swapTrips(), gone=(await rpc("swap_my_offers")||[]).filter(o=>onRoster(o)&&!trips.some(t=>t.when===o.when&&t.code===(o.code||""))&&!guess.some(d=>Math.abs(d.release-Date.parse(o.ends))<4*864e5));
    for(const o of gone) await rpc("swap_offer_remove",{p_id:o.id});
    if(!gone.length) return;
    toast(gone.length===1?`${gone[0].code||gone[0].city}, ${gone[0].when}, isn't on your roster any more, so it's off SwapSwipe.`:gone.length+" trips aren't on your roster any more, so they're off SwapSwipe.");
    S.mine=S.inbox=null; redraw();
  }catch(e){}
}
addEventListener("lay-roster",()=>{ clearTimeout(tidyT); tidy.n=0; tidyT=setTimeout(tidy,6000); });

document.addEventListener("click",async e=>{
  const v=e.target.closest("[data-swview]"); if(v){ S.view=v.dataset.swview; if(S.view!=="swipe") S.inbox=null; render(); return; }
  if(e.target.closest("[data-swapgo]")){ openSwap(); return; }
  const d=e.target.closest("[data-swdo]"); if(d){ const c=d.closest(".sw-body").querySelector(".sw-card.top"); if(c) decide(c,d.dataset.swdo==="right"); return; }
  if(e.target.closest("[data-swretry]")){ S.deck=S.inbox=S.mine=null; openTab(); return; }
  const q=e.target.closest("[data-swreqdo]"); if(q){ const c=q.closest(".sheet,.sw-body").querySelector(".sw-card.top[data-swreq]"); if(c) answer(c,q.dataset.swreqdo==="1"); return; }
  const r=e.target.closest("[data-swdecide]");
  if(r){ const card=r.closest("[data-swreq]"), id=+card.dataset.swreq, yes=r.dataset.swdecide==="1";
    card.querySelectorAll("button").forEach(b=>b.disabled=true);
    try{ await rpc("swap_decide",{p_request:id,p_accept:yes}); S.inbox=null;
      if(yes){ toast("It's a match! You can talk it through now."); S.view="matches"; await render(); openChat(id); }
      else { toast("Declined."); render(); }
      badge();
    }catch(err){ toast(err.message); card.querySelectorAll("button").forEach(b=>b.disabled=false); }
    return; }
  const rm=e.target.closest("[data-swremove]");
  if(rm){ rm.disabled=true; try{ await rpc("swap_offer_remove",{p_id:+rm.dataset.swremove}); S.mine=null; toast("Trip removed from SwapSwipe."); redraw(); }catch(err){ toast(err.message); rm.disabled=false; } return; }
  const ch=e.target.closest("[data-swchat]"); if(ch){ openChat(+ch.dataset.swchat); return; }
  const all=e.target.closest(".sw-more"); if(all){ all.closest(".sw-card").classList.add("open"); all.remove(); return; }
  const mc=e.target.closest(".sw-mini"); if(mc&&!e.target.closest("a")) paint(mc,1);
});
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&S.chat) closeChat(); });
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) badge(); });
setTimeout(badge,2500); setInterval(()=>{ if(!document.hidden) badge(); },120000);

function histHTML(list){
  const st={accepted:["Accepted","ok"],declined:["Declined","no"],pending:["Waiting","wait"],closed:["No longer possible","no"]};
  const tr=o=>o?`<b>${esc(o.code||o.city)}</b> ${esc(o.when)}`:"";
  return list.length?list.map(h=>{ const [lab,c]=st[h.status]||[h.status,"wait"];
    return `<div class="sw-hrow"><div class="sw-hhead"><span class="sw-pill ${c}">${lab}</span><small>${new Date(h.at).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</small></div>
      <p>${h.dir==="out"?`You asked for ${tr(h.trip)}${h.give?`, giving ${tr(h.give)}`:""}`:`A crew member asked for your ${tr(h.trip)}${h.give?`, giving ${tr(h.give)}`:""}`}</p>
      ${h.name?`<small class="hint">Matched with ${esc(h.name)}</small>`:""}</div>`; }).join("")
    :`<p class="hint">No swaps yet. When you ask for a trip, or someone asks for yours, it stays here with what happened.</p>`;
}
/* your profile, Swaps section: the trips you offer and your swap history */
async function mine(box){
  box.innerHTML=`<p class="hint">Loading…</p>`;
  try{
    const [offers,hist]=await Promise.all([rpc("swap_my_offers"),rpc("swap_history")]); S.mine=offers||[];
    box.innerHTML=`<div class="card"><h3 class="sw-h3">Trips you offer</h3>${S.mine.length?mineRow():`<p class="hint">You don't offer any trips right now.</p>`}
        <button class="btn ghost" type="button" data-swapopen style="justify-self:start">Open SwapSwipe</button></div>
      <div class="card"><h3 class="sw-h3">Swap history</h3><div class="sw-hist">${histHTML(hist||[])}</div></div>`;
    pics(box); dress(box);
  }catch(e){ box.innerHTML=`<div class="card"><p class="hint">${esc(e.message)}</p></div>`; }
}
document.addEventListener("click",e=>{
  if(e.target.closest("[data-swapopen]")){ closeProfile(); showTab("swap"); }
  const rm=e.target.closest("#profSwaps [data-swremove]"); if(rm) setTimeout(()=>mine(el("profSwaps")),600);
});
window.SwapSwipe={open:openTab,badge,mine,
  async up(){ try{ return S.mine=await rpc("swap_my_offers")||[]; }catch(e){ return S.mine||[]; } },   /* my trips that are on offer now */
  ranked(){ S.deck=null; },   /* the rank changed: other crew's trips are loaded again */
  async moved(){   /* another airline: my trips are taken off */
    S.deck=null; if(!DB.cloud) return; let n=0;
    try{ for(const o of await rpc("swap_my_offers")||[]){ await rpc("swap_offer_remove",{p_id:o.id}); n++; } }catch(e){}
    S.mine=S.inbox=null; redraw();
    if(n) setTimeout(()=>toast(n===1?"Your trip is off SwapSwipe: it was on offer to crew of your old airline.":n+" trips are off SwapSwipe: they were on offer to crew of your old airline."),6200); },   /* after the message about the airline itself */
  /* called after trips were offered from the swap sheet */
  offered(){ S.mine=null; S.view="requests"; }};
})();
