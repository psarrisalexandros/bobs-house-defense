/* Bob's House Defense: the values that differ between a test build and the real release.
   Everything marked TEST must be replaced before the app is submitted for review. */
window.BOB_CONFIG = {
  ads: {
    /* Real ad units from the AdMob account (publisher pub-7542480815043405), apps "Bob's House Defense" iOS and Android.
       The AdMob *app* ID lives in app/ios/App/App/Info.plist under GADApplicationIdentifier. */
    ios: {
      interstitial: 'ca-app-pub-7542480815043405/4455916910',
      rewarded: 'ca-app-pub-7542480815043405/6058285961'
    },
    /* The AdMob app ID for Android lives in app/android/app/src/main/res/values/strings.xml under admob_app_id. */
    android: {
      interstitial: 'ca-app-pub-7542480815043405/7429885410',
      rewarded: 'ca-app-pub-7542480815043405/4212374331'
    },
    /* false: real ads that earn money. Never tap the ads on your own phone; set true for a test build. */
    testing: false
  },
  /* SHA-256 fingerprint of the Google Play review code (see native.js, review access). Android only. */
  review: { android: '4009b28c9f2f52f72b5bf1444a30dac3304f4b1b4acc759d6fae30eee548055d' },
  /* game key -> product ID in App Store Connect and in the Play Console. The same IDs are used in both, and they must match exactly. */
  products: {
    x2: { id: 'speed_x2', consumable: false },
    x3: { id: 'speed_x3', consumable: false },
    auto: { id: 'auto_skills', consumable: false },
    noads: { id: 'no_ads', consumable: false },
    sandbox: { id: 'sandbox', consumable: false },
    all: { id: 'everything', consumable: false },
    crate1: { id: 'crate_small', consumable: true },
    crate2: { id: 'crate_big', consumable: true }
  }
};
