# LegalDiff – Österreich / Liechtenstein

Svelte 5, SvelteKit, Tailwind und statischer Adapter bleiben erhalten. Node-Skripte holen konsolidierte amtliche Fassungen über **Firecrawl v2**, parsen sie mit Cheerio und vergleichen sie mit dem vorhandenen `diff-match-patch`. Es sind keine zusätzlichen npm-Abhängigkeiten nötig.

Enthalten: **ABGB, ZPO, StPO und StGB**, jeweils AT und LI.

## Start

Voraussetzung: Node.js 24 und npm.

```sh
npm ci
cp .env.example .env
# FIRECRAWL_API_KEY lokal in .env eintragen
npm run data:plan
npm run data:update
npm run dev
```

Der Key bleibt ausschließlich in der ignorierten `.env` bzw. in der Prozessumgebung. Er gelangt nicht ins Frontend, in Snapshots oder in Logs.

`npm run dev` und `npm run build` verwenden den vorhandenen geprüften Datenstand und machen **keine** API-Aufrufe. Nach einem neuen Checkout ist `static/laws.json` bereits vorhanden. Nach einem frischen Import weiterer Gesetze zuerst `data:update` ausführen.

## Aktualisierung und Kostenkontrolle

```sh
npm run data:plan                          # fällige Quellen anzeigen, kein API-Aufruf
npm run data:update                       # nur Quellen mit abgelaufener 24h-Prüffrist
npm run data:update -- --law StGB          # nur StGB (AT und LI)
npm run data:update -- --force             # sofortige frische Prüfung aller Quellen
npm run data:update -- --ttl-hours 6       # kürzeres Prüfintervall
npm run data:update -- --build             # prüfen, Daten veröffentlichen, statische App bauen
npm run data:watch                         # laufender Prozess: täglich prüfen und lokal bauen
npm run data:fetch                         # Daten aus lokalen Snapshots neu zusammenstellen
npm run data:reparse                       # archiviertes HTML neu parsen, keine API-Aufrufe
```

`data:watch` ist vorbereitet, aber kein Hintergrunddienst wird automatisch installiert oder gestartet. Der Prozess muss laufen, damit regelmäßig geprüft wird. Er kann durch einen vorhandenen Prozessmanager verwaltet werden. Bei einem Fehler endet er mit Exitcode 1; ein Dienst sollte ihn mit Backoff neu starten. Bei statischem Hosting muss das neue `build/` weiterhin über den bestehenden Veröffentlichungsprozess ausgeliefert werden.

Pro fälliger Quelle wird **ein vollständiges konsolidiertes Gesetz** geladen, statt jeden Paragraphen einzeln abzurufen oder die gesamte RIS-/Lilex-Domain zu crawlen: im Normalfall höchstens acht Scrape-Aufrufe pro Prüflauf. HTTP 429 und 5xx werden höchstens zweimal wiederholt; dadurch können zusätzliche Aufrufe entstehen. Innerhalb der lokalen Prüffrist sind es null Aufrufe. Jeder tatsächliche Abruf setzt `maxAge: 0`, damit Firecrawl keine ältere Cache-Fassung liefert. Firecrawl-Credits fallen gemäß dem eigenen Tarif an.

**LLM-Tokenverbrauch für Abrufaufbereitung, Zuordnung und Diff: 0.** Angefordert wird ausschließlich `rawHtml`. Keine Agenten, JSON-Extraktion, Zusammenfassungen, Embeddings oder LLM-gestützte Inhaltsbereinigung. Das große HTML bleibt lokal und wird nicht als Prompt verarbeitet. Firecrawls zusätzlicher Change-Tracking-/Markdown-Output ist dafür nicht erforderlich: lokale SHA-256-Hashes erkennen Änderungen und erhalten eine selbst kontrollierte Historie.

## Datenfluss und Qualität

1. Das erweiterbare Register `config/laws.json` definiert die amtlichen aktuellen AT-/LI-Quellen und einen Mindestumfang. LI-URLs enthalten bewusst keine feste `version`, RIS-URLs kein festes `FassungVom`.
2. Das HTML wird vollständig abgerufen, damit Paragraphenanker und strukturelle Überschriften erhalten bleiben. Parser berücksichtigen Absätze, Listen und Tabellen ohne mehrfaches Einsammeln verschachtelter Inhalte. Nur identifizierte Fußnotenverweise und Screenreader-Dubletten werden entfernt.
3. Die Hauptgesetze werden paragraphenweise erfasst, einschließlich Buchstabenzusätzen und LI-Sammelbezeichnungen wie `29 bis 32` oder `545 und 546`. Solche Sammelbezeichnungen bleiben als eigener Quellblock erhalten; es werden keine nicht belegten Einzeltexte erfunden. RIS-§ 0 ist Kundmachungsmetadaten. Artikel eigenständiger Änderungs-/Einführungsgesetze und LI-Anhänge werden nicht mit Paragraphen des Hauptgesetzes vermischt; deren gesonderte Erschließung ist nicht Bestandteil dieses Registers.
4. Unveränderliche normalisierte Snapshots und komprimierte Originale landen unter `.law-data/`. Das Manifest enthält Quellen, Prüfzeitpunkte, Parser-Versionen, Hashes und hinzugefügte, geänderte sowie entfernte Bestimmungen. Alte Snapshots bleiben verfügbar. `data:reparse` erlaubt Parserverbesserungen anhand der Originale ohne erneuten bezahlten Abruf und ohne einen neuen Prüfzeitpunkt vorzutäuschen.
5. Unveränderte Gesetzespaare verwenden ihren fertigen Vergleich weiter. Bei Änderungen wird die Zuordnung des betroffenen Gesetzes erneut geprüft; identische Textpaare verwenden ihren bisherigen Diff. Das ist nötig, weil eine neue Bestimmung auch bestehende Zuordnungskandidaten mehrdeutig machen kann.
6. Keine gültigen Bestimmungen, fehlende Textcontainer, doppelte IDs, Firecrawl-Warnungen, Unterschreitung des Mindestumfangs oder ein Rückgang um mehr als 10 % stoppen die Übernahme. Ein Abruffehler lässt den bisherigen öffentlichen Datenstand und das aktive Manifest unverändert. Ein exklusiver Lock verhindert parallele Schreiber. Dateien werden über temporäre Dateien und Umbenennung veröffentlicht. Manifest und öffentliche JSON sind zwei Dateien, keine Datenbanktransaktion; ein Prozessabbruch zwischen beiden Veröffentlichungen lässt sich mit `data:fetch` aus dem Manifest beheben.

Die Datenbasis kann über Prüffristen aktuell gehalten werden; sie verspricht keine sofortige Erkennung zwischen zwei Abrufen. Das UI unterscheidet Quellenprüfung und juristische Aussage: `geprüft` bezeichnet den Abrufzeitpunkt, nicht das Inkrafttreten. Ein Fassungsdatum wird separat gespeichert, wenn es aus dem Dokument zuverlässig auslesbar ist. Alte manuelle `data-raw/`-Dateien werden nur bei fehlendem Snapshot für die drei bisherigen Gesetze als ausdrücklich ungeprüfte Altdaten verwendet.

## Zuordnung und Diff

- ABGB und StGB: Zuordnung nach gleicher Paragraphenbezeichnung. Das UI nennt diese Methode ausdrücklich; gleiche Nummern sind kein Beweis rechtlicher Gleichwertigkeit.
- ZPO und StPO: deterministische Wortähnlichkeit mit mindestens 65 %, mindestens zwölf Wörtern und mindestens acht Prozentpunkten Abstand zum nächsten Kandidaten in **beiden** Richtungen. Nur eindeutige gegenseitige Favoriten werden gepaart, unabhängig von der Reihenfolge. Das sind lexikalische Vorschläge, keine semantische oder juristische Bewertung. Die Schwellen sind konservative technische Vorgaben und noch nicht an einer juristisch annotierten Referenzsammlung kalibriert.
- Unzugeordnete AT- **und** LI-Bestimmungen bleiben sichtbar. Eine fehlende Zuordnung behauptet nicht, dass rechtlich kein Äquivalent existiert. 1:n-/n:1-Zuordnungen werden nicht automatisch behauptet.
- Der Wort-Diff erhält Originalschreibweisen, Zahlen und Satzzeichen. `ß`/`ss` wird nur zur Kandidatensuche vereinheitlicht. Ein Platzhaltertext wird niemals als Gesetzestext verglichen. HTML wird vor der Anzeige maskiert.

## Weitere Gesetze

Ein neues Objekt in `config/laws.json` mit `id`, `title`, `matchStrategy` (`id` oder `lexical`), `sources.at` und `sources.li` ergänzen. Jede Quelle benötigt eine aktuelle amtliche URL und eine plausible `minProvisions`-Grenze. Anschließend `npm run data:update` ausführen. Die aktuellen Adapter sind für paragraphengegliederte Hauptgesetze vorgesehen. Rein artikelgegliederte Gesetze benötigen einen expliziten Adapter und einen eigenen Namespace; unbekannte Paragraphenbezeichnungen brechen ab.

## Prüfung

```sh
npm test
npm run check
npm run lint
npm run build
```

Die Node-Tests unter `scripts/tests/` prüfen Parser, verschachtelte Aufzählungen, Sammelaufhebungen, HTML-Maskierung, Zahlen-/Schreibweisendiffs, konservative Zuordnung, beidseitige Vollständigkeit, Cache/TTL, Änderungsnachweise, Offline-Reparsing, Teilfehler, Sperren und die Firecrawl-Anfrageparameter. Sie benötigen weder Netzwerk noch API-Key. Frontend-Typprüfung und CLI-Laufzeittests sind getrennt.

## Quellen und Schnittstelle

- [Firecrawl Scrape API](https://docs.firecrawl.dev/api-reference/endpoint/scrape)
- [Firecrawl Cache- und Inhaltsoptionen](https://docs.firecrawl.dev/advanced-scraping-guide)
- [RIS Bundesrecht](https://www.ris.bka.gv.at/Bundesrecht/)
- [Lilex konsolidiertes Recht](https://www.gesetze.li/konso)
