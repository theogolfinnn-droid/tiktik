# TikTik

Κοινή εφαρμογή σπιτιού για δύο: λίστα αγορών (με «Buy again»), ιστορικό αγορών, καταστήματα, δουλειές με ανάθεση και επανάληψη, **Together** (ιδέες ανά κατηγορία: ταξίδια, ταινίες, θέατρο, εστιατόρια… και λίστα αγαπημένων μερών με «Pick for us»), **My List** (προσωπική λίστα που βλέπει μόνο ο κάθε χρήστης), **Meals** (πρόγραμμα φαγητού και συνταγές που στέλνουν τα υλικά στη λίστα αγορών), **Owed** (ποιος χρωστάει σε ποιον), Activity Log, Analytics, υπενθυμίσεις. Λειτουργεί σε Android και iPhone ως εγκατεστημένη εφαρμογή (PWA), και χωρίς Internet.

**Τεχνολογία:** React + Vite (PWA) · Firebase Auth + Firestore (offline cache, συγχρονισμός σε πραγματικό χρόνο) · GitHub Pages (φιλοξενία) · GitHub Actions (ωριαίες υπενθυμίσεις με Web Push). Όλα στα δωρεάν πλάνα.

## Εγκατάσταση (μία φορά)

### 1. Firebase (δωρεάν πλάνο Spark)
1. Στο [console.firebase.google.com](https://console.firebase.google.com) δημιούργησε ένα project, π.χ. `tiktik`. Το Google Analytics δεν χρειάζεται.
2. **Build → Authentication → Get started → Email/Password → Enable**.
3. **Build → Firestore Database → Create database**, σε production mode, με τοποθεσία `eur3 (europe-west)`.
4. **Firestore → Rules:** αντικατέστησε όλο το περιεχόμενο με το `firestore.rules` αυτού του repo και πάτα **Publish**.
5. **Project settings → General → Your apps → Web (</>)**, με όνομα `TikTik`. Κράτα τις τιμές του `firebaseConfig`.
6. **Authentication → Settings → Authorized domains → Add domain:** `<github-username>.github.io`.
7. Για τις υπενθυμίσεις: **Project settings → Service accounts → Generate new private key**. Κατεβαίνει ένα αρχείο JSON. Κράτα το ιδιωτικό.

### 2. GitHub
Στο repo, **Settings**:
- **Pages → Build and deployment → Source: GitHub Actions**
- **Secrets and variables → Actions → Variables:**
  - `FIREBASE_CONFIG`: όλο το snippet `firebaseConfig` από το βήμα 1.5, επικολλημένο όπως είναι
  - `VAPID_SUBJECT`: `mailto:το-email-σου`
- **Secrets and variables → Actions → Secrets:**
  - `FIREBASE_SERVICE_ACCOUNT`: όλο το περιεχόμενο του JSON από το βήμα 1.7
  - `VAPID_PRIVATE_KEY`: το ιδιωτικό κλειδί για τις ειδοποιήσεις

Νέο ζεύγος κλειδιών VAPID φτιάχνεις με `npx web-push generate-vapid-keys`.

Μετά από κάθε push στο `main`, η εφαρμογή ανεβαίνει στο `https://<github-username>.github.io/<repo>/`. Τις αλλαγές στα Variables τις παίρνει μόνο μετά από νέο deploy: **Actions → Deploy app → Run workflow**.

### 3. Στα κινητά
- **iPhone (Safari):** άνοιξε τη διεύθυνση, πάτα **Share → Add to Home Screen** και άνοιγε το TikTik από το εικονίδιο. Οι ειδοποιήσεις δουλεύουν μόνο από εκεί, σε iOS 16.4 ή νεότερο.
- **Android (Chrome):** μενού ⋮ → **Install app**.
- Ο πρώτος χρήστης φτιάχνει λογαριασμό και επιλέγει **Start a new home**. Από το **Settings → Household → Share** στέλνει στον δεύτερο το link πρόσκλησης. Εκείνος ανοίγει το link, φτιάχνει λογαριασμό και μπαίνει αυτόματα στο σπίτι. Εναλλακτικά, επιλέγει **Join with a code** και βάζει τον κωδικό.
- Οι ειδοποιήσεις ενεργοποιούνται από **Settings → Notifications → Turn on for this device**, σε κάθε συσκευή ξεχωριστά.

## Πώς δουλεύει

- **Offline:** κάθε αλλαγή γράφεται πρώτα στη συσκευή (IndexedDB) και στέλνεται μόλις υπάρξει σύνδεση. Το σήμα πάνω δεξιά δείχνει την κατάσταση: `Synced`, `Syncing`, `N pending` ή `Offline`. Οι χρόνοι (αγοράς, ολοκλήρωσης) καταγράφονται τη στιγμή της ενέργειας, ακόμη και χωρίς σύνδεση.
- **Επαναλαμβανόμενες δουλειές:** μόλις ολοκληρωθεί μία, δημιουργείται αμέσως η επόμενη. Η νέα ημερομηνία βγαίνει από την προηγούμενη ημερομηνία λήξης συν τη συχνότητα, και πάντα πέφτει από σήμερα και μετά. Αν ολοκληρωθεί από δύο κινητά ταυτόχρονα, δεν δημιουργούνται διπλές.
- **Υπενθυμίσεις:** το workflow `Chore reminders` τρέχει κάθε ώρα και στέλνει, μία φορά για κάθε περίπτωση:
  - ειδοποίηση για νέα ανάθεση,
  - «λήγει σήμερα/αύριο»,
  - «καθυστερημένη»,
  - «επέστρεψε η επαναλαμβανόμενη».

  Δεν στέλνει τίποτα πριν τις 08:00 και μετά τις 21:00, ώρα σπιτιού. Όταν η εφαρμογή είναι ανοιχτή, βγαίνει και ειδοποίηση μέσα στην εφαρμογή για νέες αναθέσεις.
- **Ιδιωτικότητα:** το My List αποθηκεύεται στον λογαριασμό του κάθε χρήστη. Οι κανόνες του Firestore δεν αφήνουν τον άλλον να το διαβάσει, και οι αλλαγές σε αυτό δεν γράφονται στο Activity Log.
- **Ασφάλεια:** οι κανόνες του Firestore επιτρέπουν πρόσβαση μόνο στα δύο μέλη κάθε σπιτιού. Το Activity Log δεν αλλάζει και δεν σβήνεται.

## Ανάπτυξη

```bash
npm install
cp .env.example .env.local   # βάλε τις τιμές του Firebase
npm run dev
npm test                     # έλεγχοι λογικής (επανάληψη, στατιστικά, γρήγορη προσθήκη)
npx vite build -c tests/vite.mock.config.js   # build με εικονικό Firebase για τοπικές δοκιμές
```
