// Anonymous visit counter: the only third-party request this site makes.
// One image from hits.sh per page load. No cookies, no storage, no identifiers,
// and no referrer is sent. Like any web server, the counter service sees the IP address.
(function(){
  'use strict';
  var mount = document.getElementById('vc-mount');
  var live = location.hostname === 'db.eknathalabs.com';   // do not count local or preview copies
  if (!mount || !live || !navigator.onLine) return;
  var img = new Image();
  img.className = 'vc-badge';
  img.alt = 'Anonymous visit count';
  img.title = 'Anonymous visit count — no cookies';
  img.referrerPolicy = 'no-referrer';
  img.onload = function(){ mount.appendChild(img); };
  img.src = 'https://hits.sh/db.eknathalabs.com.svg?style=flat-square&label=visits&color=2563c9&labelColor=47566f';
})();
