/* Bob's House Defense: the native layer of the store build.
   Loaded before the game, and only inside the app. It gives the game four things the web build fakes:
     window.BobAds    real rewarded and full-screen ads, with the ad network's own consent form
     window.BobStore  real purchases through the store, read back from the store at start-up
     window.BobCloud  a copy of the save in the player's iCloud (iPhone) or Google account backup (Android), which survives a reinstall
     window.BobRate   the store's own rating sheet
   plus window.BobBuzz for haptics. In a browser none of this runs and the game uses its placeholders. */
(function () {
  'use strict';
  var Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return;
  var CFG = window.BOB_CONFIG || {}, PLATFORM = Cap.getPlatform();
  /* a plugin that is not built into this app comes back as null, and its feature stays off */
  var plug = function (name) { try { return Cap.isPluginAvailable(name) ? Cap.registerPlugin(name) : null; } catch (e) { return null; } };
  function once(f) { var d = false; return function () { if (d) return; d = true; return f && f.apply(null, arguments); }; }
  function after(ms, p) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, ms); })]); }

  /* ---------------- ads ---------------- */
  var AdMob = plug('AdMob'), UNITS = (CFG.ads || {})[PLATFORM] || {}, TESTING = !!(CFG.ads || {}).testing;
  if (AdMob && UNITS.rewarded) {
    var readyP = null, loaded = { inter: null, reward: null };
    /* consent first (the certified form, shown only where the law asks for it), then on iPhone Apple's tracking question, then the ad network starts */
    var consentFlow = function () {
      return AdMob.requestConsentInfo().then(function (info) {
        if (info && info.isConsentFormAvailable && info.status === 'REQUIRED') return AdMob.showConsentForm();
      }).catch(function () {}).then(function () {
        if (PLATFORM !== 'ios') return;                 /* the tracking question exists on iPhone only */
        return AdMob.trackingAuthorizationStatus().then(function (r) {
          if (r && r.status === 'notDetermined') return AdMob.requestTrackingAuthorization();
        });
      }).catch(function () {});
    };
    var ready = function () {
      if (!readyP) readyP = consentFlow().then(function () { return AdMob.initialize({ initializeForTesting: TESTING }); })
        .catch(function (e) { readyP = null; throw e; });
      return readyP;
    };
    var load = function (kind) {
      if (!loaded[kind]) {
        var p = kind === 'inter' ? AdMob.prepareInterstitial({ adId: UNITS.interstitial, isTesting: TESTING })
                                 : AdMob.prepareRewardVideoAd({ adId: UNITS.rewarded, isTesting: TESTING });
        loaded[kind] = p.catch(function (e) { loaded[kind] = null; throw e; });
      }
      return loaded[kind];
    };
    var preload = function () { load('inter').catch(function () {}); load('reward').catch(function () {}); };
    /* one listener set for the whole session; the ad on screen is described by `cur` */
    var cur = null;
    var finish = function () {
      var c = cur; if (!c) return; cur = null; loaded[c.kind] = null;
      c.end();
      if (c.kind === 'inter' || c.earned) c.reward();
      else if (c.failed) c.say('No ad is available right now. Check your connection and try again.');
      preload();
    };
    AdMob.addListener('onRewardedVideoAdReward', function () { if (cur) cur.earned = true; });
    AdMob.addListener('onRewardedVideoAdDismissed', finish);
    AdMob.addListener('onRewardedVideoAdFailedToShow', function () { if (cur) cur.failed = true; finish(); });
    AdMob.addListener('interstitialAdDismissed', finish);
    AdMob.addListener('interstitialAdFailedToShow', finish);

    window.BobAds = {
      /* reward: call only when the ad was watched to the end (or, for a break between waves, when it is over)
         end: always called once, when the game may move again */
      show: function (why, reward, end, say) {
        if (cur) return;
        var kind = /^Reward/.test(why) ? 'reward' : 'inter';
        cur = { kind: kind, reward: once(reward), end: once(end), say: say || function () {}, earned: false, failed: false };
        if (kind === 'reward') cur.say('Loading the ad…');
        after(12000, ready().then(function () { return load(kind); })).then(function () {
          if (!cur) return;
          return kind === 'inter' ? AdMob.showInterstitial() : AdMob.showRewardVideoAd();
        }).catch(function () { if (cur) { cur.failed = true; finish(); } });
      },
      /* Settings > Ads > Change: reopen the privacy choices. Outside the regions that need the form this is a short note */
      consent: function (then) {
        ready().catch(function () {}).then(function () { return AdMob.showPrivacyOptionsForm(); }).catch(function () {}).then(function () { if (then) then(); });
      }
    };
  }

  /* ---------------- purchases ---------------- */
  var PROD = CFG.products || {}, KEYS = Object.keys(PROD), store = null, storeReady = false, pending = {};
  /* Keep legacy delivery markers for upgrades from older versions. New deliveries live with the save. */
  var crateSeen = function (id) {
    var list = JSON.parse(localStorage.getItem('bob-crate-tx') || '[]');
    if (!Array.isArray(list)) throw new Error('Invalid delivery history');
    return list.indexOf(id) >= 0;
  };
  var INTENTS = 'bob-crate-orders-v1', deliveries = new Map(), finishing = new Set(), retryTimer = null;
  function intents() { var o = JSON.parse(localStorage.getItem(INTENTS) || '{}'); if (!o || Array.isArray(o) || typeof o !== 'object') throw new Error('Invalid orders'); return o; }
  function settle(t) {
    var C = window.CdvPurchase;
    if (t.state !== C.TransactionState.APPROVED || t.isPending || finishing.has(t)) return;
    try {
      var products = t.products || [];
      if (!products.length) return;
      for (var p of products) {
        var k = keyOf(p.id); if (!k) return;
        if (!PROD[k].consumable) continue;
        if (!t.transactionId || !window.BobGame) return;
        var quantity = t.quantity === undefined ? 1 : t.quantity;
        if (!Number.isSafeInteger(quantity) || quantity < 1) return;
        var quote = intents()[k];
        if (!crateSeen(t.transactionId) && !window.BobGame.deliverCrate(k, PLATFORM + ':' + t.transactionId + ':' + p.id, quote && quote.amount, quantity)) return;
      }
      /* Game.save and its delivery IDs are durable before consume/acknowledge. */
      finishing.add(t);
      Promise.resolve(t.finish()).catch(function () { scheduleRetry(); }).finally(function () { finishing.delete(t); });
    } catch (e) { finishing.delete(t); /* Storage unavailable: leave payment unfinished and try again. */ }
  }
  function retryDeliveries() { deliveries.forEach(settle); if (deliveries.size) scheduleRetry(); }
  function scheduleRetry() { if (!retryTimer) retryTimer = setTimeout(function () { retryTimer = null; retryDeliveries(); }, 5000); }
  var keyOf = function (id) { for (var i = 0; i < KEYS.length; i++) if (PROD[KEYS[i]].id === id) return KEYS[i]; return null; };
  var reportOwned = function () {
    if (!store || !window.BobGame) return;
    var got = KEYS.filter(function (k) { return !PROD[k].consumable && store.owned(PROD[k].id); });
    if (got.length) window.BobGame.owned(got);
  };
  var startStore = function () {
    var C = window.CdvPurchase; if (!C || store) return;
    store = C.store;
    var platform = PLATFORM === 'ios' ? C.Platform.APPLE_APPSTORE : C.Platform.GOOGLE_PLAY;
    store.register(KEYS.map(function (k) {
      return { id: PROD[k].id, platform: platform, type: PROD[k].consumable ? C.ProductType.CONSUMABLE : C.ProductType.NON_CONSUMABLE };
    }));
    store.when()
      .approved(function (t) { t.verify(); })
      .verified(function (r) {
        ((r.sourceReceipt && r.sourceReceipt.transactions) || []).forEach(function (t) {
          if (t.state !== C.TransactionState.APPROVED || t.isPending) return;
          deliveries.set(t, t); settle(t);
        });
        if (deliveries.size) scheduleRetry();
      })
      .finished(function (t) {
        deliveries.delete(t); finishing.delete(t);
        (t.products || []).forEach(function (p) {
          var k = keyOf(p.id), cb = k && pending[k];
          if (!k) return;
          if (cb) delete pending[k];
          if (PROD[k].consumable) {
            try { var orders = intents(); delete orders[k]; localStorage.setItem(INTENTS, JSON.stringify(orders)); } catch (e) {}
            if (cb) cb('delivered'); // the game already committed coins; never call its grant callback again
          } else if (cb) cb(true);
        });
        reportOwned();
      })
      .receiptUpdated(reportOwned);
    store.initialize([platform]).then(function () { storeReady = true; reportOwned(); }, function () {});
  };
  window.BobStore = {
    retryDeliveries: retryDeliveries,
    start: function () { if (window.CdvPurchase) startStore(); else document.addEventListener('deviceready', startStore, false); },
    /* the store's own price in the player's currency; the round euro figure until the store has answered */
    price: function (key, fallback) {
      try { var p = store && PROD[key] && store.get(PROD[key].id); return (p && p.pricing && p.pricing.price) || fallback; } catch (e) { return fallback; }
    },
    /* done(true) after the store confirms, done(false) on an error, done(null) when the player cancels */
    buy: function (key, done) {
      done = once(done);
      var C = window.CdvPurchase, p = store && PROD[key] && store.get(PROD[key].id), offer = p && p.getOffer();
      if (!storeReady || !offer) { done(false); return; }
      if (pending[key]) { done(null); return; }
      if (PROD[key].consumable) {
        try {
          var orders = intents();
          if (orders[key]) { done('pending'); return; }
          var amount = window.BobGame && window.BobGame.quoteCrate(key);
          if (!amount) { done(false); return; }
          orders[key] = { amount: amount }; localStorage.setItem(INTENTS, JSON.stringify(orders));
        } catch (e) { done(false); return; }
      }
      pending[key] = done;
      store.order(offer).then(function (err) {
        if (!err) return;                               /* no error: the answer arrives through finished() above */
        delete pending[key];
        if (err.code === C.ErrorCode.PAYMENT_CANCELLED) {
          try { var orders = intents(); delete orders[key]; localStorage.setItem(INTENTS, JSON.stringify(orders)); } catch (e) {}
          done(null);
        } else done(false);
      }, function () { delete pending[key]; done(false); });
    },
    restore: function (tell) {
      if (!store) { tell('The store is not available right now.'); return; }
      store.restorePurchases().then(function (err) {
        reportOwned(); retryDeliveries();
        // A successful explicit restore can release an interrupted order with no unfinished store transaction.
        if (!err && Array.isArray(store.localTransactions)) try {
          var orders = intents();
          Object.keys(orders).forEach(function (k) {
            if (!PROD[k] || pending[k]) return;
            var active = store.localTransactions.some(function (t) {
              return ['initiated', 'pending', 'approved'].indexOf(t.state) >= 0 && (t.products || []).some(function (p) { return p.id === PROD[k].id; });
            });
            if (!active) delete orders[k];
          });
          localStorage.setItem(INTENTS, JSON.stringify(orders));
        } catch (e) {}
        var n = KEYS.filter(function (k) { return !PROD[k].consumable && store.owned(PROD[k].id); }).length;
        tell(err ? 'The store could not be reached. Try again later.' : n ? 'Purchases restored.' : 'No earlier purchases were found for this account.');
      }, function () { tell('The store could not be reached. Try again later.'); });
    }
  };

  /* ---------------- save copy in the player's account ---------------- */
  var Cloud = plug('BobCloud');
  if (Cloud) {
    window.BobCloud = {
      description: PLATFORM === 'android' ? 'Android backs up this device periodically when account backup is enabled. A successful local save does not confirm an online backup.' : 'iCloud sync depends on your account and connection. Keep a backup code as well.',
      put: function (key, text) { return Cloud.put({ key: key, value: text }); },
      get: function (key, cb) { Cloud.get({ key: key }).then(function (r) { cb((r && r.value) || null); }, function (e) { cb(null, e); }); },
      subscribe: function (cb) { return Cloud.addListener('cloudChanged', function (r) { cb(r.key, r.value || null); }); }
    };
  }

  /* ---------------- review access (Android only) ----------------
     Google Play asks that its reviewers can reach paid content without paying. A review code typed into
     Settings > Backup > "Restore from code" unlocks the paid features on that device. Only the code's SHA-256
     fingerprint is stored here; the code itself is given to Google in the Play Console and nowhere else.
     It is not built into the iPhone app: Apple's reviewers use sandbox purchases instead. */
  var REVIEW = (CFG.review || {})[PLATFORM];
  if (REVIEW && window.crypto && crypto.subtle && window.TextEncoder) {
    document.addEventListener('click', function (ev) {
      var t = ev.target && ev.target.closest ? ev.target.closest('#bkLoad') : null;
      var box = document.getElementById('bkIn'), text = box ? box.value.trim().toUpperCase() : '';
      if (!t || text.indexOf('BOB-REVIEW-') !== 0) return;      /* anything else is an ordinary backup code */
      ev.preventDefault(); ev.stopPropagation();
      var say = function (m) { var el = document.getElementById('bkMsg'); if (el) el.textContent = m; };
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        if (hex === REVIEW && window.BobGame) { window.BobGame.owned(['all']); say('Review access: all paid features are unlocked on this device.'); }
        else say('That review code is not valid.');
      }, function () { say('That review code is not valid.'); });
    }, true);
  }

  /* ---------------- rating and haptics ---------------- */
  var Review = plug('InAppReview'), Haptics = plug('Haptics');
  if (Review) window.BobRate = function () { Review.requestReview().catch(function () {}); };
  if (Haptics) window.BobBuzz = function (ms) { Haptics.impact({ style: ms >= 40 ? 'HEAVY' : ms >= 15 ? 'MEDIUM' : 'LIGHT' }).catch(function () {}); };
})();
