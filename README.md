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

Pro fälliger Quelle wird **ein vollständiges konsolidiertes Gesetz** geladen, statt jeden Paragraphen einzeln abzurufen oder die gesamte RIS-/Lilex-Domain zu crawlen: im Normalfall höchstens neun Scrape-Aufrufe pro Prüflauf. HTTP 429 und 5xx werden höchstens zweimal wiederholt; dadurch können zusätzliche Aufrufe entstehen. Innerhalb der lokalen Prüffrist sind es null Aufrufe. Jeder tatsächliche Abruf setzt `maxAge: 0`, damit Firecrawl keine ältere Cache-Fassung liefert. Firecrawl-Credits fallen gemäß dem eigenen Tarif an.

**LLM-Tokenverbrauch für Abrufaufbereitung, Zuordnung und Diff: 0.** Angefordert wird ausschließlich `rawHtml`. Keine Agenten, JSON-Extraktion, Zusammenfassungen, Embeddings oder LLM-gestützte Inhaltsbereinigung. Das große HTML bleibt lokal und wird nicht als Prompt verarbeitet. Firecrawls zusätzlicher Change-Tracking-/Markdown-Output ist dafür nicht erforderlich: lokale SHA-256-Hashes erkennen Änderungen und erhalten eine selbst kontrollierte Historie.

## Datenfluss und Qualität

1. Das erweiterbare Register `config/laws.json` definiert die amtlichen aktuellen AT-/LI-Quellen und einen Mindestumfang. LI-URLs enthalten bewusst keine feste `version`, RIS-URLs kein festes `FassungVom`.
2. Das HTML wird vollständig abgerufen, damit Paragraphenanker und strukturelle Überschriften erhalten bleiben. Parser berücksichtigen Absätze, Listen und Tabellen ohne mehrfaches Einsammeln verschachtelter Inhalte. Nur identifizierte Fußnotenverweise und Screenreader-Dubletten werden entfernt.
3. Die Hauptgesetze werden paragraphenweise erfasst, einschließlich Buchstabenzusätzen und LI-Sammelbezeichnungen wie `29 bis 32` oder `545 und 546`. Solche Sammelbezeichnungen bleiben als eigener Quellblock erhalten; es werden keine nicht belegten Einzeltexte erfunden. RIS-§ 0 ist Kundmachungsmetadaten. Artikel eigenständiger Änderungs-/Einführungsgesetze und LI-Anhänge werden nicht mit Paragraphen des Hauptgesetzes vermischt; deren gesonderte Erschließung ist nicht Bestandteil dieses Registers.
4. Unveränderliche normalisierte Snapshots und komprimierte Originale landen unter `.law-data/`. Das Manifest enthält Quellen, Prüfzeitpunkte, Parser-Versionen, Hashes und hinzugefügte, geänderte sowie entfernte Bestimmungen. Alte Snapshots bleiben verfügbar. `data:reparse` erlaubt Parserverbesserungen anhand der Originale ohne erneuten bezahlten Abruf und ohne einen neuen Prüfzeitpunkt vorzutäuschen.
5. Unveränderte Gesetzespaare verwenden ihren fertigen Vergleich weiter. Bei Änderungen wird die Zuordnung des betroffenen Gesetzes erneut geprüft; identische Textpaare verwenden ihren bisherigen Diff. Das ist nötig, weil eine neue Bestimmung auch bestehende Zuordnungskandidaten mehrdeutig machen kann.
6. Keine gültigen Bestimmungen, fehlende Textcontainer, doppelte IDs, Firecrawl-Warnungen, Unterschreitung des Mindestumfangs oder ein Rückgang um mehr als 10 % stoppen die Übernahme. Ein Abruffehler lässt den bisherigen öffentlichen Datenstand und das aktive Manifest unverändert. Ein exklusiver Lock verhindert parallele Schreiber. Dateien werden über temporäre Dateien und Umbenennung veröffentlicht. Manifest und öffentliche JSON sind zwei Dateien, keine Datenbanktransaktion; ein Prozessabbruch zwischen beiden Veröffentlichungen lässt sich mit `data:fetch` aus dem Manifest beheben.

Die Datenbasis kann über Prüffristen aktuell gehalten werden; sie verspricht keine sofortige Erkennung zwischen zwei Abrufen. Das UI unterscheidet Quellenprüfung und juristische Aussage: `geprüft` bezeichnet den Abrufzeitpunkt, nicht das Inkrafttreten. Ein Fassungsdatum wird separat gespeichert, wenn es aus dem Dokument zuverlässig auslesbar ist. Alte manuelle `data-raw/`-Dateien werden nur bei fehlendem Snapshot für die drei bisherigen Gesetze als ausdrücklich ungeprüfte Altdaten verwendet.

## Zuordnung, Quellenprüfung und Diff

Alle vier Gesetzespaare nutzen eine inhaltsgestützte Kandidatensuche. Eine gleiche Paragraphennummer reicht nicht aus. Gewichtet werden unterscheidungskräftige Wörter des jeweiligen Korpus (TF-IDF/Cosinus), Überschriften und normalisierte historische Schreibweisen. Die Nummer ist erst bei vorhandener Inhaltsevidenz ein schwaches Zusatzsignal. Ungeprüfte Vorschläge werden nur bei gegenseitig eindeutigen Favoriten verbunden (Textscore mindestens 0,74, Abstand mindestens 0,06, mindestens drei gemeinsame Wortstämme). Diese technischen Schwellen sind nicht juristisch kalibriert; ein Textscore ist keine Wahrscheinlichkeit rechtlicher Gleichwertigkeit.

Für quellengeprüfte Ausnahmen enthält `config/correspondences.json` nachvollziehbare Quellen, Prüfdaten, exakte Textfingerabdrücke und explizite 1:n-/n:1-Beziehungen. Die Einträge sind Vergleichsvorschläge mit offener juristischer Freigabe. Geänderte Texte machen sie ungültig und sichtbar prüfbedürftig. Überschneidende Nachweise werden abgelehnt. Ein Regelvermerk ohne LI-Ziel verhindert eine unbelegte direkte Zuordnung, behauptet aber nicht die Abwesenheit verwandter Regelungen im gesamten LI-Recht.

Das liechtensteinische Ehegesetz wird als zusätzliche, artikelgegliederte Quelle für den ABGB-Vergleich erschlossen. Seine Schlüssel sind ausdrücklich mit `EheG/art:` abgegrenzt. Unzugeordnete AT- und LI-Bestimmungen bleiben sichtbar, ohne einen Löschungs-/Einfügungs-Diff zu erzeugen. Kandidaten, Einzelquellen, Textsuche und ein Prüfbedarfsfilter unterstützen die Kanzlei bei der fachlichen Kontrolle.

Der Wort-Diff erhält die Originaltexte in den Quellspalten. Für die Diffmarkierungen werden ausschließlich die 571 expliziten Wortpaare der [konservativen Schreibvariantentabelle](docs/ORTHOGRAPHY_COMPARISON.md) und eindeutig erkannte gleich nummerierte Absatzformate wie `(1)`/`1)` vereinheitlicht. Zahlen, Verneinungen, Satzzeichen, unklare Schreibweisen und unterschiedliche Rechtsbegriffe bleiben Unterschiede. Stemming wird im Diff nicht verwendet. Die Anzeige nennt ausgeblendete Varianten und kennzeichnet eine Übereinstimmung als „Textgleich nach Abgleich“. HTML wird weiterhin maskiert. Die Tabelle ist in `config/orthography.json` editierbar; nach einer Änderung genügt `npm run data:fetch`, ohne neue API-Aufrufe. Der gesamte Ablauf benötigt weiterhin keine LLM-Token.

Die konkreten Stichproben, offenen Fragen und amtlichen Quellen dokumentiert [der Prüfbericht](docs/MATCHING_REVIEW_2026-12-03.md). `npm run data:audit` prüft die erwarteten Ergebnisse am tatsächlichen Gesamtdatensatz und erzeugt `static/matching-audit.json`, einschließlich einer Liste der Familienrechtsfälle. Der Audit ist keine allgemeine Genauigkeitsgarantie.

## Weitere Gesetze

Ein neues Objekt in `config/laws.json` mit `id`, `title`, `matchStrategy` (`hybrid`), `sources.at` und `sources.li` ergänzen. Jede Quelle benötigt eine aktuelle amtliche URL und eine plausible `minProvisions`-Grenze. Anschließend `npm run data:update` ausführen. Die aktuellen Adapter sind für paragraphengegliederte Hauptgesetze vorgesehen. Zusätzliche Quellen stehen unter `sources.at.additional` bzw. `sources.li.additional` mit eigener `id`, URL, `kind` (`par` oder `art`) und Mindestumfang. Der LI-Adapter unterstützt artikelgegliederte Quellen mit eigenem Namespace; unbekannte Bezeichnungen und doppelte Schlüssel brechen ab.

## Prüfung

```sh
npm test
npm run check
npm run data:audit
npm run lint
npm run build
```

Die Node-Tests unter `scripts/tests/` prüfen Parser, verschachtelte Aufzählungen, Sammelaufhebungen, HTML-Maskierung, Zahlen-/Schreibweisendiffs, konservative Zuordnung, beidseitige Vollständigkeit, Cache/TTL, Änderungsnachweise, Offline-Reparsing, Teilfehler, Sperren und die Firecrawl-Anfrageparameter. Sie benötigen weder Netzwerk noch API-Key. Frontend-Typprüfung und CLI-Laufzeittests sind getrennt.

## Quellen und Schnittstelle

- [Firecrawl Scrape API](https://docs.firecrawl.dev/api-reference/endpoint/scrape)
- [Firecrawl Cache- und Inhaltsoptionen](https://docs.firecrawl.dev/advanced-scraping-guide)
- [RIS Bundesrecht](https://www.ris.bka.gv.at/Bundesrecht/)
- [Lilex konsolidiertes Recht](https://www.gesetze.li/konso)
