# Analiză Economică — verificare firme și PFA

Site static (HTML + CSS + JavaScript, fără server și fără dependențe) pentru verificarea activității societăților comerciale și a PFA din România.

## Funcții
- **Verificare CUI** — interogare a serviciului web public ANAF (Registrul TVA v9): denumire, adresă, stare, inactiv/radiat, TVA, TVA la încasare, split TVA, RO e-Factura, CAEN.
- **Comparație între firme** — 2–8 firme alese după CUI sau denumire, pe până la 12 exerciții (ANAF publică bilanțuri din 2014): toți cei 20 de indicatori publicați de ANAF, indicatori derivați cu formula afișată, percentila fiecărei firme în sectorul CAEN, verificări de coerență și semnale de risc (capitaluri negative, activ net sub ½ din capitalul social, pierderi repetate, bilanțuri lipsă, inactivi/radiați), grafice multianuale, link la sursa ANAF pentru fiecare cifră, export CSV (date brute și tabel comparativ) și JSON cu răspunsurile ANAF originale, link partajabil `#compara?c=CUI1,CUI2&ani=2021-2025`.
- **Analiză financiară** — încărcare bilanț publicat de ANAF (N și N-1) sau completare manuală; lichiditate, solvabilitate, îndatorare, rentabilitate, rotație, scor Altman Z″, semnale de alertă.
- **Calculator PFA** — impozit 10%, CAS 25%, CASS 10% în sistem real, plafoane 6/12/24/72 salarii minime (2026: salariu minim de referință 4.050 lei).
- **Checklist due diligence** — salvat local în browser, tipăribil.
- **Validări** — cifra de control CUI, IBAN (mod 97) cu banca emitentă.
- **Resurse oficiale** — ANAF, MFinanțe, ONRC, portal.just.ro, Monitorul Oficial, legislație.

## Publicare pe GitHub Pages
Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`.

## Notă
Dacă ANAF blochează cererile directe din browser (CORS), site-ul afișează linkuri oficiale și permite lipirea manuală a răspunsului JSON al bilanțului.
Instrumentele au scop informativ și nu înlocuiesc opinia unui specialist.

## Căutarea după denumire (folderul `firme/`)
ANAF nu oferă căutare după nume, așa că site-ul folosește un index static nume → CUI construit din datele deschise ONRC (data.gov.ro): doar societățile (fără PFA / II / IF) și fără firmele radiate.
- Se generează cu `python3 scripts/build_firme.py` și se actualizează lunar prin workflow-ul `.github/workflows/firme.yml` („Index firme ONRC”).
- Prima rulare: GitHub → Actions → „Index firme ONRC” → *Run workflow*. Până atunci, fila Comparație funcționează după CUI și afișează un mesaj la căutarea după nume.
- Dacă data.gov.ro își schimbă structura, se pot fixa sursele în workflow cu variabilele `ONRC_URL_FIRME`, `ONRC_URL_STARE`, `ONRC_URL_NOMENCLATOR`.
- Căutarea pornește de la primul cuvânt semnificativ al denumirii („omv petrom”, nu „petrom”).
