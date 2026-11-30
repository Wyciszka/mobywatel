# -*- coding: utf-8 -*-
"""Wersje językowe interfejsu: słowniki w mockup/i18n/<kod>.json (z oryginału mobywatel-ai).
Teksty są szablonami: liczby, daty i godziny zamieniamy na {0}, {1}…, więc „Za 11 dni, 29.10” i „Za 12 dni, 30.10” to jeden wpis.
Bez tłumaczenia maszynowego: tekst spoza słownika zostaje po polsku.
Słowniki leżą w katalogu strony, żeby ta sama wersja działała lokalnie i jako pliki statyczne na Cloudflare."""
import json, os, re, threading

# kod: (nazwa po angielsku, nazwa własna)
JEZYKI = {
    'pl': ('Polish', 'Polski'), 'en': ('English', 'English'), 'de': ('German', 'Deutsch'), 'fr': ('French', 'Français'),
    'es': ('Spanish', 'Español'), 'it': ('Italian', 'Italiano'), 'pt': ('Portuguese (European)', 'Português'),
    'nl': ('Dutch', 'Nederlands'), 'cs': ('Czech', 'Čeština'), 'sk': ('Slovak', 'Slovenčina'), 'sl': ('Slovenian', 'Slovenščina'),
    'hu': ('Hungarian', 'Magyar'), 'ro': ('Romanian', 'Română'), 'el': ('Greek', 'Ελληνικά'), 'sv': ('Swedish', 'Svenska'),
    'uk': ('Ukrainian', 'Українська'),
}
KAT = os.environ.get('MOB_I18N') or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'mockup', 'i18n')
LITERA = re.compile(r'[^\W\d_]', re.U)
SKROTY = re.compile(r'\b(OC|PESEL|ZUS|KDR|UFG)\b')
_lock = threading.Lock()
_cache = {}

def do_tlumaczenia(s): return bool(s and s.strip() and (SKROTY.search(s) or (LITERA.search(s) and re.search(r'[a-ząćęłńóśźż]', s))))

def slownik(lang):
    """Słownik języka (wczytywany raz)."""
    with _lock:
        if lang not in _cache:
            try: _cache[lang] = json.load(open(os.path.join(KAT, lang + '.json'), encoding='utf-8'))
            except Exception: _cache[lang] = {}
        return _cache[lang]

def przetlumacz(lang, teksty):
    """teksty: lista szablonów po polsku. Zwraca {szablon: tłumaczenie} tylko ze słownika."""
    if lang not in JEZYKI or lang == 'pl': return {}
    sl = slownik(lang)
    return {t: sl[t] for t in dict.fromkeys(teksty) if do_tlumaczenia(t) and len(t) <= 700 and t in sl}
