# Exercize All

App web progressiva (PWA) per allenarsi a corpo libero, correre, fare esercizi di Kegel e usare timer da palestra. Interfaccia interamente in italiano, funziona offline e non richiede account, server o installazioni da store.

URL: https://basoxxx.github.io/exercize-all/

## Funzionalità

- **Allenamenti a corpo libero**: libreria di esercizi con figure animate, piano settimanale personalizzato e progressione automatica.
- **Player guidato**: timer di lavoro/recupero, segnali sonori, istruzioni vocali in italiano, schermo sempre acceso.
- **Corsa**: programmi a intervalli con tracciamento GPS (a schermo acceso).
- **Kegel**: sessioni guidate a livelli.
- **Timer**: intervalli (HIIT/Tabata), conto alla rovescia e cronometro.
- **Progressi**: anelli giornalieri, serie di giorni consecutivi, record personali, traguardi e statistiche.
- **Impostazioni**: suoni, voce, vibrazione (dove disponibile), promemoria, esportazione/importazione backup.

## Installazione

### iPhone (Safari, iOS 16 o successivo)

1. Apri https://basoxxx.github.io/exercize-all/ in **Safari** (non in altri browser).
2. Tocca **Condividi** (il quadrato con la freccia).
3. Scegli **Aggiungi alla schermata Home** e conferma.
4. Apri l'app dall'icona sulla Home: si avvia a schermo intero.

Note iPhone:
- I dati salvati dall'app installata sulla Home sono **separati** da quelli di Safari (`localStorage` distinto in modalità standalone). Se hai provato l'app in Safari prima di installarla, i dati non si trasferiscono: usa **Impostazioni, Esporta backup** in Safari e **Importa backup** nell'app installata.
- La vibrazione non è supportata su iOS; le notifiche funzionano solo nell'app installata e solo mentre è aperta.
- Per l'audio e la voce, tocca lo schermo almeno una volta prima di avviare l'allenamento (restrizione di iOS). Tieni disattivato l'interruttore silenzioso se vuoi sentire i suoni.
- Il GPS si ferma se lo schermo si blocca: durante la corsa tieni lo schermo acceso.

### Android (Chrome)

1. Apri l'URL in Chrome.
2. Menu (tre puntini), poi **Installa app** (o **Aggiungi a schermata Home**).

## Pubblicazione su GitHub Pages (configurazione una tantum)

Il workflow `.github/workflows/pages.yml` pubblica il sito. Una sola volta:

1. Repository, **Settings, Pages, Source: GitHub Actions**.
2. Se pubblichi dal branch `claude/cool-noether-ueavjd`, consentilo in **Settings, Environments, github-pages** (Deployment branches and tags), aggiungendo la regola per quel branch.
3. In alternativa, fai il merge in `main`: è già consentito di default.

Il sito sarà disponibile su https://basoxxx.github.io/exercize-all/.

## Privacy

Tutti i dati (profilo, piano, allenamenti, progressi) restano **solo sul tuo dispositivo**, nel `localStorage` del browser. Nessun account, nessun tracciamento, nessun invio a server. La posizione GPS è usata solo durante la corsa e non viene trasmessa. Cancellare i dati del sito o disinstallare l'app elimina i dati: esporta regolarmente un backup da Impostazioni.

## Avvertenza

Questa app non fornisce consigli medici. Consulta un medico prima di iniziare un programma di allenamento, soprattutto in caso di patologie, gravidanza o infortuni. Interrompi l'esercizio in caso di dolore o malessere.

## Sviluppo e test

Nessuna build e nessuna dipendenza: HTML, CSS e moduli JavaScript puri. Per provare in locale servi la cartella con un server statico (es. `python3 -m http.server`) e apri la pagina.

Test (unitari e smoke test con Playwright, server sulla porta 4190):

```
bash tests/run.sh
```

Specifica completa in `docs/SPEC.md`.
