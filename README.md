# SafariCrumbCleaner 🍪

Auto-delete cookies and site data when tabs close — a privacy-first Safari rewrite of Cookie AutoDelete.

## Quick Start (macOS)

### 0. Voraussetzungen

- macOS 14+ (Sonoma / Sequoia / Tahoe)
- Xcode 16+ (kostenlos aus dem Mac App Store)
- Safari 18+ (in macOS enthalten)
- Node.js 18+ (für Build)

### 1. Installieren & Bauen

```bash
cd /pfad/zu/safari-crumb-cleaner
npm install
node scripts/build.js
```

→ `dist/` enthält die fertige Extension (gebündelt, minifiziert).

### 2. In Safari installieren (lokal testen)

**Ohne Xcode (App Store Connect ZIP):**
```bash
node scripts/build.js --zip
```
→ `dist.zip` — lade das hoch auf [App Store Connect](https://appstoreconnect.apple.com) unter "Meine Apps → Neues App → macOS → Safari Extension".

Apple packaged & signiert automatisch und macht es zum Test via TestFlight verfügbar.

**Mit Xcode (lokal testen):**
```bash
xcrun safari-web-extension-converter \
  --bundle-identifier com.chrisse.safaricrumbcleaner \
  --macos-only \
  --app-name "SafariCrumbCleaner" \
  --force \
  ./dist
```

Dann in Xcode:
1. Signing → "Sign to run locally"
2. Cmd+R bauen
3. Safari → Develop → "Allow Unsigned Extensions" aktivieren
4. Safari → Einstellungen → Erweiterungen → SafariCrumbCleaner einschalten
5. "Auf jeder Website immer erlauben" auswählen

### 3. Development

```bash
node scripts/build.js --watch
```

→ Baut bei jeder Änderung automatisch neu.

---

## Architektur

```
extension/
├── manifest.json     # MV3 Safari-only
├── storage.js        # Settings + Expressions (browser.storage.local)
├── cleanup.js        # Expression-Matching, Cookie-Löschlogik
├── background.js     # Service Worker (Events, Alarms, Messages)
├── popup/            # Popup-UI (Preact)
├── settings/         # Settings-Seite (Preact)
├── icons/            # SVG Icons
└── _locales/         # i18n (English)
```

### Safari-spezifische Anpassungen

- **Kein `browsingData`** → Site-Data-Cleanup via `scripting.executeScript()` Content Script
- **Kein `cookies.onChanged`** → Badge-Updates nur bei Tab-Wechsel/-Ladung
- **Kein `contextualIdentities`** → Safari kennt keine Container
- **Kein `setTimeout`** → `browser.alarms` (non-persistent background)
- **Kein Redux/React** → Preact 3KB + htm
- **Kein TypeScript/Webpack** → Vanilla JS + esbuild
- **Kein Browser-Detection** → Safari-only

### Permissions

Der Nutzer muss einmalig in Safari-Einstellungen **"Auf jeder Website immer erlauben"** setzen, sonst kann die Extension nur Cookies von einzeln freigegebenen Sites sehen.

---

## License

MIT — based on the original [Cookie-AutoDelete](https://github.com/Cookie-AutoDelete/Cookie-AutoDelete) by Kenny Do and the CAD Team.