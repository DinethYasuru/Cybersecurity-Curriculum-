/* CyberQuest analyser — crack worker. Tries a batch of candidate passwords against the
   loaded PDF's encryption info using the fast md5/rc4 primitive, off the main thread. */
importScripts(
  '../../assets/gen/utils.js',
  '../../assets/gen/md5.js',
  '../../assets/gen/rc4.js',
  '../../assets/gen/pdf-auth.js'
);

var INFO = null, R56 = false;

self.onmessage = function (e) {
  var d = e.data;
  if (d.type === 'init') {
    INFO = d.info; R56 = INFO.R >= 5;
    self.postMessage({ type: 'ready' });
    return;
  }
  if (d.type === 'batch') {
    var words = d.words;
    if (R56) {
      (async function () {
        var found = null;
        for (var i = 0; i < words.length; i++) {
          if (await checkUserPasswordR56(strToBytes(words[i]), INFO)) { found = words[i]; break; }
        }
        self.postMessage({ type: 'result', batchId: d.batchId, tried: words.length, found: found });
      })();
    } else {
      var found = null;
      for (var i = 0; i < words.length; i++) {
        if (checkUserPasswordR234(strToBytes(words[i]), INFO)) { found = words[i]; break; }
      }
      self.postMessage({ type: 'result', batchId: d.batchId, tried: words.length, found: found });
    }
  }
};
