/* يقين — تخزين مشترك بين الصفحة والـservice worker */
(function (global) {
  var DB_NAME = 'yaqeen-db', DB_VER = 2;
  var MAX = 300 * 1024 * 1024; /* ٣٠٠ ميجا للفيديو الواحد */

  function openDB() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('blob')) db.createObjectStore('blob');
        if (!db.objectStoreNames.contains('mem')) db.createObjectStore('mem', { keyPath: 'id' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }

  function done(tx) {
    return new Promise(function (res, rej) {
      tx.oncomplete = function () { res(true); };
      tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error); };
    });
  }

  function persist() {
    try { if (navigator.storage && navigator.storage.persist) return navigator.storage.persist(); } catch (e) {}
    return Promise.resolve(false);
  }

  function newId() { return 'u' + Date.now() + Math.floor(Math.random() * 1000); }

  /* files: [{file: File, title: string}] — cat: قسم أو null (يبقى "جديد")
     ترجع {saved, dup, tooLarge, error} */
  function saveVideos(files, cat) {
    return openDB().then(function (db) {
      return persist().then(function () {
        return new Promise(function (resolve) {
          var out = { saved: 0, dup: 0, tooLarge: 0, error: null, items: [] };
          var items = [];
          for (var i = 0; i < files.length; i++) {
            var f = files[i].file || files[i];
            var title = (files[i].title || f.name || 'فيديو').replace(/\.[^.]+$/, '').slice(0, 80);
            if (!f || !f.size) continue;
            if (f.size > MAX) { out.tooLarge++; continue; }
            items.push({ file: f, title: title });
          }
          if (!items.length) { out.error = out.tooLarge ? 'too-large' : 'empty'; resolve(out); return; }

          var tx = db.transaction(['meta', 'blob'], 'readwrite');
          var metaS = tx.objectStore('meta'), blobS = tx.objectStore('blob');
          var all = metaS.getAll();

          all.onsuccess = function () {
            var existing = all.result || [];
            var seen = {};
            existing.forEach(function (m) { seen[(m.name || '') + '|' + (m.size || 0)] = true; });
            var order = [];
            items.forEach(function (it) {
              var key = (it.file.name || '') + '|' + it.file.size;
              if (seen[key]) { out.dup++; return; }
              seen[key] = true;
              var meta = {
                id: newId() + '_' + out.saved,
                title: it.title,
                cat: cat || 'new',
                dur: 0,
                size: it.file.size,
                name: it.file.name || '',
                poster: '',
                added: Date.now() + out.saved,
                sample: false
              };
              metaS.put(meta);
              blobS.put(it.file, meta.id);
              order.push(meta.id);
              out.items.push({id:meta.id, name:meta.name, size:meta.size});
              out.saved++;
            });
            out.ids = order;
          };

          done(tx).then(function () { resolve(out); })
            .catch(function (err) {
              var n = (err && (err.name || '')) + '';
              out.error = (n === 'QuotaExceededError' || /quota/i.test(n)) ? 'full' : 'failed';
              resolve(out);
            });
        });
      });
    }).catch(function () { return { saved: 0, dup: 0, tooLarge: 0, error: 'failed' }; });
  }

  global.YQ = { openDB: openDB, saveVideos: saveVideos, persist: persist, MAX: MAX };
})(typeof self !== 'undefined' ? self : this);
