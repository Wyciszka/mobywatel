/* ---------- Panel pokazu po prawej stronie telefonu ----------
   Krok 1: wybór osoby testowej (przeładowuje aplikację z ?osoba=…).
   Krok 2: plansza z modyfikacjami względem oryginału (lista w zmiany.js). */
(function(){
 const KEY='mobPanelKrok';
 const get=()=>{try{return sessionStorage.getItem(KEY)}catch(e){return null}};
 const set=v=>{try{v?sessionStorage.setItem(KEY,v):sessionStorage.removeItem(KEY)}catch(e){}};
 const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

 const panel=document.createElement('aside');panel.className='spanel';panel.setAttribute('aria-label','Panel pokazu');panel.dataset.t='0';
 document.body.append(panel);document.body.classList.add('z-panelem');

 function krokOsoby(){
  panel.innerHTML=`<div class="sp-step">Krok 1 z 2</div><h1>Wybierz osobę testową</h1>
   <p class="sp-sub">Aplikacja pokaże dokumenty, sprawy i podpowiedzi tej osoby. Wszystkie dane są fikcyjne.</p>
   <div class="sp-people">${Object.values(OSOBY).map(o=>`
    <button data-o="${o.id}" class="${o.id===OS.id&&get()?'on':''}">
     <span class="sp-av" style="background-image:url(assets/foto-${o.id}.svg)"></span>
     <span class="sp-tx"><b>${E(o.imie)} ${E(o.nazwisko)}</b><small>${E(o.opis)}</small>
      <em>${o.docs.length} dokumenty · ${o.tiles.length} sprawy do załatwienia</em></span>
     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 6 6 6-6 6"/></svg>
    </button>`).join('')}</div>`;
  panel.querySelectorAll('.sp-people button').forEach(b=>b.onclick=()=>{
   set('zmiany');
   if(b.dataset.o===OS.id)krokZmiany();else zmienOsobe(b.dataset.o);   // inna osoba: aplikacja przeładuje się z nowymi danymi
  });
 }

 function krokZmiany(){
  const Z=window.ZMIANY||[];
  panel.innerHTML=`<div class="sp-step sp-row"><span>Krok 2 z 2</span><button class="sp-change" id="spZmien">‹ Zmień osobę</button></div>
   <div class="sp-who"><span class="sp-av" style="background-image:url(assets/foto-${OS.id}.svg)"></span>
    <span class="sp-tx"><b>${E(OS.imie)} ${E(OS.nazwisko)}</b><small>${E(OS.opis)}</small></span></div>
   <h1>Modyfikacje względem oryginału</h1>
   <p class="sp-sub">Bazą jest projekt <b>mobywatel-ai</b> (licencja MIT). Poniżej nowe funkcje dodane w tej wersji.</p>
   <ol class="sp-changes">${Z.map(z=>`
    <li>
     <b>${E(z.tytul)}</b><p>${E(z.opis)}</p>
     ${(z.korzysci||[]).length?`<h4 class="sp-h">Co daje</h4><ul class="sp-pts">${z.korzysci.map(p=>`<li>${E(p)}</li>`).join('')}</ul>`:''}
     ${(z.test||[]).length?`<h4 class="sp-h">Jak przetestować</h4><ol class="sp-pts sp-test">${z.test.map(p=>`<li>${E(p)}</li>`).join('')}</ol>`:''}
     ${(z.zrodla||[]).length?`<details><summary>Źródła danych (${z.zrodla.length})</summary><ul>${z.zrodla.map(([n,u])=>`<li>${E(n)}<br><span>${E(u)}</span></li>`).join('')}</ul></details>`:''}
    </li>`).join('')}</ol>`;
  panel.querySelector('#spZmien').onclick=()=>{set(null);krokOsoby()};
 }

 /* reset symulacji: czyści głosy próbne w budżecie obywatelskim (wszystkich osób) i losuje nowy zestaw symulowanych zagrożeń.
    Prawdziwe dane (IMGW, GIOŚ, Wody Polskie) i schrony się nie zmieniają. */
 const reset=document.createElement('button');reset.className='sp-reset';reset.type='button';
 reset.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v3.8h3.8"/></svg><span><b>Zresetuj symulację</b><small>Nowe zagrożenia na mapie, głosowanie od nowa</small></span>';
 reset.onclick=()=>{
  if(!confirm('Zresetować symulację?\n\n• głosy próbne w budżecie obywatelskim zostaną usunięte (dla wszystkich osób),\n• pojawi się nowy, losowy zestaw symulowanych zagrożeń.\n\nSchrony i prawdziwe dane zostają bez zmian. Pokaz wróci do wyboru osoby.'))return;
  try{
   Object.keys(localStorage).filter(k=>k.startsWith('mobBO-proba-')).forEach(k=>localStorage.removeItem(k));
   let z;do{z=String(Math.floor(Math.random()*1e9))}while(z===localStorage.getItem('mobSymZiarno'));
   localStorage.setItem('mobSymZiarno',z);
   localStorage.removeItem('mobAlertySym');   // symulowane zdarzenia znów włączone
  }catch(e){}
  set(null);   // po resecie pokaz zaczyna się od kroku 1 (wybór osoby)
  location.reload();
 };
 /* informacja prawna: co nie jest objęte licencją MIT */
 const prawne=()=>{const d=document.createElement('details');d.className='sp-prawne';d.innerHTML=`<summary>Informacje prawne</summary>
  <p>Prototyp nie jest usługą administracji publicznej ani oficjalną aplikacją mObywatel. Osoby i dokumenty są fikcyjne.</p>
  <p>Kod: projekt mobywatel-ai, licencja MIT, © 2026 Janusz Cieszyński. Licencja MIT nie obejmuje:</p>
  <ul><li>godła Rzeczypospolitej Polskiej, nazwy, logo i oznaczeń mObywatela ani wyglądu dokumentów, użytych wyłącznie w celach pokazowych,</li>
  <li>danych budżetów obywatelskich i ostrzeżeń, które należą do ich wydawców (źródła przy opisach funkcji).</li></ul>`;return d};
 const _osoby=krokOsoby,_zmiany=krokZmiany;
 krokOsoby=function(){_osoby();panel.append(prawne())};   // reset tylko w kroku 2
 krokZmiany=function(){_zmiany();panel.querySelector('.sp-who').after(reset);panel.append(prawne())};

 if(get()==='zmiany')krokZmiany();else krokOsoby();
})();
