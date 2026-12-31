/* Swipe swaps, in the Swap lounge.
   Crew offer trips from their roster (the swap sheet). Other crew of the same airline swipe through them:
   right = ask for the trip (optionally giving one of their own in exchange), left = skip.
   The owner gets the request and accepts or declines it. Accepted = a match, with a private chat for the two.
   Data and access rules live in the database (swap_offers, swap_requests, swap_messages and the swap_* functions). */
(()=>{
"use strict";
const S={view:"swipe",deck:null,inbox:null,mine:null,busy:false,chat:null,poll:0};
const el=id=>document.getElementById(id);
const airline=()=>myAirline()[0];
/* profile pictures are stored files: loadImgs() fetches them, like in the crew feed */
const avHTML=(name,av)=>`<span class="sw-av">${pav(name||"Crew",av)}</span>`;   /* same round picture as the feed: the letter shows until the photo has loaded */
const nightsTxt=n=>n>0?(n===1?"1 night":n+" nights"):"";

function tripHTML(o,cls){
  if(!o) return "";
  const meta=[o.kind,nightsTxt(o.nights)].filter(Boolean).join(" · ");
  return `<div class="sw-trip ${cls||""}">
    <div class="sw-city"><b>${esc(o.code||o.city)}</b>${o.code?`<span>${esc(o.city)}</span>`:""}</div>
    <div class="sw-when">${esc(o.when)}</div>
    ${meta?`<div class="sw-kind">${esc(meta)}</div>`:""}
    ${(o.lines||[]).length?`<ul class="sw-legs">${o.lines.map(l=>`<li>${esc(l)}</li>`).join("")}</ul>`:""}
    ${o.note?`<p class="sw-note"><b>Looking for</b> ${esc(o.note)}</p>`:""}
  </div>`;
}

async function load(force){
  const jobs=[];
  if(force||!S.deck) jobs.push(rpc("swap_deck",{p_airline:airline()}).then(d=>S.deck=d||[]));
  if(force||!S.inbox) jobs.push(rpc("swap_inbox").then(d=>S.inbox=d||{incoming:[],sent:[],matches:[]}));
  if(force||!S.mine) jobs.push(rpc("swap_my_offers").then(d=>S.mine=d||[]));
  await Promise.all(jobs);
}

function frame(body){
  const inc=S.inbox?S.inbox.incoming.length:0, mat=S.inbox?S.inbox.matches.length:0;
  const tab=(v,t,n)=>`<button type="button" data-swview="${v}" aria-selected="${S.view===v}">${t}${n?` <span class="sw-n">${n}</span>`:""}</button>`;
  return `<div class="sw">
    <div class="dealbar"><span class="hint"><b>Swap lounge</b> · ${esc(swapName())}</span>
      <span class="row"><button class="btn ghost" type="button" data-backall>Back to feed</button><button class="btn" type="button" data-swapgo>Offer my trips</button></span></div>
    <div class="seg sw-tabs" role="tablist" aria-label="Swap lounge">${tab("swipe","Swipe")}${tab("requests","Requests",inc)}${tab("matches","Matches",mat)}</div>
    <div class="sw-body">${body}</div>
  </div>`;
}

function swipeBody(){
  const d=S.deck||[];
  if(!d.length) return `<div class="card sw-empty"><h2>No trips to swipe right now</h2>
    <p class="hint">When other ${esc(myAirline()[1])} crew offer trips, they show up here as cards to swipe.${(S.mine||[]).length?" Your own trips look like this to them:":" Offer yours so they can find them."}</p>
    ${(S.mine||[]).length?mineRow():`<button class="btn" type="button" data-swapgo style="justify-self:start">Offer my trips</button>`}</div>`;
  const cards=d.slice(0,3).map((o,i)=>`<article class="sw-card${i===0?" top":""}" data-swcard="${o.id}" style="--i:${i}">
      <p class="sw-tag">Trip to swap${o.base?" · "+esc(o.base)+" base":""}</p>
      ${tripHTML(o)}
      <span class="sw-stamp yes" aria-hidden="true">WANT IT</span><span class="sw-stamp no" aria-hidden="true">SKIP</span>
    </article>`).reverse().join("");
  return `<div class="sw-stack">${cards}</div>
    <div class="sw-btns"><button type="button" class="sw-b no" data-swdo="left" aria-label="Skip this trip">✕</button>
      <span class="hint">${d.length} ${d.length===1?"trip":"trips"} · swipe right if you want it</span>
      <button type="button" class="sw-b yes" data-swdo="right" aria-label="Ask for this trip">✓</button></div>`;
}

function mineRow(){
  const mine=S.mine||[];
  return `<div class="sw-row">${mine.map(o=>`<article class="sw-card sw-mini">
      <p class="sw-tag">Your trip, as crew see it</p>
      ${tripHTML(o,"small")}
      <button class="btn ghost sm" type="button" data-swremove="${o.id}" style="justify-self:start">Remove</button>
    </article>`).join("")}</div>`;
}
function reqStack(inc){
  return `<div class="sw-stack">${inc.slice(0,3).map((r,i)=>`<article class="sw-card${i===0?" top":""}" data-swreq="${r.id}" style="--i:${i}">
        <p class="sw-tag">A crew member wants your ${esc(r.mine.code||r.mine.city)} trip</p>
        ${r.give?`<p class="label sw-gives">Gives you</p>${tripHTML(r.give)}`:`<p class="sw-gives label">No trip offered in exchange</p><p class="hint">You can talk about it after you accept.</p>`}
        <p class="label sw-gives">For your</p><div class="sw-for"><b>${esc(r.mine.code||r.mine.city)}</b> ${esc(r.mine.when)}</div>
        <span class="sw-stamp yes" aria-hidden="true">ACCEPT</span><span class="sw-stamp no" aria-hidden="true">DECLINE</span>
      </article>`).reverse().join("")}</div>
    <div class="sw-btns"><button type="button" class="sw-b no" data-swreqdo="0" aria-label="Decline this request">✕</button>
      <span class="hint">${inc.length} ${inc.length===1?"request":"requests"} · swipe right to accept</span>
      <button type="button" class="sw-b yes" data-swreqdo="1" aria-label="Accept this request">✓</button></div>`;
}
function requestsBody(){
  const ib=S.inbox||{incoming:[],sent:[]}, mine=S.mine||[];
  const inc=ib.incoming;
  const stack=inc.length?reqStack(inc)
    :`<div class="card"><p class="hint">No requests yet. When someone swipes right on one of your trips, it shows here as a card: swipe right to accept, left to decline.</p></div>`;
  const sent=ib.sent.length?`<div class="card"><h3 class="sw-h3">You asked for</h3><ul class="list sw-list">${ib.sent.map(s=>`<li><span><b>${esc(s.trip.code||s.trip.city)}</b> ${esc(s.trip.when)}</span><span class="sw-st ${s.status}">${s.status==="declined"?"Declined":"Waiting"}</span></li>`).join("")}</ul></div>`:"";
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

async function render(box){
  box=box||el("crewFeed"); if(!box) return;
  const draw=()=>{ box.innerHTML=frame(S.view==="swipe"?swipeBody():S.view==="requests"?requestsBody():matchesBody()); bindDrag(box); pics(box); };
  if(S.deck&&S.inbox) draw(); else box.innerHTML=frame(`<div class="card"><p class="hint">Loading the swap lounge…</p></div>`);
  try{ await load(false); draw(); seenMatches(); }
  catch(e){ box.innerHTML=frame(`<div class="card"><p class="hint">${esc(e.message)}</p><button class="btn ghost" type="button" data-swretry style="justify-self:start">Try again</button></div>`); }
}
const pics=el=>{ try{ if(typeof loadImgs==="function") loadImgs(el); }catch(e){} };
const redraw=()=>{ if(typeof Crew!=="undefined"&&Crew.scope==="swaps") render(); };

/* ---- swiping: drag the top card, or the ✕ / ✓ buttons ---- */
function bindDrag(box){
  const c=box.querySelector(".sw-card.top"); if(!c) return;
  let x0=0,y0=0,dx=0,down=false;
  c.addEventListener("pointerdown",e=>{ if(e.button) return; down=true; x0=e.clientX; y0=e.clientY; dx=0; c.setPointerCapture(e.pointerId); c.classList.add("drag"); });
  c.addEventListener("pointermove",e=>{ if(!down) return; dx=e.clientX-x0; const dy=e.clientY-y0;
    c.style.transform=`translate(${dx}px,${dy*.3}px) rotate(${dx/18}deg)`; c.style.setProperty("--yes",Math.max(0,Math.min(1,dx/110))); c.style.setProperty("--no",Math.max(0,Math.min(1,-dx/110))); });
  const end=()=>{ if(!down) return; down=false; c.classList.remove("drag");
    if(Math.abs(dx)>110) (c.dataset.swreq?answer(c,dx>0):decide(c,dx>0));
    else { c.style.transform=""; c.style.setProperty("--yes",0); c.style.setProperty("--no",0); } };
  c.addEventListener("pointerup",end); c.addEventListener("pointercancel",end);
}
async function decide(card,right){
  if(S.busy) return;
  const id=+card.dataset.swcard, o=(S.deck||[]).find(x=>x.id===id); if(!o) return;
  let give=null;
  if(right&&(S.mine||[]).length){ give=await pickGive(o); if(give===undefined){ card.style.transform=""; card.style.setProperty("--yes",0); return; } }
  card.style.transform=`translate(${right?600:-600}px,40px) rotate(${right?25:-25}deg)`; card.style.opacity="0";
  S.busy=true;
  try{
    await rpc("swap_swipe",{p_offer:id,p_right:right,p_give:give});
    S.deck=S.deck.filter(x=>x.id!==id);
    if(right){ toast("Request sent. If the crew member accepts, it's a match and you'll see it in Matches."); S.inbox=null; }
  }catch(e){ toast(e.message); }
  finally{ S.busy=false; setTimeout(()=>render(),right||!give?220:0); }
}
async function answer(card,yes){
  if(S.busy) return; S.busy=true;
  const id=+card.dataset.swreq;
  card.style.transform=`translate(${yes?600:-600}px,40px) rotate(${yes?25:-25}deg)`; card.style.opacity="0";
  try{ await rpc("swap_decide",{p_request:id,p_accept:yes}); S.inbox=null; seenPop(id);
    if(S.pop){ S.pop.list=S.pop.list.filter(r=>r.id!==id); S.busy=false;
      if(yes){ closePop(); toast("It's a match! You can talk it through now."); S.view="matches"; crewScopeTo("swaps"); setTimeout(()=>openChat(id),700); }
      else { toast("Declined."); S.pop.list.length?drawPop():closePop(); }
      badge(); return; }
    if(yes){ toast("It's a match! You can talk it through now."); S.view="matches"; S.busy=false; await render(); openChat(id); }
    else { toast("Declined."); S.busy=false; render(); }
    badge();
  }catch(err){ S.busy=false; toast(err.message); card.style.transform=""; card.style.opacity=""; }
}
/* after a right swipe: which of my offered trips do I give in exchange? (resolves to an id, null for none, undefined if cancelled) */
function pickGive(o){
  return new Promise(res=>{
    const w=document.createElement("div"); w.className="sw-pick";
    w.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swPickT"><h2 id="swPickT">Ask for ${esc(o.code||o.city)} · ${esc(o.when)}</h2>
      <p class="hint">Which of your trips do you give in exchange?</p>
      <div class="sw-opts">${S.mine.map(m=>`<button type="button" class="swap-opt" data-give="${m.id}"><span class="ic" aria-hidden="true">✈️</span><span><b>${esc(m.code||m.city)} · ${esc(m.when)}</b><small>${esc([m.kind,nightsTxt(m.nights)].filter(Boolean).join(" · "))}</small></span></button>`).join("")}
      <button type="button" class="swap-opt" data-give=""><span class="ic" aria-hidden="true">💬</span><span><b>No trip, just ask</b><small>Talk about the exchange after you match</small></span></button></div>
      <button class="btn ghost" type="button" data-cancel>Cancel</button></div><div class="backdrop"></div>`;
    document.body.appendChild(w);
    w.addEventListener("click",e=>{
      const b=e.target.closest("[data-give]"); const done=v=>{ w.remove(); res(v); };
      if(b) return done(b.dataset.give?+b.dataset.give:null);
      if(e.target.closest("[data-cancel]")||e.target.classList.contains("backdrop")) done(undefined);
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
  try{
    const add=await rpc("swap_chat",{p_request:c.id,p_after:c.last})||[];
    if(S.chat!==c) return;
    if(add.length){ c.msgs.push(...add); c.last=add[add.length-1].id; }
    const box=el("swMsgs"); if(!box) return;
    box.innerHTML=c.msgs.length?c.msgs.map(m=>`<div class="sw-msg${m.me?" me":""}"><span>${esc(m.t)}</span><small>${new Date(m.at).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</small></div>`).join("")
      :`<p class="hint">It's a match. Say hello and agree which flights you swap.</p>`;
    if(add.length) box.scrollTop=box.scrollHeight;
  }catch(e){ const box=el("swMsgs"); if(box&&!c.msgs.length) box.innerHTML=`<p class="hint">${esc(e.message)}</p>`; }
}
function closeChat(){ clearInterval(S.poll); S.chat=null; const w=el("swChat"); if(w) w.remove(); if(S.view==="matches"){ S.inbox=null; redraw(); } }

/* ---- a new swap request pops up over the crew feed: swipe right to accept, left to decline, or Later ---- */
const seenPop=id=>{ const a=lsGet("lay.swapPopSeen",[])||[]; if(!a.includes(id)){ a.push(id); lsSet("lay.swapPopSeen",a.slice(-200)); } };
async function popRequests(){
  if(S.pop||S.chat||document.hidden) return;
  const tab=el("tab-crew"); if(!tab||tab.hidden||typeof Crew==="undefined"||Crew.scope==="swaps"||Crew.member!==true) return;
  let ib; try{ ib=await rpc("swap_inbox"); }catch(e){ return; }
  const seen=new Set(lsGet("lay.swapPopSeen",[])||[]), list=(ib.incoming||[]).filter(r=>!seen.has(r.id));
  if(!list.length||S.pop||tab.hidden||Crew.scope==="swaps") return;
  S.inbox=ib; S.pop={list}; drawPop();
}
function drawPop(){
  let w=el("swPop");
  if(!w){ w=document.createElement("div"); w.id="swPop"; w.className="sw-pop"; document.body.appendChild(w);
    w.addEventListener("click",e=>{ if(e.target.closest("[data-swlater]")||e.target.classList.contains("backdrop")){ S.pop.list.forEach(r=>seenPop(r.id)); closePop(); toast("It's waiting in the Swap lounge, under Requests."); } }); }
  const n=S.pop.list.length;
  w.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swPopT">
    <h2 id="swPopT">${n===1?"New swap request":n+" new swap requests"}</h2>
    <p class="hint">Swipe right to accept and match, left to decline.</p>
    ${reqStack(S.pop.list)}
    <button class="btn ghost" type="button" data-swlater>Later</button></div><div class="backdrop"></div>`;
  bindDrag(w); pics(w);
}
function closePop(){ const w=el("swPop"); if(w) w.remove(); S.pop=null; }

/* ---- what's waiting: requests to answer and new messages, as a number on the Swap lounge circle ---- */
function seenMatches(){ if(S.view==="matches") lsSet("lay.swapSeen",new Date().toISOString()); }
async function badge(){
  if(typeof DB==="undefined"||!DB.cloud) return;
  try{
    const n=+await rpc("swap_badge",{p_seen:lsGet("lay.swapSeen",null)})||0;
    document.querySelectorAll(".swapstory .ring").forEach(r=>{ let b=r.querySelector(".sw-dot"); if(!n){ if(b) b.remove(); return; }
      if(!b){ b=document.createElement("span"); b.className="sw-dot"; r.appendChild(b); } b.textContent=n>9?"9+":n; });
    if(n) popRequests();
  }catch(e){}
}

document.addEventListener("click",async e=>{
  const v=e.target.closest("[data-swview]"); if(v){ S.view=v.dataset.swview; if(S.view!=="swipe") S.inbox=null; render(); return; }
  const d=e.target.closest("[data-swdo]"); if(d){ const c=document.querySelector(".sw-card.top"); if(c) decide(c,d.dataset.swdo==="right"); return; }
  if(e.target.closest("[data-swretry]")){ S.deck=S.inbox=S.mine=null; render(); return; }
  const q=e.target.closest("[data-swreqdo]"); if(q){ const c=document.querySelector(".sw-card.top[data-swreq]"); if(c) answer(c,q.dataset.swreqdo==="1"); return; }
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
  if(rm){ rm.disabled=true; try{ await rpc("swap_offer_remove",{p_id:+rm.dataset.swremove}); S.mine=null; toast("Trip removed from the swap lounge."); redraw(); }catch(err){ toast(err.message); rm.disabled=false; } return; }
  const ch=e.target.closest("[data-swchat]"); if(ch){ openChat(+ch.dataset.swchat); return; }
});
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&S.chat) closeChat(); });
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) badge(); });
setTimeout(badge,2500); setInterval(()=>{ if(!document.hidden) badge(); },120000);

function histHTML(list){
  const st={accepted:["Accepted","ok"],declined:["Declined","no"],pending:["Waiting","wait"]};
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
        <button class="btn ghost" type="button" data-swaplounge style="justify-self:start">Open the Swap lounge</button></div>
      <div class="card"><h3 class="sw-h3">Swap history</h3><div class="sw-hist">${histHTML(hist||[])}</div></div>`;
    pics(box);
  }catch(e){ box.innerHTML=`<div class="card"><p class="hint">${esc(e.message)}</p></div>`; }
}
document.addEventListener("click",e=>{
  if(e.target.closest("[data-swaplounge]")){ if(typeof closeProfile==="function") closeProfile(); showTab("crew"); crewScopeTo("swaps"); }
  const rm=e.target.closest("#profSwaps [data-swremove]"); if(rm) setTimeout(()=>mine(el("profSwaps")),600);
});
window.SwapSwipe={render,badge,mine,
  /* called after trips were offered from the swap sheet */
  offered(){ S.mine=null; S.view="requests"; },
  reset(){ S.deck=S.inbox=S.mine=null; }};
})();
