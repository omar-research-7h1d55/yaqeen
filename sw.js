var V='yaqeen-v1';
var SHELL=['./','./index.html','./content.json','./manifest.json','./icon-192.png','./icon-512.png'];

self.addEventListener('install',function(e){
  e.waitUntil(caches.open(V).then(function(c){
    return c.addAll(SHELL).catch(function(){});
  }).then(function(){
    // نجهّز صور الفيديوهات بعد كده في الخلفية
    return fetch('content.json',{cache:'no-cache'}).then(function(r){return r.json();}).then(function(d){
      var urls=d.items.map(function(it){ return 'https://i.ytimg.com/vi/'+it.yt+'/mqdefault.jpg'; });
      return caches.open(V).then(function(c){
        var i=0;
        function next(){
          if(i>=urls.length) return;
          var u=urls[i++];
          c.match(u).then(function(hit){ if(hit) return next();
            return fetch(u,{mode:'no-cors'}).then(function(res){ return c.put(u,res); }).catch(function(){}).then(next);
          });
        }
        next();
      });
    }).catch(function(){});
  }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ if(k!==V) return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET') return;
  var url=new URL(req.url);

  if(url.hostname==='i.ytimg.com'){
    e.respondWith(caches.open(V).then(function(c){
      return c.match(req).then(function(hit){ return hit || fetch(req).then(function(res){ c.put(req,res.clone()); return res; }); });
    }).catch(function(){ return fetch(req); }));
    return;
  }
  if(url.origin!==location.origin) return;

  if(req.mode==='navigate'){
    e.respondWith(caches.open(V).then(function(c){
      return c.match('./index.html').then(function(hit){
        var net=fetch(req).then(function(res){ c.put('./index.html',res.clone()); return res; }).catch(function(){ return hit; });
        return hit || net;
      });
    }));
    return;
  }
  if(/content\.json$/.test(url.pathname)){
    e.respondWith(caches.open(V).then(function(c){
      return c.match(req).then(function(hit){
        var net=fetch(req).then(function(res){ c.put(req,res.clone()); return res; }).catch(function(){ return hit; });
        return hit || net;
      });
    }));
    return;
  }
  e.respondWith(caches.open(V).then(function(c){
    return c.match(req).then(function(hit){ return hit || fetch(req).then(function(res){ c.put(req,res.clone()); return res; }); });
  }).catch(function(){ return fetch(req); }));
});
