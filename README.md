# arbeids_dash

Mobilvennlig lønnsoversikt for vakter. Nettsiden ligger i `docs/` og kan publiseres som en Progressive Web App (PWA) med GitHub Pages.

## Publisering

1. Push endringene til `main` på GitHub.
2. Åpne repoets **Settings → Pages**, og velg **GitHub Actions** som kilde.
3. Når workflowen er ferdig, åpner du URL-en som vises under **Deployments → github-pages**.
4. På mobilen velger du **Legg til på Hjem-skjerm** / **Installer app** fra nettlesermenyen.

Workflowen publiserer bare `docs/`, ikke notebooken eller andre repo-filer.

## Personvern og bruk

- Skjermbilder leses i nettleseren; de lastes ikke opp til GitHub eller en app-server.
- Bare vaktens dato, klokkeslett og overtid-merking lagres lokalt i nettleseren på enheten.
- OCR kan ta feil. Kontroller eller rediger vaktene før du bruker lønnsanslaget.
- Overtid må merkes manuelt. Satsene kan justeres under **Lønnsinnstillinger**.
- Netto er et grovt anslag basert på innstillingene, ikke en lønnsslipp eller skatteberegning.
- OCR-motor og norsk språkmodell hentes fra jsDelivr når bildeopplasting brukes.

## Lokal test

Kjør testene med `npm test`. For å teste nettsiden lokalt, start en statisk webserver fra repo-roten, for eksempel `python -m http.server 8000`, og åpne `http://localhost:8000/docs/`.
