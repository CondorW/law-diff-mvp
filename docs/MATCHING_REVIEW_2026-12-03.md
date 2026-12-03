# Prüfung der Zuordnung – 3. Dezember 2026

Die Prüfung bestätigt Fehlzuordnungen und fehlende Entsprechungen im alten Datensatz. Die unter https://diff.lawganized.pro/laws.json ausgelieferten Daten waren bei der Prüfung bytegenau identisch mit dem lokalen Stand vom 23. November 2026. Der Live-Test prüft diesen veröffentlichten Stand. Die Korrektur wird als lokaler Quellcode und Build bereitgestellt; eine Veröffentlichung auf der Domain wurde nicht vorgenommen.

## Ursache

ABGB und StGB wurden bislang allein nach derselben Paragraphennummer zugeordnet. Das ist gerade im Familienrecht und bei verschobenen Strafbestimmungen unzuverlässig. ZPO und StPO verwendeten einen Wortüberlappungswert mit einer festen Schwelle. Er scheiterte unter anderem an altertümlicher Orthographie und unterschiedlichen Regelungsumfängen. Eine fehlende Zuordnung bedeutet jedoch nicht automatisch, dass keine rechtliche Entsprechung existiert.

Das liechtensteinische ABGB enthält im Eherecht den aufgehobenen Sammelblock §§ 44 bis 134. Die Prüfung des Ehebegriffs muss daher das liechtensteinische Ehegesetz einbeziehen. Im Kindschafts-, Vormundschafts- und Erwachsenenvertretungsrecht gibt es zudem erhebliche Unterschiede in Nummerierung, Systematik und Inhalt. Der gesamte Bereich 44–284 kann nicht durch einen festen Nummernversatz korrigiert werden.

## Quellengeprüfte Stichproben

„Teilweise“ bezeichnet einen gemeinsamen Regelungsgegenstand mit abweichendem Umfang. „Parallel“ bezeichnet eine gut nachvollziehbare textliche Entsprechung, keine rechtliche Gleichwertigkeit. Alle nachstehenden Vorschläge benötigen fachliche Freigabe durch die Kanzlei.

| Österreich          | Liechtenstein                   | Ergebnis                                                                                                                          |
| ------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| ABGB § 44           | EheG Art. 1                     | Ehebegriff; teilweise, gesetzesübergreifend                                                                                       |
| ABGB § 90           | EheG Art. 43                    | Eheliche Gemeinschaft, Treue und Beistand; teilweise                                                                              |
| ABGB § 137          | ABGB § 137                      | Passender automatischer Textvorschlag; unveränderte Kontrollstichprobe                                                            |
| ABGB § 138          | ABGB § 137b                     | Kindeswohl; § 138 LI ist ein anderes Thema                                                                                        |
| ABGB § 158          | ABGB § 144                      | Inhalt der Obsorge; teilweise. LI § 158 ist aufgehoben                                                                            |
| ABGB § 177          | Noch keine eindeutige Zuordnung | Kein blindes Pairing mit LI § 177; Systematik der Obsorge fachlich prüfen                                                         |
| ABGB §§ 186 und 187 | ABGB § 177a                     | Gruppenvergleich persönlicher Kontakte; teilweise                                                                                 |
| ABGB § 214          | ABGB § 150                      | Vermögensüberwachung/Rechnungslegung; teilweise                                                                                   |
| ABGB § 268          | Offen                           | Gesetzliche Erwachsenenvertretung darf nicht mit einem Rechtsmittel des Vormunds gleichgesetzt werden                             |
| ABGB § 284          | ABGB § 275                      | Änderung und Beendigung der Kuratel; teilweise                                                                                    |
| ZPO § 19            | ZPO § 19                        | Nebenintervention; die bisherige Schwelle verhinderte den Vergleich                                                               |
| ZPO § 46            | ZPO § 46                        | War im geprüften Live-Datensatz bereits zugeordnet; Regression abgesichert                                                        |
| ZPO § 477           | ZPO § 446                       | War im geprüften Live-Datensatz bereits richtig verschoben zugeordnet; LI § 477 ist keine Entsprechung                            |
| StPO § 246          | StPO § 194                      | Reihenfolge der Beweisaufnahme; nur ein Teil der AT-Regelung                                                                      |
| StPO § 247          | StPO § 195                      | Zeugen-/Sachverständigenvernehmung; erhebliche Einzelunterschiede                                                                 |
| StPO § 398          | StPO § 246                      | Beginn der Rechtswirkungen mit Rechtskraft; parallel                                                                              |
| StGB § 153a         | Offen                           | Geschenkannahme durch Machthaber; LI § 153a betrifft einen anderen Tatbestand                                                     |
| StGB § 153b         | StGB § 153a                     | Förderungsmissbrauch; parallel, unterschiedliche Wertgrenzen/Währungen                                                            |
| StGB § 219          | Offen                           | LI § 219 betrifft pornographische Darstellungen Minderjähriger, LI § 218 Exhibitionismus. Keine direkte Gleichsetzung freigegeben |
| StGB § 220b         | StGB § 220                      | Tätigkeitsverbot; teilweise                                                                                                       |

„Offen“ ist keine Aussage, dass es im gesamten liechtensteinischen Recht keinen verwandten Regelungsgegenstand gibt. Es ist eine bewusste Sperre gegen eine nicht belegte direkte Zuordnung im erschlossenen Korpus.

## Amtliche Belege

Jeder Eintrag in `config/correspondences.json` enthält die konkreten Quellenlinks, einen Prüfvermerk, die betroffenen Bestimmungen und SHA-256-Fingerabdrücke beider Textstände. Die Hauptquellen sind:

- [Österreichisches ABGB](https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10001622), [liechtensteinisches ABGB](https://www.gesetze.li/konso/html/1003001000), [liechtensteinisches EheG](https://www.gesetze.li/konso/html/1974020000).
- [Österreichische ZPO](https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10001699), [liechtensteinische ZPO](https://www.gesetze.li/konso/html/1912009001).
- [Österreichische StPO](https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10002326), [liechtensteinische StPO](https://www.gesetze.li/konso/html/1988062000).
- [Österreichisches StGB](https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10002296), [liechtensteinisches StGB](https://www.gesetze.li/konso/html/1988037000).

## Neue Absicherungen

- Inhaltsbasierte Kandidatensuche mit corpusgewichteten Wörtern, Überschriften und vorsichtiger Orthographieangleichung ausschließlich für die Suche. Originaltexte und Text-Diff bleiben unverändert.
- Paragraphennummern allein erzeugen keine Zuordnung mehr. Ein aktiver Text wird nicht automatisch einem aufgehobenen Textblock zugeordnet.
- Nur gegenseitig eindeutige Favoriten mit ausreichendem Textscore werden automatisch verbunden; andere Kandidaten bleiben zur Prüfung sichtbar. Der Score ist keine Wahrscheinlichkeit juristischer Gleichwertigkeit.
- Quellengeprüfte 1:n-/n:1-Beziehungen werden explizit erfasst. Widersprüchliche oder doppelte Zuordnungen brechen die Aufbereitung ab. Änderungen eines geprüften Textes setzen die Zuordnung auf „veraltet“ und verhindern einen stillen automatischen Ersatz.
- Jede Bestimmung bleibt genau einmal im Vergleich vertreten. Unzugeordnete Texte werden neutral angezeigt, ohne einen vollständigen Löschungs-/Einfügungs-Diff vorzutäuschen.
- Das UI bietet Suche nach `AT 138`, `LI 137b` und Bereichen wie `44–284`, Einzelquellen und einen Filter für unzugeordnete oder prüfbedürftige Fälle.

## Reproduzierbare Prüfung und Grenze

`npm test` prüft Parser, Aktualisierung und Zuordnung einschließlich echter Quelltextauszüge, Gegenbeispiele, Sammelzuordnungen und Änderungen bereits geprüfter Texte. Die neuen Quelltext-Regressionen schlugen vor der Korrektur für ABGB § 138, ZPO § 19, StPO § 398 und StGB §§ 153b und 220b sowie die falschen Nummernpaarungen fehl.

`npm run data:audit` prüft 29 gezielte Positiv-/Negativkontrollen am vollständigen ausgegebenen Datenstand und die Vollständigkeit beider Rechtsordnungen je Gesetz. Ergebnis und die einzelnen Familienrechtsfälle stehen in `static/matching-audit.json`. Diese Checks sind gezielte Regressionen, keine repräsentative Messung der Gesamtgenauigkeit.

Die Stichprobe ersetzt keine vollständige juristische Bearbeitung aller Bestimmungen von ABGB §§ 44–284. Automatische Vorschläge und die verbleibenden offenen Fälle sind ausdrücklich als solche gekennzeichnet. Eine „bombensichere“ automatische Feststellung rechtlicher Entsprechungen kann aus Textähnlichkeit nicht abgeleitet werden.
