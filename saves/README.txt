Exported 2026-12-26 from browser localStorage at http://127.0.0.1:8080/.
Keys: ekonomka.guest.v2, ekonomka.radar-pool.v1.
Household data lives in localStorage, not in the repo.
To restore in the same browser origin, set localStorage.setItem(key, JSON.stringify(parsed)).
IndexedDB was not used for this household snapshot.

How to export again from the browser (same origin as the app):
1. Open the app, then DevTools → Application → Local Storage.
2. Copy ekonomka.guest.v2 and ekonomka.radar-pool.v1 into JSON files in this folder.
3. Application → IndexedDB: Ekonomka does not keep the household there. If a database appears, export each store as JSON.
4. Session storage key ekonomka.guestEntry only marks the current guest tab and is not the household ledger.
