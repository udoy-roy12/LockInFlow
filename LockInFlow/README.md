# Focusflow Pomodoro

A local-first Manifest V3 Chrome extension. Timer settings and completed focus sessions are stored in `chrome.storage.local` and are not sent to a server.

## Load in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this folder.
4. Pin **Focusflow Pomodoro** from the Extensions menu for easy access.

The timer continues when the popup closes. Chrome notifications alert you when a focus or break timer finishes. Select **Your progress** for today's totals, the last seven days, and recent completed focus sessions.

## Prepare a Web Store upload

Create a ZIP containing `manifest.json`, `background.js`, `popup.html`, `popup.css`, `popup.js`, and `icons/icon128.png` at the archive root. Do not include this README in the extension upload.

Before submitting, add store listing screenshots and promotional assets, complete the Chrome Web Store privacy and permissions disclosures, and review the current developer dashboard requirements. Publishing requires a Chrome Web Store developer account and an authorized user to submit and confirm the listing; this project cannot publish without that account access.
