# Kiwi Go Tracker — PWA

Tracker personale PWA, progettato per smartphone. Include profilo locale, configuratore 3D procedurale con modello sottile in metallo e serbatoio superiore traslucido, registrazioni giornaliere, cooldown, calendario, heatmap, storico pod e stime di spesa.

## Avvio locale

1. Estrai la cartella.
2. Su Windows fai doppio clic su `start-local.bat` (richiede Python 3). In alternativa esegui `python -m http.server 8000` nella cartella.
3. Apri `http://localhost:8000`.

## Installazione PWA

Pubblica l'intera cartella su un hosting HTTPS. Apri l'URL dal browser del telefono e scegli **Installa app** su Android oppure **Condividi → Aggiungi alla schermata Home** su iOS.

## Database: serve?

Per provare l'app su un solo browser non serve creare un database esterno: i profili, le registrazioni e lo storico sono salvati in `localStorage`. Il login attuale è un profilo locale dimostrativo, non un account utilizzabile da più dispositivi; cancellando i dati del browser si possono perdere anche le registrazioni. La password viene derivata con PBKDF2 prima del salvataggio, ma gli altri dati locali non sono cifrati.

Per utenti reali, sincronizzazione tra iPhone e Android, backup e accesso multi-dispositivo è consigliabile un backend. **Supabase** è una scelta semplice: autenticazione gestita, database PostgreSQL e Row Level Security. Struttura minima suggerita: `profiles`, `devices`, `puff_logs`, `pods` e `user_settings`. Ogni tabella contenente dati personali deve avere policy che permettano a un utente di leggere e modificare solo le proprie righe. Le chiavi segrete del backend non vanno mai inserite nel codice frontend.

## Note tecniche

- Three.js (r170) è incluso in `vendor/` e caricato solo nel configuratore: nessun CDN, funziona offline. Se WebGL non è disponibile compare un modello grafico SVG di ripiego.
- Tema: chiaro di default; si cambia con l'icona sole/luna in alto oppure in *Pod e spese → Impostazioni → Tema* (Chiaro / Scuro / Auto). La scelta è salvata sul dispositivo.
- I font (Bricolage Grotesque, Instrument Sans) sono in `fonts/`, nessuna richiesta a Google Fonts.
- Il modello 3D è illustrativo e non è un file CAD o una replica dimensionale certificata del prodotto.
- La stima di circa 1.000 tiri per pod è un valore configurabile di riferimento, non una misura reale.
- Il tracker è pensato per osservare e ridurre gradualmente un comportamento, non per suggerire un livello sicuro di consumo. Le stime non sono cliniche.

## File principali

- `index.html`, `styles.css`: shell e UI (tema chiaro/scuro; `theme.css` non serve più)
- `palette.js`: colori di corpo e gusti condivisi tra UI e modello 3D
- `app.js`: profili e logica funzionale
- `three-scene.js`: scena Three.js, modello procedurale, luci da studio, viste (Intero / Pod / Profilo)
- `vendor/`, `fonts/`: three.js e font locali
- `manifest.json`, `service-worker.js`: installazione PWA e cache offline
- `icons/`: logo, icone SVG e icone PWA

## Installazione come app (PWA)

Per essere installabile l'app deve essere servita in **HTTPS** (o da `localhost`). Aprendola dal telefono con un indirizzo di rete locale tipo `http://192.168.x.x:8000` il service worker non parte e Chrome non propone l'installazione.

- Pubblicazione gratuita in HTTPS: GitHub Pages, Netlify, Cloudflare Pages o Vercel (basta caricare la cartella).
- Android/Chrome: compare il pulsante **Installa** in alto; se il browser non lo propone, l'app mostra le istruzioni (menu ⋮ → Installa app).
- iPhone/iPad: Apple non supporta `beforeinstallprompt`. Il pulsante **Installa** apre una guida (Condividi → Aggiungi alla schermata Home).
- Dai browser integrati (Instagram, Facebook, TikTok) non si può installare: la guida invita ad aprire il link in Safari/Chrome.

## Note di design

- Vetro (liquid glass): token `--glass-*` in `styles.css`, usato da barra superiore, navigazione, selettore vista, toast e sheet.
- Le miniature del dispositivo in Oggi e Pod sono render del modello 3D reale, generati una volta e messi in cache sul dispositivo (con disegno SVG di ripiego se WebGL non c'è).
- Animazioni rispettano `prefers-reduced-motion`.
