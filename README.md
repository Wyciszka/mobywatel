# mObywatel: prototyp z nowymi funkcjami

Prototyp aplikacji w stylu mObywatela, zbudowany na projekcie open source **mobywatel-ai** (licencja MIT, © 2026 Janusz Cieszyński)
i rozszerzony o nowe funkcje: ostrzeżenia w okolicy z mapą oraz głosowanie w budżecie obywatelskim.

Ta wersja jest przygotowana do **bezpłatnego wdrożenia na Cloudflare** i nie korzysta z żadnych płatnych usług.
Funkcje, które nie działają na darmowym planie Cloudflare, zostały z projektu usunięte, więc wersja lokalna i internetowa
są takie same.

Funkcje dodane lub zmienione względem oryginału są oznaczone w tym pliku jako **[NOWE]**, **[ZMIENIONE]** albo **[USUNIĘTE]**.

> **Ważne.** To prototyp. Osoby, numery PESEL, dokumenty, pojazdy i płatności są fikcyjne. Aplikacja nie jest usługą
> administracji publicznej ani oficjalną aplikacją mObywatel i nie łączy się z rejestrami państwowymi.
> Tam, gdzie nie ma dostępu do danych rządowych, działa **symulacja**, wyraźnie oznaczona w aplikacji.

---

## Spis treści

1. [Jak wygląda aplikacja](#jak-wygląda-aplikacja)
2. [Funkcje z oryginalnego projektu](#funkcje-z-oryginalnego-projektu)
3. [Modyfikacje](#modyfikacje)
4. [Osoby testowe](#osoby-testowe)
5. [Struktura plików](#struktura-plików)
6. [Wdrożenie na Cloudflare (bezpłatne)](#wdrożenie-na-cloudflare-bezpłatne)
7. [Podgląd lokalny](#podgląd-lokalny)
8. [Źródła danych](#źródła-danych)
9. [Bezpieczeństwo](#bezpieczeństwo)
10. [Licencja](#licencja)

---

## Jak wygląda aplikacja

Na komputerze aplikacja wyświetla się jako telefon na środku strony, a obok niego jest **panel pokazu**:
wybór jednej z 4 osób testowych, opis nowych funkcji z instrukcją testowania (treść w `mockup/zmiany.js`)
i (w kroku 2) przycisk **„Zresetuj symulację”**, który kasuje oddane głosy w budżecie obywatelskim, losuje nowy zestaw
symulowanych zagrożeń i wraca do wyboru osoby. Na dole panelu jest rozwijana sekcja „Informacje prawne”.
Gdy okno jest niższe niż telefon, telefon i panel zmniejszają się proporcjonalnie (`mockup/skala.js`).
Na telefonie (ekran do 520 px szerokości) aplikacja zajmuje cały ekran, a panel jest ukryty.

Adresy: `/aplikacja` (aplikacja), `/komputer` (ekran „komputera” do przekazywania danych znakiem mObywatela).
Osobę testową można też wybrać w adresie: `/aplikacja?osoba=alicja` (albo `andrzej`, `dorota`, `kamil`).
Język interfejsu wybiera się parametrem adresu, np. `/aplikacja?lang=en`.

---

## Funkcje z oryginalnego projektu

Działają tak samo jak w mobywatel-ai:

- **Portfel dokumentów**: mDowód, mPrawo jazdy, Karta Dużej Rodziny, pojazdy, legitymacja (zależnie od osoby).
- **Asystent w trybie skryptowym**: rozmowa zamiast menu, kilkanaście gotowych scenariuszy (np. zgubiony portfel,
  zakup używanego auta, stłuczka) z potwierdzaniem spraw na kartach.
- **Lista „Do załatwienia”** z przypomnieniami o terminach.
- **Znak mObywatela**: przekazanie danych na ekran „komputera” po zeskanowaniu kodu.
- **16 języków interfejsu** (polski i 15 innych), ze słowników, bez tłumaczenia maszynowego.

**[USUNIĘTE]** z oryginału, bo wymagały płatnych kluczy API (OpenAI, Anthropic, ElevenLabs) albo nie działają
na darmowym planie Cloudflare: tryb AI asystenta, rozpoznawanie i synteza mowy, tłumaczenie rozmowy w locie
oraz używana przez nie baza kart usług gov.pl. Przyciski mikrofonu i aparatu działają tak jak w trybie skryptowym
oryginału (uruchamiają przykładowe scenariusze).

---

## Modyfikacje

Nowe funkcje w aplikacji. Obie są opisane także w panelu pokazu obok telefonu.

### 1. [NOWE] Głosowanie w budżecie obywatelskim

Niebieski baner na ekranie głównym (i sprawa na liście „Do załatwienia”) otwiera budżet obywatelski
miasta i dzielnicy, w której mieszka osoba.

- **Projekty z oficjalnych serwisów** Warszawy, Krakowa, Lublina i Gdańska (tytuły, koszty, wyniki, liczba głosów),
  zapisane jako stan z 29.11.2026.
- **Karta do głosowania według zasad danego miasta:**

  | Miasto | Zasady | W aplikacji |
  |---|---|---|
  | Warszawa | „3 × 5”: do 5 projektów lokalnych, 5 dzielnicowych i 5 miejskich | wybór dowolnej dzielnicy i obszaru lokalnego (wszystkie 18 dzielnic) |
  | Kraków | 3 projekty dzielnicowe i 3 ogólnomiejskie w kolejności 3, 2 i 1 punkt; co najmniej 1 w każdej puli | dzielnica z adresu, zablokowana |
  | Lublin | do 8 głosów: po 2 w czterech kategoriach (dzielnicowe inwestycyjne i kulturalne, ogólnomiejskie inwestycyjne i nieinwestycyjne) | dzielnica z adresu |
  | Gdańsk | 5 punktów na projekty dzielnicowe (dowolnie rozdzielane), 1 na ogólnomiejski, w Zielonym BO po 1 | dzielnica z adresu |

- Potwierdzenie Face ID zamiast wpisywania PESEL i adresu.
- **Wyniki po oddaniu głosu**: ranking, liczba głosów i poparcie (Warszawa, Lublin) z doliczonym głosem użytkownika.
  Kraków i Gdańsk nie publikują liczby punktów przy projektach, więc pokazywany jest status.
- W wersji prototypowej **samo głosowanie jest symulacją** ze względu na brak dostępu do miejskich i rządowych systemów:
  głos zapisuje się tylko w przeglądarce i nie trafia do urzędu. Reset w panelu pokazu kasuje głosy.
- Ograniczenie danych: w Gdańsku miasto publikuje już tylko projekty zwycięskie.
- Działa w całości w przeglądarce (bez serwera).

Pliki: `mockup/budzet.js`, `mockup/budzet.css`, `mockup/budzet-dane.js` (generowany),
skrypty pobierające w `narzedzia/budzet-obywatelski/` (instrukcja odświeżania w ich `README.md`).

### 2. [NOWE] Ostrzeżenia w okolicy z mapą

Ikona trójkąta w nagłówku (z licznikiem) otwiera mapę i listę zagrożeń wokół adresu osoby.

| Co | Skąd |
|---|---|
| Ostrzeżenia meteorologiczne i hydrologiczne dla powiatu | IMGW-PIB (API danych publicznych) |
| Stany rzek na wodowskazach do 25 km | IMGW-PIB |
| Jakość powietrza na stacjach do 12 km | GIOŚ (API PJP) |
| Obszary zagrożenia powodziowego na mapie i sprawdzenie adresu | Wody Polskie, ISOK (WMS) |
| Alarmy przeciwlotnicze i rakietowe, skażenie, sabotaż, drony, cyberataki, przerwy w dostawie prądu i wody, schrony | **SYMULACJA** |

- W wersji prototypowej zdarzenia z ostatniego wiersza są **symulacją** ze względu na brak dostępu do takich danych rządowych.
  Każda taka karta ma pasek „SYMULACJA”, a symulację można wyłączyć przełącznikiem.
- Zestaw symulowanych zdarzeń jest losowany z puli 13 scenariuszy (z wyrównaniem kategorii) i zmienia się po resecie
  w panelu pokazu. Schrony zostają w tych samych miejscach.
- Filtrowanie po rodzaju zagrożenia; stuknięcie karty pokazuje miejsce na mapie, a przy alarmie najbliższy schron.

Pliki: `mockup/alerty.js`, `mockup/alerty.css`; dane zbiera `cloudflare/worker.js` (na Cloudflare) albo
`serwer/alerty.py` (podgląd lokalny, ta sama logika w Pythonie); endpoint `GET /api/alerty?osoba=…&seed=…`.
Mapa: Leaflet 1.9.4 i OpenStreetMap.

---

## Osoby testowe

| Osoba | Miasto, dzielnica | Adres | System głosowania BO |
|---|---|---|---|
| Alicja Nowicka, 35 lat, mama trójki dzieci | Warszawa, Mokotów (obszar Stary Mokotów) | ul. Kwiatowa 12 | 3 × 5 |
| Andrzej Górski, 43 lata, własna firma | Kraków, Dzielnica XIII Podgórze | ul. Wielicka 28 | ranking 3-2-1 |
| Dorota Pawłowska, 57 lat, nauczycielka | Lublin, Rury | ul. Filaretów 20 | 8 głosów w 4 kategoriach |
| Kamil Pawlak, 20 lat, student | Gdańsk, Przymorze Wielkie | ul. Obrońców Wybrzeża 4 | 8 punktów |

Wszystkie dane osób są fikcyjne. **[ZMIENIONE]** Imiona i nazwiska wszystkich postaci (osób testowych, ich rodzin
i osób pojawiających się w scenariuszach) zostały **wylosowane** z puli popularnych polskich imion i nazwisk,
z pominięciem imion i nazwisk z oryginału. Zbieżność z prawdziwymi osobami jest przypadkowa. Zdjęcia zastąpiono
ilustracjami wygenerowanymi na potrzeby tego projektu (`mockup/assets/foto-*.svg`). Adresy Doroty i Kamila zmieniono na dzielnice,
w których do budżetu obywatelskiego zgłoszono kilka projektów.

---

## Struktura plików

```
mobywatel-demo/
├─ mockup/                 front aplikacji (HTML, CSS, JS, grafiki); na Cloudflare serwowany jako pliki statyczne
│  ├─ index.html           [ZMIENIONE] nowe moduły, bez trybu głosowego
│  ├─ i18n/                [ZMIENIONE] słowniki interfejsu (przeniesione z serwer/i18n/)
│  ├─ panel.* zmiany.js    [NOWE] panel pokazu i opis nowych funkcji
│  ├─ alerty.*             [NOWE] ostrzeżenia z mapą
│  ├─ budzet.* budzet-dane.js  [NOWE] budżet obywatelski
│  ├─ skala.js             [NOWE] dopasowanie do okna
│  ├─ osoby.js, scenarios.js  [ZMIENIONE] nowe imiona i adresy osób testowych
│  ├─ assets/foto-*.svg    [NOWE] portrety osób testowych (ilustracje zamiast zdjęć)
│  └─ core.js, znak*.js, …  z oryginału
├─ cloudflare/worker.js    [NOWE] Worker dla darmowego planu Cloudflare (API: słowniki, ostrzeżenia, znak)
├─ wrangler.jsonc, package.json   [NOWE] konfiguracja wdrożenia na Cloudflare
├─ serwer/                 [ZMIENIONE] serwer do podglądu lokalnego (Python, biblioteka standardowa)
│  ├─ server.py            to samo API co Worker
│  ├─ alerty.py            [NOWE] ostrzeżenia
│  └─ tlumacz.py           słowniki interfejsu
├─ narzedzia/budzet-obywatelski/  [NOWE] skrypty pobierające dane BO z serwisów miast
├─ start.bat               [NOWE] podgląd lokalny na Windows
└─ LICENSE                 licencja MIT oryginału
```

Logikę ostrzeżeń trzeba utrzymywać w dwóch miejscach: `cloudflare/worker.js` i `serwer/alerty.py`.

---

## Wdrożenie na Cloudflare (bezpłatne)

Na darmowym planie Cloudflare Workers:

- pliki z `mockup/` są wgrywane jako **zasoby statyczne**,
- **Worker** (`cloudflare/worker.js`) dostaje każde zapytanie: sprawdza opcjonalne hasło, obsługuje `/api/*`
  (słowniki, ostrzeżenia z danymi z IMGW, GIOŚ i Wód Polskich, znak mObywatela), a resztę przekazuje do zasobów statycznych,
- stan znaku mObywatela trzyma **Durable Object** z bazą SQLite (dostępny w planie darmowym).

Darmowy plan pozwala na 100 000 wywołań Workera dziennie. Jedno otwarcie aplikacji to kilkadziesiąt zapytań
(pliki strony, grafiki, słownik, ostrzeżenia), więc limit wystarcza na ok. 2 000 otwarć dziennie, z zapasem na pokaz.
Aktualne limity: dokumentacja Cloudflare (Workers → Pricing).

### Kroki

```bash
npm install                 # instaluje wrangler (narzędzie Cloudflare)
npx wrangler login          # logowanie do konta Cloudflare w przeglądarce
npx wrangler secret put DOSTEP_HASLO   # opcjonalnie: hasło do strony (zalecane)
npx wrangler deploy
```

Po wdrożeniu aplikacja jest pod `https://mobywatel-demo.<twoja-subdomena>.workers.dev/aplikacja`.
Własną domenę dodasz w panelu Cloudflare: Workers → mobywatel-demo → Settings → Domains & Routes.

`DOSTEP_HASLO` to hasło do całej strony (HTTP Basic, dowolna nazwa użytkownika). Bez niego strona jest publiczna.


## Źródła danych

| Funkcja | Źródło |
|---|---|
| Ostrzeżenia meteo i hydro, stany wód | IMGW-PIB: https://danepubliczne.imgw.pl/api/data/warningsmeteo, `/warningshydro`, `/hydro` |
| Jakość powietrza | GIOŚ: https://api.gios.gov.pl/pjp-api/v1/rest/station/findAll, `/aqindex/getIndex/{id}` |
| Obszary zagrożenia powodziowego | Wody Polskie (ISOK): https://wody.isok.gov.pl/wss/INSPIRE/INSPIRE_NZ_HY_MZPMRP_WMS |
| Mapa | OpenStreetMap: https://www.openstreetmap.org/copyright |
| BO Warszawa | https://bo.um.warszawa.pl; zasady: https://warszawa19115.pl/-/bud%C5%BCet-obywatelski-na-2026-r. i uchwała Rady m.st. Warszawy nr XI/218/2019 |
| BO Kraków | https://www.budzet.krakow.pl; zasady: karta do głosowania BO 2026, https://www.bip.krakow.pl/zarzadzenia/2026/1115/X19UUF9fOTIyNjQ=/zalacznik_nr_2_karta_do_glosowania-2.pdf |
| BO Lublin | https://decyduje.lublin.eu; zasady: https://www.rmf24.pl/regiony/lublin/news-budzet-obywatelski-lublina-na-nowych-zasadach-ruszylo-glosow,nIdn,1018882 |
| BO Gdańsk | https://www.gdansk.pl/budzet-obywatelski; zasady: https://www.gdansk.pl/wiadomosci/Budzet-Obywatelski-2027-Ktore-projekty-zwyciezyly-w-glosowaniu,a,319317 |

Warunki wykorzystania danych, spełnione na dole ekranu „Ostrzeżenia”:

- **IMGW-PIB** ([regulamin](https://danepubliczne.imgw.pl/), § 5 ust. 3–4): formuła „Źródłem pochodzenia danych jest
  Instytut Meteorologii i Gospodarki Wodnej – Państwowy Instytut Badawczy” oraz, bo aplikacja przetwarza dane
  (wybiera, filtruje, liczy odległości), „Dane Instytutu Meteorologii i Gospodarki Wodnej – Państwowego Instytutu
  Badawczego zostały przetworzone”. Bezpłatny dostęp nie obejmuje użycia w celach komercyjnych, m.in. na stronach
  z reklamami (§ 2 i § 3 regulaminu).
- **GIOŚ** ([warunki](https://powietrze.gios.gov.pl/pjp/content/terms_of_service)): licencja CC BY 4.0, formuła
  „Źródło danych: GIOŚ - EKOINFONET”, informacja o przetworzeniu i wykorzystaniu części danych. Indeks jakości
  powietrza dla stacji jest pobierany najwyżej 2 razy na godzinę.
- **OpenStreetMap**: „© OpenStreetMap” na mapie i pod ekranem.

---

## Bezpieczeństwo

- Aplikacja nie ma logowania. Na Cloudflare ustaw `DOSTEP_HASLO` albo zabezpiecz adres przez Cloudflare Access,
  jeśli strona nie ma być publiczna.
- Nie korzysta z płatnych API, więc wystawienie jej do internetu nie generuje kosztów po Twojej stronie
  (w granicach darmowego planu Cloudflare).
- Głosy w budżecie obywatelskim i ustawienia pokazu zostają w przeglądarce użytkownika.
- Serwer do podglądu lokalnego nasłuchuje tylko na 127.0.0.1.

---

## Licencja

Kod oryginalnego projektu mobywatel-ai i kod modyfikacji jest udostępniony na licencji MIT (plik `LICENSE`,
© 2026 Janusz Cieszyński). Przy rozpowszechnianiu zachowaj informację o autorze i treść licencji.

Licencja MIT nie obejmuje:

- godła Rzeczypospolitej Polskiej, nazwy, logo i oznaczeń mObywatela ani wyglądu dokumentów
  (m.in. `mockup/assets/icon-mobywatel.svg`, `card-*`, `strip-*`); są w prototypie wyłącznie
  w celach pokazowych;
- danych budżetów obywatelskich i ostrzeżeń, które należą do ich wydawców (wykaz w „Źródła danych”).

Ta sama informacja jest w aplikacji: w panelu pokazu, w rozwijanej sekcji „Informacje prawne”.
