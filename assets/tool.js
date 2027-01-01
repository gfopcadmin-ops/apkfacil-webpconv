(function(){
  const L = CFG.labels || {};
  const m = boot();
  m.innerHTML = `
  <div class="card">
    <h2>${esc(L.t1||'')}</h2>
    <div class="drop" id="drop"><b>📦 ${esc(L.pick||'')}</b>${esc(L.pickHint||'')}</div>
    <div class="field" style="margin-top:12px"><label>${esc(L.fmt||'')}</label>
      <div class="seg" id="fmt">
        <button data-v="webp" class="on">WebP</button>
        <button data-v="png">PNG</button>
        <button data-v="jpg">JPG</button>
      </div>
    </div>
    <div class="field" style="margin-bottom:0">
      <label style="display:flex;justify-content:space-between;align-items:center"><span>${esc(L.quality||'')}</span><b id="qv" style="color:var(--p)">82</b></label>
      <input type="range" id="q" min="40" max="100" step="1" value="82">
    </div>
    <div class="note">${esc(L.hint||'')}</div>
  </div>
  <div class="card">
    <h2>${esc(L.t2||'')}</h2>
    <div class="filelist" id="list"></div>
    <div class="note" id="empty">${esc(L.empty||'')}</div>
    <button class="btn grad" id="saveAll" disabled>${esc(L.saveAll||'')}</button>
  </div>`;
  const EXT = {webp: '.webp', png: '.png', jpg: '.jpg'};
  let items = [], fmt = 'webp', quality = 82, busy = false, timer = 0;
  const MAX = 12;
  const fmtBtn = function(v){ $$('#fmt button').forEach(function(b){ b.classList.toggle('on', b.dataset.v === v); }); };

  function baseName(n){ return String(n).replace(/\.[a-z0-9]+$/i, ''); }
  function drawThumb(cv, src){
    const x = cv.getContext('2d');
    x.fillStyle = '#e4e7ec'; x.fillRect(0, 0, 38, 38);
    const k = Math.min(38 / src.width, 38 / src.height);
    const w = src.width * k, h = src.height * k;
    x.drawImage(src, (38 - w) / 2, (38 - h) / 2, w, h);
  }
  function convertOne(it, cb){
    let cv;
    try{
      cv = document.createElement('canvas'); cv.width = it.w; cv.height = it.h;
      const x = cv.getContext('2d');
      if(fmt === 'jpg'){ x.fillStyle = '#ffffff'; x.fillRect(0, 0, it.w, it.h); }
      x.drawImage(it.src, 0, 0, it.w, it.h);
    }catch(e){ cb({fail: true}); return; }
    const mime = fmt === 'webp' ? 'image/webp' : fmt === 'png' ? 'image/png' : 'image/jpeg';
    try{
      cv.toBlob(function(bl){
        if(!bl){ cb({fail: true}); return; }
        if(fmt === 'webp' && bl.type !== 'image/webp'){ cb({noenc: true}); return; }
        cb({blob: bl, size: bl.size});
      }, mime, fmt === 'png' ? undefined : quality / 100);
    }catch(e){ cb({fail: true}); }
  }
  function render(){
    const list = $('#list');
    list.innerHTML = items.map(function(it, i){
      let sub;
      if(it.err) sub = '<span style="color:#b42318">' + esc(L.fail || '') + '</span>';
      else if(it.out == null) sub = '<span style="color:#667085">…</span>';
      else {
        const pct = it.size > 0 ? Math.round((1 - it.out / it.size) * 100) : 0;
        const col = pct >= 0 ? '#027a48' : '#b54708';
        sub = esc(bytes(it.size)) + ' → ' + esc(bytes(it.out)) + ' <b style="color:' + col + '">' + (pct >= 0 ? '-' : '+') + Math.abs(pct) + '%</b>';
      }
      return '<div class="fileitem" data-i="' + i + '">'
        + '<canvas class="thumb" width="38" height="38"></canvas>'
        + '<div class="n"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.name) + '</div>'
        + '<div style="font-weight:500;font-size:11.5px;color:#667085">' + it.w + '×' + it.h + ' · ' + sub + '</div></div>'
        + '<button class="btn mini ghost" data-save="' + i + '"' + (it.outBlob ? '' : ' disabled') + '>' + esc(T('save')) + '</button>'
        + '<button class="x" data-x="' + i + '">×</button></div>';
    }).join('');
    $$('.fileitem', list).forEach(function(row, idx){
      const it = items[idx];
      const cv = $('canvas', row); if(cv && it) drawThumb(cv, it.src);
      const sb = $('[data-save]', row);
      if(sb) sb.onclick = function(){ if(it && it.outBlob) saveBlob(it.outBlob, it.outName); };
      const xb = $('[data-x]', row);
      if(xb) xb.onclick = function(){ items.splice(idx, 1); render(); };
    });
    $('#empty').style.display = items.length ? 'none' : 'block';
    const any = items.some(function(it){ return !!it.outBlob; });
    $('#saveAll').disabled = !any || busy;
  }
  function runConvert(){
    if(busy || !items.length){ render(); return; }
    busy = true;
    items.forEach(function(it){ it.out = null; it.outBlob = null; it.err = null; });
    render();
    let i = 0;
    (function next(){
      if(i >= items.length){
        busy = false; render();
        return;
      }
      const it = items[i++];
      convertOne(it, function(res){
        if(res.blob){
          it.outBlob = res.blob; it.out = res.size; it.err = null;
          it.outName = baseName(it.name) + EXT[fmt];
        } else {
          it.outBlob = null; it.out = null; it.err = res.noenc ? (L.noenc || L.fail || '') : (L.fail || '');
        }
        render();
        next();
      });
    })();
  }
  function schedule(){ clearTimeout(timer); timer = setTimeout(runConvert, 260); }
  function addItems(list){
    let skipped = 0;
    const files = list.slice(0, MAX);
    skipped = list.length - files.length;
    if(skipped > 0) toast(L.over || '');
    if(!files.length) return;
    let pending = files.length;
    let q = false;
    files.forEach(function(f){
      readImage(f).then(function(img){
        if(!items.some(function(it){ return it.name === f.name; })){
          items.push({name: f.name, src: img, w: img.naturalWidth, h: img.naturalHeight, size: f.size, out: null, outBlob: null, err: null, outName: ''});
        }
      }).catch(function(){}).then(function(){ pending--; if(pending === 0 && !q){ q = true; runConvert(); } });
    });
  }
  $('#drop').onclick = function(){
    pickFiles('image/*', true).then(function(fs){ if(fs.length) addItems(fs); });
  };
  $$('#fmt button').forEach(function(b){
    b.onclick = function(){
      fmt = b.dataset.v; fmtBtn(fmt);
      $('#q').disabled = fmt === 'png';
      if(items.length) schedule();
    };
  });
  $('#q').oninput = function(){ quality = parseInt(this.value, 10) || 82; $('#qv').textContent = quality; if(items.length) schedule(); };
  $('#saveAll').onclick = function(){
    const todo = items.filter(function(it){ return !!it.outBlob; });
    if(!todo.length) return;
    let i = 0;
    (function go(){
      if(i >= todo.length) return;
      const it = todo[i++];
      saveBlob(it.outBlob, it.outName);
      setTimeout(go, 520);
    })();
  };
  const D = CFG.demo || {};
  if(isDemo()){
    [[1200, 800, 'pantai-1200x800.png'], [900, 900, 'produk-900x900.png'], [720, 1280, 'layar-720x1280.png']].forEach(function(x){
      const cv = sampleCanvas(x[0], x[1], D.label || 'APK');
      items.push({name: x[2], src: cv, w: x[0], h: x[1], size: Math.round(x[0] * x[1] * 0.55), out: null, outBlob: null, err: null, outName: ''});
    });
    runConvert();
  } else {
    render();
  }
})();
