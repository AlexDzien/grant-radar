# GrantRadar — monitoring projektów dofinansowanych

Dashboard for finding and qualifying Polish AI and digital projects from funding records.

**Zakres publiczny:** aplikacja GrantRadar z lokalną bazą D1 i fikcyjnymi rekordami startowymi.

## Zrzuty ekranu

Zrzuty pochodzą z lokalnej aplikacji uruchomionej na danych demonstracyjnych.

![Pulpit GrantRadar z liczbą projektów, etapami przetwarzania i tabelą dwóch fikcyjnych firm.](docs/images/grant-radar-dashboard.png)

![Karta fikcyjnej firmy z punktacją, finansowaniem, odnośnikami do źródeł i etapem kwalifikacji.](docs/images/grant-radar-record.png)

## Problem

GrantRadar zbiera dane o projektach grantowych, żeby zespół mógł rozpoznać firmy i projekty powiązane z AI lub cyfryzacją oraz wrócić do oficjalnego źródła.

## Jak działa projekt

1. Panel może uruchomić skan CORDIS/EURIO przez SPARQL. Skaner krajowy ma osobny import wyników w formacie JSON.
2. Dane projektu i firmy trafiają do wspólnego modelu oraz zachowują źródło i atrybuty użyte do punktacji.
3. Baza umożliwia filtrowanie po etapie, progu punktacji i tekście. Użytkownik otwiera kartę projektu oraz eksportuje wybrane wyniki.
4. Widok skanów pokazuje przebiegi i konfigurację źródeł. Wyniki służą do researchu i oceny przez operatora.

## Technologie

React, TypeScript, Vinext, API HTTP, Node.js, Cloudflare D1 i Drizzle.

## Uruchomienie lokalne

Wymagania: Node.js 22.13+ i npm.

```bash
npm ci
npm run build
npm run db:local
npm run start:local
```

Otwórz adres wypisany przez Wrangler. Baza działa lokalnie w `.wrangler/state`. Kompilacja, migracja i zwykłe otwarcie panelu korzystają z fikcyjnych danych. Dopiero użycie opcji **Uruchom skan** wywołuje publiczne źródło CORDIS. W panelu można też zaimportować własny plik JSON z wcześniej przygotowanymi wynikami.

## Co zostało sprawdzone

Polecenie `npm test` kompiluje aplikację, generuje lokalne typy Cloudflare Worker i sprawdza TypeScript. `npm run lint` sprawdza kod źródłowy.

Sprawdzono lokalnie import JSON, odczyt bazy i historii, zapis etapu z interfejsu oraz odpowiedzi API 400 dla nieprawidłowych danych i 404 dla brakującego rekordu.

Próba lokalna objęła kompilację, migrację D1, renderowanie panelu, odczyt rekordów demonstracyjnych i zapis zmienionego etapu przez API. Zestawy wyników, identyfikatory firm i konfiguracja konta z projektu źródłowego pozostają poza wydaniem demonstracyjnym.
