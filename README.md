# 🎅 Babbo Natale Segreto

PWA installabile (Android e iPhone). Ogni persona entra nel proprio gruppo con una **chiave**, crea il profilo
(interessi, wishlist, budget **massimo 20 €**) e dopo il sorteggio scopre a chi fare il regalo.
L'**organizzatore** ha una pagina riservata (`admin.html`) per creare gruppi, vedere l'avanzamento e sorteggiare.
Gli abbinamenti restano segreti: nemmeno l'admin può leggerli.

## Configurazione (una volta, circa 10 minuti, gratis)

1. Crea un progetto su [supabase.com](https://supabase.com) (piano Free).
2. **SQL Editor** → incolla ed esegui tutto `backend/schema.sql`, poi `backend/002_regole_coppie.sql` `backend/003_foto.sql` `backend/004_voti.sql` `backend/005_tavernetta.sql` `backend/006_link_accesso.sql` `backend/007_admin_profilo.sql` e `backend/008_wrap.sql`.
3. **Authentication → Providers → Email**: lascia attivo, ma disattiva "Allow new users to sign up".
4. **Authentication → Users → Add user**: crea il *tuo* utente (email + password, "Auto confirm").
5. Nel SQL Editor autorizzati come admin (con la tua email):
   ```sql
   insert into public.admins select id from auth.users where email = 'LA-TUA-EMAIL';
   ```
6. **Project Settings → API**: copia *Project URL* e la chiave *anon / publishable* dentro `config.js`
   (sono dati pensati per essere pubblici: la protezione è nello schema SQL).
7. Commit e push su `main`.

## Pubblicazione

GitHub → Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
L'app sarà su `https://<utente>.github.io/babbo-natale-segreto/`, l'area organizzatore su `.../admin.html`.

## Uso

- **Tu** apri `admin.html`, accedi, crei un gruppo e invii l'invito (link con chiave già inserita).
- **Gli altri** aprono il link (o l'app installata), inseriscono nome e profilo.
- Nella scheda del gruppo puoi scrivere le **regole** (data e luogo dello scambio, indicazioni) che tutti vedono, e **bloccare coppie** che non devono pescarsi a vicenda.
- Chi ha completato interessi e lista dei desideri può entrare nella **🪵 Tavernetta**: uno chalet con camino dove sono appese le cartoline di tutto il gruppo (non mostra mai chi ha pescato chi).
- Con 📷 accanto a ogni nome puoi caricare la foto del partecipante (ognuno può anche metterla da solo nel proprio profilo). Le foto stanno solo nel database, mai nel repository.
- Quando tutti hanno finito, premi **Sorteggia** (minimo 3 persone). Dopo il sorteggio nessuno può più entrare né modificare il profilo.
- Ognuno riapre l'app, apre la busta e trova una cartolina con foto e tema natalizio scelto in base agli interessi della persona da festeggiare.

## Sicurezza in breve

- Le tabelle sono chiuse (RLS senza policy): si passa solo da funzioni SQL che controllano chiave, token personale o ruolo admin.
- Ogni partecipante ha un token segreto salvato sul suo telefono; chi non lo ha non può leggere né modificare nulla.
- Il budget e la lunghezza dei testi sono imposti anche dal server.
- Gruppi diversi non si mescolano: ogni persona vede solo il proprio gruppo.

## Dopo lo scambio: voti e classifica

1. Ognuno scrive nell'app **che regalo ha fatto e quanto ha speso**. L'app calcola l'**affinità** (1-3 🎯): 3 se il regalo è nella lista dei desideri, 2 se c'entra con gli interessi, 1 altrimenti; un punto in meno se si sfora il budget.
2. Dall'area organizzatore premi **Apri le votazioni**: ognuno scopre chi era il suo Babbo Natale segreto e vota il regalo ricevuto da 1 a 4 🎁.
3. Premi **Pubblica la classifica**: punteggio = affinità + voto (massimo 7).

## Persone create dall'admin (link d'accesso)
Nell'area admin, se il gruppo non è ancora sorteggiato, puoi **+ Aggiungi persona** e creare il profilo di qualcuno.
Con ✏️ puoi scrivere tu interessi, desideri, budget e allergie (fino al sorteggio). Con il pulsante 🔗 accanto a un nome generi un **link personale** da mandargli (WhatsApp ecc.): aprendolo, quella persona entra direttamente nel suo profilo sul proprio telefono.
Il link vale una volta sola e scade dopo 30 giorni. Quando viene usato, il vecchio accesso (per esempio quello sul telefono dell'admin) smette di funzionare, così il profilo resta solo suo.

## Wrap di fine evento
Quando nell'area admin pubblichi la **classifica**, nell'app compare il riquadro "🎬 È finita! Il tuo wrap è pronto":
- **Il tuo wrap**: una storia a schede (tocca per andare avanti) con a chi hai fatto il regalo, quanto hai speso, i tuoi punti, chi era il tuo Babbo Natale segreto, la posizione in classifica e i premi personali. Alla fine c'è una cartolina riassuntiva da condividere.
- **Recap del gruppo e podio**: numeri del gruppo (speso in tutto, media, voto medio), la catena di chi ha regalato cosa a chi, i premi speciali (💸 Mani bucate, 🧠 Genio del risparmio, 🔮 Telepatia natalizia, 💘 Regalo del cuore) e il podio da condividere.
