# -*- coding: utf-8 -*-
"""Serwer prototypu (uruchomienie lokalne): pliki statyczne z ../mockup, słowniki interfejsu, znak mObywatela
i ostrzeżenia w okolicy. Robi to samo co wersja na Cloudflare (cloudflare/worker.js).
Wersja bez płatnych usług: bez asystenta AI, bez rozpoznawania i syntezy mowy.
Asystent działa w trybie skryptowym (mockup/scenarios.js).
Uruchomienie: python3 server.py [port]   (domyślnie 8790)"""
import json, os, sys, time, threading, traceback
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import tlumacz

ROOT = os.environ.get('MOCKUP') or os.path.join(os.path.dirname(HERE), 'mockup')
_lock = threading.Lock()

# --- znak mObywatela: każde urządzenie pokazuje zmieniający się żeton; kto go zeskanuje, przekazuje dane jego właścicielowi ---
ZN = {'devs': {}, 'skrz': {}, 'skan': {}}
def zn_clean():
    t = time.time()
    for d in [d for d, v in ZN['devs'].items() if t - v['t'] > 120]:
        ZN['devs'].pop(d, None); ZN['skrz'].pop(d, None); ZN['skan'].pop(d, None)
def zn_kto(tok, dev):
    now = time.time()
    for d, v in ZN['devs'].items():
        if d == dev or now - v['t'] > 15: continue
        if v['token'] == tok or (v.get('prev') == tok and now - v['tt'] < 60): return d, v
    return None, None


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw): super().__init__(*a, directory=ROOT, **kw)
    def log_message(self, *a): pass
    def end_headers(self):
        if not self.path.startswith('/api/'): self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def js(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)
    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return self.rfile.read(n) if n else b''
    def do_GET(self):
        p = urlparse(self.path).path
        q = parse_qs(urlparse(self.path).query)
        if p == '/api/health':   # tryb skryptowy: asystent AI i mowa są wyłączone
            return self.js(dict(agent=False, stt=False, tts=False))
        if p in ('/api/i18n', '/api/i18n.js'):
            lang = (q.get('lang') or ['pl'])[0]
            d = tlumacz.slownik(lang) if lang in tlumacz.JEZYKI and lang != 'pl' else {}
            if p == '/api/i18n': return self.js(dict(lang=lang, t=d))
            b = ('window.I18N=%s;window.__i18nStart&&window.__i18nStart();' % json.dumps(d, ensure_ascii=False)).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/javascript; charset=utf-8'); self.send_header('Cache-Control', 'no-cache')
            self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        if p == '/api/znak/kto':
            try: tok = int((q.get('t') or ['-1'])[0])
            except ValueError: tok = -1
            dev = (q.get('dev') or [''])[0]
            with _lock:
                d, v = zn_kto(tok, dev)
                if d: ZN['skan'][d] = time.time()
            if not d: return self.js(dict(dev=None))
            return self.js(dict(dev=d, kind=v['kind'], kto=v.get('kto'), cel=v.get('cel'), zakres=v.get('zakres')))
        if p == '/api/alerty':   # DODANE: ostrzeżenia w okolicy osoby (serwer/alerty.py)
            import alerty
            osoba = (q.get('osoba') or ['alicja'])[0]
            ziarno = (q.get('seed') or ['0'])[0][:20]   # ziarno symulacji: zmienia się po resecie w panelu pokazu
            return self.js(alerty.zbierz(osoba, ziarno))
        if p == '/v2' or p.startswith('/v2/'):
            self.send_response(301); self.send_header('Location', '/'); self.end_headers(); return
        if p == '/komputer':
            self.path = '/komputer.html'
        if p == '/aplikacja' or p == '/aplikacja/':
            qs = urlparse(self.path).query
            self.path = '/index.html' + ('?' + qs if qs else '')
        return super().do_GET()
    def do_POST(self):
        p = urlparse(self.path).path
        try:
            if p == '/api/i18n/brak':
                raw = self.body()
                if len(raw) > 60000: return self.js(dict(error='za duzo'), 413)
                req = json.loads(raw or b'{}'); lang = req.get('lang')
                if lang not in tlumacz.JEZYKI or lang == 'pl': return self.js(dict(t={}))
                teksty = [str(x)[:700] for x in (req.get('teksty') or [])][:150]
                return self.js(dict(t=tlumacz.przetlumacz(lang, teksty)))   # tylko słownik, bez tłumaczenia maszynowego
            if p == '/api/znak/beat':
                req = json.loads(self.body() or b'{}'); dev = str(req.get('dev', ''))[:40]
                try: tok = int(req.get('token')) & 0xffff
                except (TypeError, ValueError): return self.js(dict(error='zly zeton'), 400)
                with _lock:
                    zn_clean(); now = time.time(); v = ZN['devs'].get(dev)
                    zajety = any(d != dev and now - w['t'] < 15 and tok in (w['token'], w.get('prev')) for d, w in ZN['devs'].items())
                    if v is None: v = ZN['devs'][dev] = dict(token=tok, prev=None, tt=now)
                    elif v['token'] != tok: v['prev'], v['token'], v['tt'] = v['token'], tok, now
                    v.update(t=now, kind='web' if req.get('kind') == 'web' else 'telefon', kto=str(req.get('kto') or '')[:80], cel=req.get('cel'), zakres=req.get('zakres'))
                    otrz = ZN['skrz'].pop(dev, [])
                    skanuje = now - ZN['skan'].get(dev, 0) < 45
                    if otrz: ZN['skan'].pop(dev, None)
                return self.js(dict(otrzymane=otrz, skanuje=skanuje and not otrz, zmien=zajety))
            if p == '/api/znak/przekaz':
                raw = self.body()
                if len(raw) > 20000: return self.js(dict(error='za duzo danych'), 413)
                req = json.loads(raw or b'{}'); to = req.get('to')
                with _lock:
                    if to not in ZN['devs']: return self.js(dict(ok=False, error='odbiorca niedostepny'), 404)
                    ZN['skrz'].setdefault(to, []).append(dict(ok=bool(req.get('ok')), dane=req.get('dane') if req.get('ok') else None, t=time.time()))
                return self.js(dict(ok=True))
            self.js(dict(error='nie ma takiego adresu'), 404)
        except Exception as e:
            traceback.print_exc(); self.js(dict(error=str(e)), 500)

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get('PORT') or 8790)
    host = os.environ.get('HOST') or '127.0.0.1'
    srv = ThreadingHTTPServer((host, port), H)
    print('mObywatel: http://%s:%d/aplikacja  (pliki: %s)' % ('127.0.0.1' if host in ('0.0.0.0', '::') else host, port, ROOT), flush=True)
    srv.serve_forever()
