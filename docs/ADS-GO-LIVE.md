# Bob's House Defense: από τις δοκιμαστικές στις πραγματικές διαφημίσεις

Μέχρι σήμερα και οι δύο εκδόσεις χρησιμοποιούν τα δοκιμαστικά IDs της Google (`ca-app-pub-3940256099942544…`) με `testing: true`. Αυτά δεν συνδέονται με τον λογαριασμό AdMob σου και **δεν αποφέρουν έσοδα**. Η Google ζητά να αντικατασταθούν πριν τη δημοσίευση. Τα βήματα, με τη σειρά.

## 1. Στο AdMob (μόνο εσύ, με τον λογαριασμό σου)
1. https://admob.google.com > Apps > **Add app**: μία φορά για Android και μία για iOS. Όταν ρωτήσει αν η εφαρμογή είναι ήδη στο κατάστημα, απάντησε ανάλογα. Μπορείς να τη συνδέσεις με το κατάστημα αργότερα.
2. Σε κάθε εφαρμογή φτιάξε δύο ad units: ένα **Interstitial** και ένα **Rewarded**.
3. Στείλε μου αυτά τα έξι IDs και το publisher ID:

| Τι | Πώς μοιάζει | Πού μπαίνει |
|---|---|---|
| Android App ID | `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY` | `app/android/app/src/main/res/values/strings.xml` → `admob_app_id` |
| iOS App ID | `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY` | `app/ios/App/App/Info.plist` → `GADApplicationIdentifier` |
| Android Interstitial, Android Rewarded | `ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ` | `app/native/config.js` → `ads.android` |
| iOS Interstitial, iOS Rewarded | `ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ` | `app/native/config.js` → `ads.ios` |
| Publisher ID | `pub-XXXXXXXXXXXXXXXX` | `app-ads.txt` (βήμα 3) |

Μαζί με τα IDs γίνεται και `testing: false` στο `config.js`. Τα IDs δεν είναι μυστικά. Υπάρχουν μέσα σε κάθε εφαρμογή που δημοσιεύεται, οπότε μπορείς να τα στείλεις στη συζήτηση.

**Μην πατάς τις δικές σου πραγματικές διαφημίσεις.** Για δοκιμές στο κινητό σου, πρόσθεσέ το ως test device στο AdMob (Settings > Test devices). Αλλιώς ο λογαριασμός κινδυνεύει για invalid traffic.

## 2. Συγκατάθεση για Ευρώπη (Privacy & messaging)
Ο κώδικας ήδη δείχνει τη φόρμα της Google (UMP). Η φόρμα όμως εμφανίζεται μόνο αν υπάρχει δημοσιευμένο μήνυμα:
1. AdMob > **Privacy & messaging** > **European regulations** > Create message.
2. Επίλεξε και τις δύο εφαρμογές, γλώσσα English, και βάλε το privacy policy URL: `https://psarrisalexandros.github.io/bobs-house-defense/privacy.html`.
3. **Publish**.

Χωρίς αυτό, σε ΕΕ, ΗΒ και Ελβετία εμφανίζονται μόνο μη εξατομικευμένες ή περιορισμένες διαφημίσεις, που πληρώνουν λιγότερο. Το λέει η Google: *"Only traffic from a certified CMP is eligible for personalized ads"* (support.google.com/admob/answer/13554116).

## 3. app-ads.txt
Το AdMob ψάχνει το αρχείο στη **ρίζα** του ιστότοπου προγραμματιστή που δηλώνεις στο κατάστημα: `https://<hostname>/app-ads.txt`. Ο ιστότοπος του παιχνιδιού είναι στο `psarrisalexandros.github.io/bobs-house-defense`, που είναι υποφάκελος. Το αρχείο πρέπει λοιπόν να μπει στο `psarrisalexandros.github.io/app-ads.txt`.

1. Στο GitHub φτιάξε **νέο δημόσιο repository** με όνομα ακριβώς `psarrisalexandros.github.io`. Αυτό γίνεται αυτόματα ο κεντρικός ιστότοπος GitHub Pages του λογαριασμού σου.
2. Πρόσθεσε ένα αρχείο `app-ads.txt` με τη γραμμή που σου δίνει το AdMob (Apps > View all apps > app-ads.txt > "How to set up"). Μοιάζει με αυτό:
   ```
   google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
   ```
   Αντέγραψέ τη ακριβώς όπως την δείχνει το AdMob.
3. Settings > Pages > Source: **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. Στο **Google Play**: Store presence > Store settings > **Website** = `https://psarrisalexandros.github.io`. Στο **App Store Connect**: **Marketing URL** = `https://psarrisalexandros.github.io`.
5. Το AdMob ελέγχει το αρχείο μέσα σε λίγες ημέρες. Η κατάσταση φαίνεται στη σελίδα app-ads.txt του AdMob.

Μπορώ να τα κάνω εγώ τα 1–3 αν προσθέσεις το νέο repository σε αυτή τη συνεδρία ή μου το ζητήσεις σε συνεδρία με πρόσβαση στο GitHub σου.

## 4. Νέα builds
Μετά τις αλλαγές, νέα έκδοση και στα δύο καταστήματα: GitHub > Actions > "Android release bundle" και "iOS to TestFlight". Η προειδοποίηση "test ad IDs" στο Android build πρέπει πλέον να μην εμφανίζεται.
