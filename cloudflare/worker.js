/* Wersja internetowa prototypu na darmowym planie Cloudflare (Workers + Static Assets + Durable Objects).
   Worker dostaje każde zapytanie (run_worker_first: true), sprawdza opcjonalne hasło i obsługuje:
     /aplikacja, /v2                 adresy aplikacji (/komputer to plik komputer.html)
     /api/health                     tryb skryptowy (asystent AI i mowa wyłączone)
     /api/i18n.js, /api/i18n, /api/i18n/brak   słowniki interfejsu (mockup/i18n/*.json)
     /api/alerty                     ostrzeżenia w okolicy: IMGW-PIB, GIOŚ, Wody Polskie + symulacje (port serwer/alerty.py)
     /api/znak/*                     znak mObywatela (stan w Durable Object „Znak”)
   Pozostałe adresy (HTML, JS, CSS, grafiki z mockup/) przekazuje do zasobów statycznych (env.ASSETS).
   Opcjonalny sekret DOSTEP_HASLO: hasło do całej strony (HTTP Basic, użytkownik dowolny). */
import { DurableObject } from "cloudflare:workers";

const JEZYKI = ["en", "de", "fr", "es", "it", "pt", "nl", "cs", "sk", "sl", "hu", "ro", "el", "sv", "uk"];
const JSONH = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: JSONH });

/* ---------------- hasło do strony (opcjonalne) ---------------- */
function wymagajHasla(request, env) {
  if (!env.DOSTEP_HASLO) return null;
  const h = request.headers.get("Authorization") || "";
  if (h.startsWith("Basic ")) {
    try { if (atob(h.slice(6)).split(/:(.*)/s)[1] === env.DOSTEP_HASLO) return null; } catch (e) { /* zły nagłówek */ }
  }
  return new Response("Wymagane hasło", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="mObywatel prototyp", charset="UTF-8"' } });
}

/* ---------------- słowniki interfejsu ---------------- */
const SLOWNIKI = new Map();
async function slownik(env, url, lang) {
  if (!JEZYKI.includes(lang)) return {};
  if (!SLOWNIKI.has(lang)) {
    const r = await env.ASSETS.fetch(new URL("/i18n/" + lang + ".json", url));
    SLOWNIKI.set(lang, r.ok ? await r.json() : {});
  }
  return SLOWNIKI.get(lang);
}
const doTlumaczenia = (s) => !!(s && s.trim() && (/\b(OC|PESEL|ZUS|KDR|UFG)\b/.test(s) || (/\p{L}/u.test(s) && /[a-ząćęłńóśźż]/.test(s))));

/* ---------------- ostrzeżenia w okolicy (port serwer/alerty.py) ---------------- */
const MIEJSCA = {
  alicja: { miasto: "Warszawa", powiat: "m. st. Warszawa", teryt: "1465", woj: "mazowieckie", lat: 52.2297, lon: 21.0122 },
  andrzej:    { miasto: "Kraków",   powiat: "m. Kraków",       teryt: "1261", woj: "małopolskie", lat: 50.0614, lon: 19.9366 },
  dorota:   { miasto: "Lublin",   powiat: "m. Lublin",       teryt: "0663", woj: "lubelskie",   lat: 51.2348, lon: 22.5225 },
  kamil:   { miasto: "Gdańsk",   powiat: "m. Gdańsk",       teryt: "2261", woj: "pomorskie",   lat: 54.4065, lon: 18.6050 },
};
const URL_ = {
  meteo: "https://danepubliczne.imgw.pl/api/data/warningsmeteo",
  hydroW: "https://danepubliczne.imgw.pl/api/data/warningshydro",
  hydro: "https://danepubliczne.imgw.pl/api/data/hydro",
  gstacje: "https://api.gios.gov.pl/pjp-api/v1/rest/station/findAll?size=500",
  gindeks: (id) => "https://api.gios.gov.pl/pjp-api/v1/rest/aqindex/getIndex/" + id,
  isok: "https://wody.isok.gov.pl/wss/INSPIRE/INSPIRE_NZ_HY_MZPMRP_WMS",
};
const PROMIEN_HYDRO = 25, PROMIEN_POWIETRZE = 12;
const UA = { "User-Agent": "mobywatel-demo/1.0 (prototyp)", "Accept": "*/*" };   // GIOŚ odrzuca Accept: application/json (406)
const PAMIEC = new Map();

async function pobierz(url, ttl, tekst = false) {
  const c = PAMIEC.get(url), now = Date.now();
  if (c && now - c.t < ttl * 1000) return c.d;
  try {
    const r = await fetch(url, { headers: UA, cf: { cacheTtl: ttl, cacheEverything: true } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const d = tekst ? await r.text() : await r.json();
    PAMIEC.set(url, { t: now, d });
    return d;
  } catch (e) {
    if (c) return c.d;
    throw e;
  }
}
const km = (a, b, c, d) => { const p = Math.PI / 180, x = Math.sin((c - a) * p / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin((d - b) * p / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const liczba = (x) => { const v = parseFloat(x); return Number.isFinite(v) ? v : null; };
const r1 = (x) => Math.round(x * 10) / 10;
// czas polski (Worker działa w UTC): Date, którego pola UTC to czas w Warszawie
const teraz = () => new Date(new Date().toLocaleString("sv-SE", { timeZone: "Europe/Warsaw" }).replace(" ", "T") + "Z");
const fmt = (d) => d.toISOString().slice(0, 19).replace("T", " ");
const czas = (s) => new Date(String(s).slice(0, 19).replace(" ", "T") + "Z");
const aktualne = (s) => { if (!s) return true; const d = czas(s); return isNaN(d) || d >= teraz(); };

async function meteo(m) {
  return (await pobierz(URL_.meteo, 300)).filter((w) => (w.teryt || []).includes(m.teryt) && aktualne(w.obowiazuje_do)).map((w) => ({
    id: "m" + w.id, kat: "pogoda", tytul: w.nazwa_zdarzenia, stopien: parseInt(w.stopien) || null, od: w.obowiazuje_od, do: w.obowiazuje_do,
    prawd: w.prawdopodobienstwo, tresc: w.tresc, komentarz: ["", "Brak."].includes((w.komentarz || "").trim()) ? null : w.komentarz,
    obszar: "powiat " + m.powiat, zrodlo: "IMGW-PIB, " + (w.biuro || ""), opublikowano: w.opublikowano, url: URL_.meteo,
  }));
}

async function hydroOstrzezenia(m) {
  const out = [];
  for (const w of await pobierz(URL_.hydroW, 300)) {
    const obszary = (w.obszary || []).filter((o) => (o.wojewodztwo || "").toLowerCase() === m.woj);
    if (!obszary.length || !aktualne(w.data_do)) continue;
    const zd = w.zdarzenie || "Ostrzeżenie hydrologiczne";
    if (zd.toLowerCase().includes("susz")) continue;   // ostrzeżeń o suszy nie pokazujemy
    const st = parseInt(w["stopień"] ?? w.stopien) || 0;
    out.push({ id: "h" + w.numer + (w.data_od || ""), kat: "powodz", tytul: zd, stopien: st > 0 ? st : null, od: w.data_od,
      do: (w.data_do || "").startsWith("9999") ? null : w.data_do, prawd: w.prawdopodobienstwo, tresc: w.przebieg, komentarz: w.komentarz,
      obszar: obszary.map((o) => o.opis || "").join("; "), zrodlo: "IMGW-PIB, " + (w.biuro || ""), opublikowano: w.opublikowano, url: URL_.hydroW, nr: w.numer });
  }
  return out;
}

async function wodowskazy(m) {
  const stacje = [];
  for (const s of await pobierz(URL_.hydro, 600)) {
    const la = liczba(s.lat), lo = liczba(s.lon);
    if (la === null || lo === null) continue;
    const d = km(m.lat, m.lon, la, lo);
    if (d > PROMIEN_HYDRO) continue;
    const stan = liczba(s.stan_wody), ostrz = liczba(s.stan_ostrzegawczy), alarm = liczba(s.stan_alarmowy);
    const poziom = stan === null ? "brak danych" : alarm && stan >= alarm ? "alarmowy" : ostrz && stan >= ostrz ? "ostrzegawczy" : "normalny";
    stacje.push({ nazwa: s.stacja, rzeka: s.rzeka, lat: la, lon: lo, km: r1(d), stan, ostrz, alarm, pomiar: s.stan_wody_data_pomiaru, poziom });
  }
  stacje.sort((a, b) => a.km - b.km);
  const alerty = stacje.filter((s) => s.poziom === "ostrzegawczy" || s.poziom === "alarmowy").map((s) => ({
    id: "w" + s.nazwa, kat: "powodz", tytul: `Przekroczony stan ${s.poziom}: ${s.rzeka || ""} (${s.nazwa})`, stopien: s.poziom === "alarmowy" ? 3 : 2,
    od: s.pomiar, do: null,
    tresc: `Stan wody ${Math.round(s.stan)} cm przy stanie ostrzegawczym ${s.ostrz ? Math.round(s.ostrz) : "–"} cm i alarmowym ${s.alarm ? Math.round(s.alarm) : "–"} cm. Wodowskaz ${String(s.km).replace(".", ",")} km od Twojego adresu.`,
    obszar: "rzeka " + (s.rzeka || ""), zrodlo: "IMGW-PIB, pomiary hydrologiczne", opublikowano: s.pomiar, url: URL_.hydro,
  }));
  return [stacje.slice(0, 12), alerty];
}

async function powietrze(m) {
  const j = await pobierz(URL_.gstacje, 86400);
  const lista = Object.values(j).find((v) => Array.isArray(v)) || [];
  const blisko = [];
  for (const s of lista) {
    const la = liczba(s["WGS84 φ N"]), lo = liczba(s["WGS84 λ E"]);
    if (la === null || lo === null) continue;
    const d = km(m.lat, m.lon, la, lo);
    if (d <= PROMIEN_POWIETRZE) blisko.push([d, s, la, lo]);
  }
  blisko.sort((a, b) => a[0] - b[0]);
  const stacje = await Promise.all(blisko.slice(0, 5).map(async ([d, s, la, lo]) => {
    let a = {};
    try { a = (await pobierz(URL_.gindeks(s["Identyfikator stacji"]), 1800)).AqIndex || {}; } catch (e) { /* brak indeksu */ }
    const w = liczba(a["Wartość indeksu"]), skladniki = {};
    for (const p of ["PM10", "PM2.5", "NO2", "O3", "SO2"]) {
      const kat = a["Nazwa kategorii indeksu dla wskażnika " + p] || a["Nazwa kategorii indeksu dla wskaźnika " + p];   // GIOŚ ma literówkę „wskażnika”
      if (kat) skladniki[p] = kat;
    }
    return { nazwa: s["Nazwa stacji"], ulica: s["Ulica"], lat: la, lon: lo, km: r1(d), indeks: w !== null && w >= 0 ? Math.trunc(w) : null,
      kategoria: a["Nazwa kategorii indeksu"], krytyczne: a["Kod zanieczyszczenia krytycznego"], skladniki, czas: a["Data wykonania obliczeń indeksu"] };
  }));
  const alerty = [], zle = stacje.filter((s) => s.indeks !== null && s.indeks >= 3);
  if (zle.length) {
    const n = zle.reduce((a, b) => (b.indeks > a.indeks ? b : a));
    alerty.push({ id: "p" + n.nazwa, kat: "powietrze", tytul: "Jakość powietrza: " + (n.kategoria || "").toLowerCase(), stopien: { 3: 1, 4: 2, 5: 3 }[n.indeks],
      od: n.czas, do: null,
      tresc: `Stacja ${n.nazwa} (${String(n.km).replace(".", ",")} km od Ciebie): indeks ${(n.kategoria || "").toLowerCase()}. ` +
        (n.indeks >= 4 ? "Ogranicz aktywność na zewnątrz, zwłaszcza dzieci, seniorzy i osoby z chorobami serca lub płuc." : "Osoby wrażliwe powinny ograniczyć długie przebywanie na zewnątrz."),
      obszar: m.miasto, zrodlo: "GIOŚ, indeks jakości powietrza", opublikowano: n.czas, url: URL_.gindeks(0) });
  }
  return [stacje, alerty];
}

async function adresPowodz(m) {
  const x = m.lon * 20037508.34 / 180, y = Math.log(Math.tan((90 + m.lat) * Math.PI / 360)) * 6378137;
  const url = URL_.isok + "?SERVICE=WMS&REQUEST=GetFeatureInfo&VERSION=1.1.1&LAYERS=NZ.Fluvial&QUERY_LAYERS=NZ.Fluvial&STYLES=" +
    `&SRS=EPSG:3857&WIDTH=101&HEIGHT=101&X=50&Y=50&FEATURE_COUNT=10&INFO_FORMAT=text/plain&BBOX=${(x - 300).toFixed(6)},${(y - 300).toFixed(6)},${(x + 300).toFixed(6)},${(y + 300).toFixed(6)}`;
  const txt = await pobierz(url, 86400, true);
  const scen = [...new Set(txt.split(/\r?\n/).filter((l) => l.trim().startsWith("loo_qualitativelikelihood")).map((l) => l.split("=").slice(1).join("=").trim()))].sort();
  return { w_strefie: scen.length > 0, scenariusze: scen, zrodlo: "Wody Polskie, mapy zagrożenia powodziowego (ISOK)" };
}

/* symulowane zdarzenia: brak dostępu do takich danych rządowych; zestaw zależy od ziarna (reset w panelu pokazu) */
const SYM_ZRODLO = "SYMULACJA: zdarzenie wymyślone na potrzeby pokazu, nie pochodzi z żadnego systemu ani strony rządowej";
const SCENARIUSZE = [
  ["alarm", 3, "Alarm przeciwlotniczy", "Ogłoszono alarm o zagrożeniu atakiem z powietrza dla miasta {miasto}. Natychmiast udaj się do najbliższego schronu lub miejsca doraźnego schronienia (lista i mapa poniżej). Jeśli nie zdążysz: zejdź do piwnicy albo pomieszczenia bez okien, z dala od szyb. Zabierz dokumenty, telefon, wodę i leki. Czekaj na odwołanie alarmu.", "całe miasto {miasto}", null, 1],
  ["alarm", 3, "Zagrożenie atakiem rakietowym", "Systemy obrony powietrznej wykryły obiekty zmierzające w kierunku województwa. Udaj się do schronu albo do pomieszczenia bez okien w środkowej części budynku. Nie wychodź na balkony i nie filmuj nieba. Słuchaj komunikatów w radiu i w aplikacji.", "całe miasto {miasto}", null, 1],
  ["alarm", 2, "Skażenie chemiczne po uszkodzeniu cysterny", "Na terenie zakładu przemysłowego uszkodzono cysternę z amoniakiem; nie wyklucza się celowego działania. Zamknij okna i drzwi, wyłącz wentylację i klimatyzację. Jeśli poczujesz drażniący zapach, oddychaj przez mokrą tkaninę i przejdź na wyższe piętro.", "{miasto}, strefa przemysłowa", 1200, 6],
  ["sabotaz", 2, "Podejrzenie sabotażu na linii kolejowej", "Służby badają uszkodzenie urządzeń sterowania ruchem kolejowym, które mogło być celowym działaniem na zlecenie obcych służb. Teren jest zamknięty, pociągi kursują z opóźnieniami. Nie zbliżaj się do torowiska. Jeśli widzisz osoby fotografujące infrastrukturę krytyczną albo pozostawione przedmioty, zgłoś to pod numer 112.", "{miasto}, linia kolejowa", 600, 10],
  ["sabotaz", 1, "Niezidentyfikowany dron nad zakładem wodociągowym", "Wojsko i policja sprawdzają doniesienia o dronie nad ujęciem wody. Woda w kranach jest bezpieczna. Nie próbuj samodzielnie zestrzeliwać ani przechwytywać dronów, zgłaszaj je pod 112.", "{miasto}, ujęcie wody", 500, 3],
  ["sabotaz", 2, "Podpalenie stacji transformatorowej", "Policja i ABW prowadzą czynności po pożarze stacji transformatorowej; ślady wskazują na podpalenie. Możliwe chwilowe przerwy w dostawie prądu w okolicy. Osoby, które widziały kogoś przy stacji w nocy, proszone są o kontakt pod numerem 112.", "{miasto}, stacja transformatorowa", 400, 12],
  ["sabotaz", 2, "Podejrzany pakunek: ewakuacja dworca", "Na dworcu pozostawiono pakunek bez właściciela. Pirotechnicy sprawdzają przedmiot, budynek i perony są ewakuowane. Omijaj ten rejon, autobusy kursują objazdami.", "{miasto}, dworzec", 350, 3],
  ["sabotaz", 1, "Zakłócenia sygnału GPS", "W rejonie miasta odnotowano zakłócenia sygnału nawigacji satelitarnej, prawdopodobnie celowe. Nawigacja w telefonie i w samochodzie może pokazywać błędne położenie. Nie wpływa to na działanie telefonów ani numeru alarmowego 112.", "całe miasto {miasto}", null, 8],
  ["sabotaz", 2, "Cyberatak na system ciepłowniczy", "Miejskie przedsiębiorstwo ciepłownicze potwierdziło atak na systemy sterowania. Dostawy ciepła mogą być ograniczone przez kilka godzin. Uważaj na SMS-y i e-maile podszywające się pod dostawcę ciepła: nie klikaj w linki i nie podawaj danych.", "{miasto}, sieć ciepłownicza", 900, 8],
  ["prad", null, "Planowana przerwa w dostawie prądu", "Prace na sieci niskiego napięcia. Przerwa obejmie kilka ulic w pobliżu Twojego adresu.", "{miasto}, okolice Twojego adresu", 450, 6],
  ["prad", 1, "Awaria sieci energetycznej", "Awaria linii średniego napięcia. Brak prądu w części dzielnicy, ekipy pracują na miejscu. Nie otwieraj niepotrzebnie lodówki i zamrażarki; sygnalizacja świetlna może nie działać.", "{miasto}, część dzielnicy", 700, 4],
  ["woda", null, "Awaria wodociągu: brak wody", "Usuwanie awarii magistrali. Beczkowóz z wodą pitną stoi przy najbliższej szkole podstawowej.", "{miasto}, okolice Twojego adresu", 350, 5],
  ["woda", 2, "Woda niezdatna do picia", "Badania wykazały bakterie w wodzie w części sieci. Do odwołania nie pij wody z kranu bez przegotowania. Woda butelkowana jest wydawana w punktach wskazanych przez gminę.", "{miasto}, część sieci wodociągowej", 800, 48],
];

function losowanie(ziarno) {   // deterministyczny generator (mulberry32) z ziarna tekstowego
  let h = 1779033703 ^ ziarno.length;
  for (let i = 0; i < ziarno.length; i++) { h = Math.imul(h ^ ziarno.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { random: rnd, choice: (L) => L[Math.floor(rnd() * L.length)], int: (a_, b) => a_ + Math.floor(rnd() * (b - a_ + 1)), uniform: (a_, b) => a_ + rnd() * (b - a_),
    sample: (L, n) => { const c = [...L], o = []; while (o.length < n && c.length) o.push(c.splice(Math.floor(rnd() * c.length), 1)[0]); return o; } };
}

function symulacje(m, wodow, ziarno) {
  const R = losowanie(m.miasto + "-" + ziarno), now = teraz();
  now.setUTCSeconds(0, 0);
  const plus = (d, min) => new Date(d.getTime() + min * 60000);
  const sym = (o) => Object.assign({ stopien: null, symulacja: true, zrodlo: SYM_ZRODLO, obszar: m.miasto }, o);
  const K = (k) => SCENARIUSZE.filter((s) => s[0] === k);
  const wybor = (R.random() < 0.6 ? [R.choice(K("alarm"))] : []).concat(R.sample(K("sabotaz"), R.random() < 0.6 ? 1 : 2));
  if (R.random() < 0.6) wybor.push(R.choice(K("prad")));
  if (R.random() < 0.6) wybor.push(R.choice(K("woda")));
  while (wybor.length < 3) wybor.push(R.choice(SCENARIUSZE.filter((s) => !wybor.includes(s) && s[0] !== "alarm")));
  const out = wybor.map(([kat, st, tyt, tresc, obszar, promien, godz], i) => {
    let start = plus(now, -R.int(3, 180));
    if (kat === "prad" && st === null) { start = plus(now, 24 * 60); start.setUTCHours(R.choice([7, 8, 9, 10]), 0, 0, 0); }   // planowana przerwa: jutro
    const a = sym({ id: `s${i}-${kat}`, kat, stopien: st, tytul: tyt, tresc: tresc.replaceAll("{miasto}", m.miasto), obszar: obszar.replaceAll("{miasto}", m.miasto),
      od: fmt(start), do: fmt(plus(start, godz * 60)) });
    if (kat === "alarm" && promien === null) a.schrony = true;
    if (promien) {
      const kr = R.uniform(0, 2 * Math.PI), odl = R.uniform(0.004, 0.018);
      Object.assign(a, { lat: Math.round((m.lat + odl * Math.sin(kr)) * 1e5) / 1e5, lon: Math.round((m.lon + odl * 1.6 * Math.cos(kr)) * 1e5) / 1e5, promien });
    }
    return a;
  });
  const rz = wodow.find((s) => (s.rzeka || "").replace(/^[- ]+|[- ]+$/g, "") && s.alarm);
  if (rz && R.random() < 0.5) {   // symulowane wezbranie na prawdziwej najbliższej rzece; na mapie prawdziwe obszary zagrożenia z ISOK
    out.splice(out.length && out[0].kat === "alarm" ? 1 : 0, 0, sym({ id: "s-powodz", kat: "powodz", stopien: R.choice([2, 3]), tytul: "Wezbranie na rzece " + rz.rzeka,
      od: fmt(plus(now, -60 * R.int(1, 6))), do: fmt(plus(now, 2 * 24 * 60)),
      tresc: `W ciągu 24 godzin stan wody na wodowskazie ${rz.nazwa} może przekroczyć stan alarmowy (${Math.round(rz.alarm)} cm). Obszary, które mogą zostać zalane, są obrysowane na mapie (prawdziwe mapy zagrożenia powodziowego Wód Polskich, widoczne po przybliżeniu). Przenieś cenne rzeczy wyżej i przygotuj plecak ewakuacyjny.`,
      obszar: `rzeka ${rz.rzeka}, wodowskaz ${rz.nazwa}`, lat: rz.lat, lon: rz.lon, strefy: true }));
  }
  return out;
}

const SCHRONY = [[0.0042, 0.0031, "Schron S-1", "schron, 300 miejsc"], [-0.0061, 0.0083, "Parking podziemny P-2", "miejsce doraźnego schronienia, 800 miejsc"],
  [0.0093, -0.0071, "Przejście podziemne PP-3", "miejsce doraźnego schronienia, 400 miejsc"], [-0.0034, -0.0102, "Piwnice szkoły nr 4", "miejsce doraźnego schronienia, 150 miejsc"],
  [0.0150, 0.0120, "Schron S-5", "schron, 500 miejsc"]];
const schrony = (m) => SCHRONY.map(([a, b, nazwa, opis]) => { const lat = m.lat + a, lon = m.lon + b; return { nazwa, opis, lat, lon, symulacja: true, km: r1(km(m.lat, m.lon, lat, lon)) }; })
  .sort((x, y) => x.km - y.km);

async function alerty(osoba, ziarno) {
  const m = MIEJSCA[osoba] || MIEJSCA.alicja;
  const wynik = { miejsce: Object.assign({}, m, { osoba }), alerty: [], wodowskazy: [], powietrze: [], bledy: [], czas: fmt(teraz()) };
  const proba = async (nazwa, fn) => { try { return await fn(); } catch (e) { wynik.bledy.push(nazwa + ": " + String(e.message || e).slice(0, 160)); return null; } };
  const [met, hyd, wod, pow, ap] = await Promise.all([
    proba("IMGW ostrzeżenia meteo", () => meteo(m)), proba("IMGW ostrzeżenia hydro", () => hydroOstrzezenia(m)),
    proba("IMGW wodowskazy", () => wodowskazy(m)), proba("GIOŚ jakość powietrza", () => powietrze(m)),
    proba("Wody Polskie: strefy zagrożenia powodziowego", () => adresPowodz(m)),
  ]);
  wynik.alerty.push(...(met || []), ...(hyd || []));
  if (wod) { wynik.wodowskazy = wod[0]; wynik.alerty.push(...wod[1]); }
  if (pow) { wynik.powietrze = pow[0]; wynik.alerty.push(...pow[1]); }
  wynik.adres_powodz = ap;
  wynik.alerty.push(...symulacje(m, wynik.wodowskazy, ziarno));
  wynik.schrony = schrony(m);
  return wynik;
}

/* ---------------- znak mObywatela: stan urządzeń w jednym Durable Object ---------------- */
export class Znak extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.devs = new Map(); this.skrz = new Map(); this.skan = new Map(); }
  czysc() {
    const t = Date.now() / 1000;
    for (const [d, v] of this.devs) if (t - v.t > 120) { this.devs.delete(d); this.skrz.delete(d); this.skan.delete(d); }
  }
  async fetch(request) {
    const url = new URL(request.url), p = url.pathname, now = Date.now() / 1000;
    if (p === "/api/znak/kto") {
      const tok = parseInt(url.searchParams.get("t") ?? "-1"), dev = url.searchParams.get("dev") || "";
      for (const [d, v] of this.devs) {
        if (d === dev || now - v.t > 15) continue;
        if (v.token === tok || (v.prev === tok && now - v.tt < 60)) {
          this.skan.set(d, now);
          return json({ dev: d, kind: v.kind, kto: v.kto, cel: v.cel, zakres: v.zakres });
        }
      }
      return json({ dev: null });
    }
    if (p === "/api/znak/beat" && request.method === "POST") {
      const req = await request.json().catch(() => ({})), dev = String(req.dev || "").slice(0, 40);
      const tok = parseInt(req.token);
      if (!Number.isFinite(tok)) return json({ error: "zly zeton" }, 400);
      const token = tok & 0xffff;
      this.czysc();
      const zajety = [...this.devs].some(([d, w]) => d !== dev && now - w.t < 15 && (w.token === token || w.prev === token));
      let v = this.devs.get(dev);
      if (!v) { v = { token, prev: null, tt: now }; this.devs.set(dev, v); }
      else if (v.token !== token) { v.prev = v.token; v.token = token; v.tt = now; }
      Object.assign(v, { t: now, kind: req.kind === "web" ? "web" : "telefon", kto: String(req.kto || "").slice(0, 80), cel: req.cel ?? null, zakres: req.zakres ?? null });
      const otrz = this.skrz.get(dev) || [];
      this.skrz.delete(dev);
      const skanuje = now - (this.skan.get(dev) || 0) < 45;
      if (otrz.length) this.skan.delete(dev);
      return json({ otrzymane: otrz, skanuje: skanuje && !otrz.length, zmien: zajety });
    }
    if (p === "/api/znak/przekaz" && request.method === "POST") {
      const raw = await request.text();
      if (raw.length > 20000) return json({ error: "za duzo danych" }, 413);
      let req = {};
      try { req = JSON.parse(raw || "{}"); } catch (e) { /* puste */ }
      if (!this.devs.has(req.to)) return json({ ok: false, error: "odbiorca niedostepny" }, 404);
      const l = this.skrz.get(req.to) || [];
      l.push({ ok: !!req.ok, dane: req.ok ? req.dane : null, t: now });
      this.skrz.set(req.to, l);
      return json({ ok: true });
    }
    return json({ error: "nie ma takiego adresu" }, 404);
  }
}

/* ---------------- routing ---------------- */
export default {
  async fetch(request, env) {
    const odmowa = wymagajHasla(request, env);
    if (odmowa) return odmowa;
    const url = new URL(request.url), p = url.pathname;

    if (p === "/aplikacja" || p === "/aplikacja/") return env.ASSETS.fetch(new Request(new URL("/", url), request));
    if (p === "/v2" || p.startsWith("/v2/")) return Response.redirect(new URL("/", url), 301);
    if (p === "/api/health") return json({ agent: false, stt: false, tts: false });

    if (p === "/api/i18n" || p === "/api/i18n.js") {
      const lang = url.searchParams.get("lang") || "pl", d = lang === "pl" ? {} : await slownik(env, url, lang);
      if (p === "/api/i18n") return json({ lang, t: d });
      return new Response(`window.I18N=${JSON.stringify(d)};window.__i18nStart&&window.__i18nStart();`,
        { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    }
    if (p === "/api/i18n/brak" && request.method === "POST") {
      const req = await request.json().catch(() => ({})), d = await slownik(env, url, req.lang);
      const t = {};
      for (const x of (req.teksty || []).slice(0, 150)) { const s = String(x).slice(0, 700); if (doTlumaczenia(s) && d[s]) t[s] = d[s]; }
      return json({ t });
    }
    if (p === "/api/alerty") {
      const osoba = url.searchParams.get("osoba") || "alicja", ziarno = (url.searchParams.get("seed") || "0").slice(0, 20);
      return json(await alerty(osoba, ziarno));
    }
    if (p.startsWith("/api/znak/")) return env.ZNAK.get(env.ZNAK.idFromName("znak")).fetch(request);
    if (p.startsWith("/api/")) return json({ error: "nie ma takiego adresu" }, 404);

    return env.ASSETS.fetch(request);
  },
};
