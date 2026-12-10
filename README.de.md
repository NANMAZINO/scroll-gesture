<div align="center">

<img src="icons/icon-128.png" width="72" height="72" alt="Scroll Gesture Symbol" />

# Scroll Gesture

**Schnelle Rechtsklick-Mausgesten und Zoom ohne Layout-Umbruch für Chromium-Browser.**

![Manifest V3](https://img.shields.io/badge/Manifest-V3-1557b0?style=flat-square)
![Version](https://img.shields.io/badge/Version-1.1.0-2d6a4f?style=flat-square)
![Permissions](https://img.shields.io/badge/Permissions-storage%20only-495057?style=flat-square)
![Languages](https://img.shields.io/badge/UI-EN%20%7C%20KO%20%7C%20JA%20%7C%20ZH%20%7C%20ES%20%7C%20DE-6c757d?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0f766e?style=flat-square)

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [Español](README.es.md) | **Deutsch**

</div>

---

## Highlights

- **Rechtsklick-Mausgesten**: Scrollen, Navigieren und Tab-Steuerung mit 10 anpassbaren Gestenmustern.
- **Zoom ohne Layout-Umbruch**: Fließender `Strg + Mausrad`-Zoom (50% bis 300%) um den Cursor ohne Umbruch des Seitenlayouts.
- **Sofortiges automatisches Speichern**: Jede Änderung im Popup wird automatisch gespeichert und sofort in offenen Tabs aktiv.
- **Minimalistisch & datensparsam**: Keine externen Abhängigkeiten, nur `storage`-Berechtigung und keinerlei Netzwerkzugriffe.

## Installation

1. Lade `scroll-gesture.zip` aus dem [aktuellen Release](https://github.com/NANMAZINO/scroll-gesture/releases/latest) herunter und entpacke das Archiv (enthält nur die Laufzeitdateien der Erweiterung), oder klone dieses Repository:
   ```bash
   git clone https://github.com/NANMAZINO/scroll-gesture.git
   ```
2. Öffne `chrome://extensions` in Chrome, Edge, Brave oder einem anderen Chromium-Browser.
3. Aktiviere oben rechts den **Entwicklermodus**.
4. Klicke auf **Entpackte Erweiterung laden** und wähle den entpackten Ordner (oder den geklonten `scroll-gesture`-Ordner).

## Standardgesten

Halte die rechte Maustaste gedrückt, ziehe in die gewünschte Richtung und lasse los, um die Aktion auszuführen.

| Geste | Richtung | Standardaktion |
| :---: | --- | --- |
| <kbd>↑</kbd> | Hoch | Nach oben |
| <kbd>↓</kbd> | Runter | Nach unten |
| <kbd>←</kbd> | Links | Zurück |
| <kbd>→</kbd> | Rechts | Vorwärts |
| <kbd>↑↓</kbd> | Hoch → Runter | Neu laden |

> [!TIP]
> - **Geste abbrechen**: Ändere ein zweites Mal die Richtung (3. Richtung) oder lasse auf einem nicht zugewiesenen Muster los, um abzubrechen.
> - **Normales Kontextmenü**: Ein kurzer Rechtsklick unterhalb des Mindest-Ziehabstands (Standard `30px`) öffnet das gewohnte Kontextmenü.

## Gesten anpassen

Öffne das Popup über das Erweiterungssymbol und wechsle zum Tab **Gesten**, um die 10 vordefinierten Muster zu belegen:

- **4 Grundrichtungen**: <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>
- **6 Richtungswechsel**: <kbd>↑↓</kbd> <kbd>↓↑</kbd> <kbd>↓→</kbd> <kbd>↓←</kbd> <kbd>↑→</kbd> <kbd>↑←</kbd>

| Kategorie | Verfügbare Aktionen |
| --- | --- |
| **Scrollen** | Nach oben, Nach unten |
| **Navigation** | Zurück, Vorwärts, Neu laden |
| **Tabs** | Tab schließen, Neuer Tab, Vorheriger Tab, Nächster Tab, Tab duplizieren |
| **Sonstiges** | Deaktiviert (einzelnes Muster abschalten) |

Mit **Zurücksetzen** stellst du die Standardbelegung wieder her. Alle Änderungen werden automatisch gespeichert und sofort angewendet.

## Zoom ohne Layout-Umbruch

Zoome um die Cursor-Position hinein oder heraus, ohne das Seitenlayout umzubrechen.

| Tastenkombination | Aktion |
| --- | --- |
| <kbd>Strg</kbd> + <kbd>Mausrad hoch / runter</kbd> | Zoom zwischen 50% und 300% in 10%-Schritten |
| <kbd>Strg</kbd> + <kbd>Mittelklick</kbd> | Sofort auf 100% zurücksetzen |
| <kbd>Strg</kbd> + <kbd>0</kbd> | Sofort auf 100% zurücksetzen |

## Allgemeine Einstellungen

Konfiguriere das Verhalten im Tab **Allgemein**:

| Einstellung | Beschreibung |
| --- | --- |
| **Hauptschalter** | Pausiert oder aktiviert die Erweiterung global über die Kopfzeile |
| **Sprache** | Erkennt standardmäßig die Browsersprache automatisch (Fallback: Englisch) oder lässt Englisch, Koreanisch, Japanisch, Chinesisch (vereinfacht), Spanisch und Deutsch manuell wählen |
| **Auf dieser Website deaktivieren** | Schließt die aktuelle Domain lokal aus; Ausnahmen lassen sich einzeln entfernen |
| **Mindest-Ziehabstand** | Legt die Erkennungsschwelle von `10` bis `100px` in `5px`-Schritten fest (Standard `30px`) |
| **Scroll-Ziel** | Scrollt die gesamte Seite oder den nächsten scrollbaren Bereich unter dem Cursor (inkl. Shadow DOM) |
| **Strg + Mausrad-Zoom** | Schaltet den Cursor-Zoom ohne Layout-Umbruch ein oder aus |
| **Gesten-Anzeige** | Schaltet Ziehspur und zentrales Aktions-Badge unabhängig ein oder aus |

## Datenschutz & Berechtigungen

- **Nur Speicherzugriff**: Nutzt ausschließlich die Berechtigung `storage` für lokale Einstellungen in `chrome.storage.local`.
- **Keine Netzwerkaufrufe**: Keine Analysen, Telemetrie, externen Anfragen oder dynamische Code-Ausführung (`eval` / `new Function`).
- **HTTP/HTTPS-Bereich**: Content-Skripte laufen nur auf `http://*/*`- und `https://*/*`-Seiten.

## Entwicklung & Tests

Benötigt Node.js 18+ (keine externen Pakete erforderlich):

```bash
node --test tests/*.test.js
```

Die Testsuite prüft die Gesten-Engine, die Popup-Oberfläche, Integrationsabläufe, Eigenschafts-Invarianten sowie statische MV3-Sicherheitsrichtlinien.

> [!NOTE]
> - Browser-Erweiterungen funktionieren nicht auf internen Seiten (`chrome://`, `edge://`), in Extension-Stores oder auf lokalen `file://`-Seiten.
> - Das Ziehen über eine `iframe`-Grenze hinweg kann die Gestenerkennung durch Browser-Event-Isolation unterbrechen.

## Lizenz

Lizenziert unter der [MIT-Lizenz](LICENSE).
