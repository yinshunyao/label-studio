function applyTaskTypeTooling() {
  if (state.flow !== 'annotate') return;
  if (state.annotateView !== 'workspace') return;
  const t = activeTask();
  const k = taskTypeKey(t);
  if (k === 'classification') {
    const input = normalizeInputType(t?.inputType || t?.draft?.inputType || state.taskDraft.inputType);
    const mod = moduleFromInputType(input);
    state.module = mod;
    if (t) t.module = mod;
    state.activeTool = null;
    state.activeToolName = '分类选择';
    if ($('#activeToolName')) $('#activeToolName').textContent = state.activeToolName;
    try { renderToolbox(); } catch { }
    if (!state.propFloatOpen) setPropFloatOpen(true);
    return;
  }
  if (k === 'segmentation') {
    const input = normalizeInputType(t?.inputType || t?.draft?.inputType || state.taskDraft.inputType);
    const mod = moduleFromInputType(input);
    state.module = mod;
    if (t) t.module = mod;
    try { setActiveTool('vid_poly', '轮廓分割'); } catch { }
    if (!state.propFloatOpen) setPropFloatOpen(true);
    return;
  }
}

function getPrelabelCandidate(sampleId) {
  const t = activeTask();
  const labels = (t && t.annotationType === '分类') ? ['未戴安全帽', '已戴安全帽', '佩戴不规范'] : ['候选A', '候选B'];
  const idx = Math.abs(hashCode(sampleId)) % labels.length;
  const it = { label: labels[idx] };
  return it;
}

function updateWorkspaceHint() {
  const wsHint = $('#wsHint');
  if (state.module === 'bim') {
    wsHint.textContent = '多视角同步显示；拖拽旋转/平移，滚轮缩放；点标注用于碰撞点';
  } else if (state.module === 'video') {
    wsHint.textContent = '帧精确控制；隐患等级颜色绑定：一般-黄、较大-橙、重大-红';
  } else if (state.module === 'text') {
    wsHint.textContent = '选中文本片段后在右侧设置实体/分类属性；支持关键词提取候选';
  } else {
    wsHint.textContent = '图纸支持图层筛选；矩形框/多边形支持创建；快捷键：Ctrl+R / Ctrl+P';
  }
}

function renderWorkspace() {
  const content = $('#canvasContent');
  const annoLayer = $('#annoLayer');
  const vAnno = $('#vectorAnnoLayer');
  const vDraft = $('#vectorDraftLayer');
  const ai = $('#aiLayer');
  content.innerHTML = '';
  annoLayer.innerHTML = '';
  if (vAnno) vAnno.innerHTML = '';
  if (vDraft) vDraft.innerHTML = '';
  if (ai) ai.innerHTML = '';

  if (state.module === 'cad') {
    content.appendChild(makeMockCAD());
    seedAnnotations('cad');
  }

  if (state.module === 'bim') {
    content.appendChild(makeMockBIM());
    seedAnnotations('bim');
  }

  if (state.module === 'video') {
    content.appendChild(makeMockVideo());
    seedAnnotations('video');
    updateFrameUI();
  }

  if (state.module === 'text') {
    content.appendChild(makeMockText());
    seedAnnotations('text');
  }

  wireWorkspacePick();
}

function makeMockCAD() {
  const wrap = document.createElement('div');
  wrap.className = 'mockDrawing';

  const strokes = [
    { x: 8, y: 10, w: 36, h: 22, cls: '' },
    { x: 52, y: 12, w: 40, h: 18, cls: 'light' },
    { x: 14, y: 44, w: 30, h: 30, cls: '' },
    { x: 50, y: 38, w: 42, h: 36, cls: '' },
    { x: 20, y: 76, w: 62, h: 14, cls: 'warn' }
  ];

  strokes.forEach(s => {
    if (s.cls === 'warn' && !state.layers.structure) return;
    const d = document.createElement('div');
    d.className = `stroke ${s.cls}`;
    d.style.left = s.x + '%';
    d.style.top = s.y + '%';
    d.style.width = s.w + '%';
    d.style.height = s.h + '%';
    wrap.appendChild(d);
  });

  const legend = document.createElement('div');
  legend.className = 'legend';
  legend.innerHTML = `
        <span class="tag"><span class="dot"></span>构件标注（蓝）</span>
        <span class="tag"><span class="dot warn"></span>尺寸标注（黄）</span>
        <span class="tag"><span class="dot danger"></span>隐患标注（红）</span>
      `;
  wrap.appendChild(legend);

  return wrap;
}

function makeMockBIM() {
  const wrap = document.createElement('div');
  wrap.className = 'mockDrawing';
  wrap.style.background = `
        radial-gradient(circle at 25% 40%, rgba(24,144,255,.10), transparent 45%),
        radial-gradient(circle at 70% 55%, rgba(255,77,79,.08), transparent 45%),
        linear-gradient(180deg, rgba(148,163,184,.10), transparent 55%)
      `;

  const pipes = [
    { x: 12, y: 20, w: 70, h: 10, cls: 'light' },
    { x: 22, y: 52, w: 62, h: 10, cls: '' },
    { x: 34, y: 30, w: 10, h: 52, cls: 'light' }
  ];

  pipes.forEach(p => {
    const d = document.createElement('div');
    d.className = 'stroke ' + (p.cls || '');
    d.style.left = p.x + '%';
    d.style.top = p.y + '%';
    d.style.width = p.w + '%';
    d.style.height = p.h + '%';
    d.style.borderRadius = '999px';
    d.style.borderWidth = '3px';
    wrap.appendChild(d);
  });

  const v = document.createElement('div');
  v.className = 'legend';
  v.innerHTML = `
        <span class="tag"><span class="dot danger"></span>碰撞点（红）</span>
        <span class="tag"><span class="dot"></span>构件偏差（蓝3D框）</span>
      `;
  wrap.appendChild(v);

  return wrap;
}

function makeMockVideo() {
  const wrap = document.createElement('div');
  wrap.className = 'mockDrawing';
  wrap.style.borderRadius = '18px';
  wrap.style.background = `
        linear-gradient(120deg, rgba(17,24,39,.12), transparent 55%),
        radial-gradient(circle at 70% 35%, rgba(24,144,255,.10), transparent 45%),
        linear-gradient(180deg, rgba(148,163,184,.14), rgba(148,163,184,.06))
      `;

  const p1 = document.createElement('div');
  p1.className = 'stroke';
  p1.style.left = '18%';
  p1.style.top = '28%';
  p1.style.width = '16%';
  p1.style.height = '28%';
  p1.style.borderRadius = '16px';
  wrap.appendChild(p1);

  const p2 = document.createElement('div');
  p2.className = 'stroke';
  p2.style.left = '46%';
  p2.style.top = '30%';
  p2.style.width = '16%';
  p2.style.height = '28%';
  p2.style.borderRadius = '16px';
  wrap.appendChild(p2);

  const t = document.createElement('div');
  t.className = 'legend';
  t.innerHTML = `
        <span class="tag"><span class="dot danger"></span>未戴安全帽（较大）</span>
        <span class="tag"><span class="dot success"></span>工序标注（绿色）</span>
      `;
  wrap.appendChild(t);
  return wrap;
}

function makeMockText() {
  const doc = document.createElement('div');
  doc.className = 'textDoc';
  doc.innerHTML = `
        <h3>验收报告（节选）</h3>
        <p>
          XX号楼3层 <span class="hlEntity" data-tok="beam">梁L500×250</span> 钢筋间距验收 <span class="hlClassOk" data-tok="ok">合格</span>，
          <span class="hlEntity" data-tok="col">柱C40</span> 混凝土强度达标，墙面平整度偏差 3mm（<span class="hlClassBad" data-tok="fix">待整改</span>）。
        </p>
        <p class="muted" style="font-size:12px; margin:0;">提示：在文档中拖拽选择文本片段后，可在右侧设置实体/分类属性；点击“关键词提取”会生成候选标注。</p>
      `;

  doc.addEventListener('mouseup', () => {
    if (state.module !== 'text') return;
    const sel = window.getSelection();
    const text = sel && sel.toString().trim();
    if (!text) return;
    state.activeAnnoId = 'sel_' + Date.now();
    state.propsDraft = { ...state.propsDraft, selectedText: text };
    renderPanel();
    setDirty(true);
  });
  return doc;
}

function seedAnnotations(kind) {
  const layer = $('#annoLayer');
  const vAnno = $('#vectorAnnoLayer');
  const vDraft = $('#vectorDraftLayer');
  const ai = $('#aiLayer');
  if (vAnno) vAnno.innerHTML = '';
  if (vDraft) vDraft.innerHTML = '';
  if (ai) ai.innerHTML = '';

  try {
    const raw = localStorage.getItem(geomSavedKey(kind));
    if (raw) {
      const snap = JSON.parse(raw);
      if (snap && snap.kind === kind) {
        renderGeometrySnapshot(snap);
        return;
      }
    }
  } catch { }

  const annos = {
    cad: [
      { id: 'cad_a1', x: 18, y: 24, w: 12, h: 18, color: '', label: '柱C40', badge: '构件' },
      { id: 'cad_a2', x: 50, y: 22, w: 12, h: 18, color: '', label: '柱C40', badge: '构件' },
      { id: 'cad_a3', x: 30, y: 64, w: 18, h: 8, color: 'warn', label: '6000mm', badge: '尺寸' },
    ],
    bim: [
      { id: 'bim_p1', x: 44, y: 38, w: 10, h: 10, color: 'danger', label: '碰撞点 #03', badge: '碰撞' },
      { id: 'bim_p2', x: 62, y: 48, w: 10, h: 10, color: 'danger', label: '碰撞点 #04', badge: '碰撞' },
      { id: 'bim_d1', x: 26, y: 56, w: 22, h: 16, color: '', label: '+3mm', badge: '偏差' },
    ],
    video: [
      { id: 'vid_h1', x: 18, y: 28, w: 16, h: 28, color: 'danger', label: '较大：未戴安全帽', badge: '隐患' },
      { id: 'vid_h2', x: 46, y: 30, w: 16, h: 28, color: 'danger', label: '较大：未戴安全帽', badge: '隐患' },
      { id: 'vid_p1', x: 66, y: 56, w: 18, h: 16, color: 'success', label: '钢筋绑扎', badge: '工序' },
    ],
    text: []
  }[kind];

  annos.forEach(a => {
    const el = document.createElement('div');
    el.className = `anno ${a.color || ''}`;
    el.setAttribute('data-anno-id', a.id);
    el.style.left = a.x + '%';
    el.style.top = a.y + '%';
    el.style.width = a.w + '%';
    el.style.height = a.h + '%';

    const lab = document.createElement('div');
    lab.className = 'annoLabel';
    lab.innerHTML = `<span class="badge ${a.color || ''}">${a.badge}</span><span>${a.label}</span>`;
    el.appendChild(lab);

    layer.appendChild(el);
  });
}

function wireWorkspacePick() {
  const annoLayer = $('#annoLayer');
  const vAnno = $('#vectorAnnoLayer');
  const center = $('#center');
  if (!annoLayer || !vAnno || !center) return;

  if (state._workspacePickBound) return;
  state._workspacePickBound = true;

  annoLayer.addEventListener('click', (e) => {
    const el = e.target.closest('.anno');
    if (!el) return;
    e.stopPropagation();
    state.activeAnnoId = el.getAttribute('data-anno-id');
    highlightActiveAnno();
    renderPanel();
  });

  vAnno.addEventListener('click', (e) => {
    const el = e.target.closest('[data-anno-id]');
    if (!el) return;
    e.stopPropagation();
    state.activeAnnoId = el.getAttribute('data-anno-id');
    highlightActiveAnno();
    renderPanel();
  });

  center.addEventListener('click', () => {
    state.activeAnnoId = null;
    highlightActiveAnno();
    renderPanel();
  });
}

function highlightActiveAnno() {
  $$('#annoLayer .anno').forEach(el => {
    if (el.getAttribute('data-anno-id') === state.activeAnnoId) {
      el.style.boxShadow = '0 0 0 3px rgba(24,144,255,.22)';
    } else {
      el.style.boxShadow = 'none';
    }
  });

  $$('#vectorAnnoLayer .annoPoly').forEach(el => {
    const id = el.getAttribute('data-anno-id');
    if (id === state.activeAnnoId) {
      el.setAttribute('stroke-width', '3');
    } else {
      el.setAttribute('stroke-width', '2');
    }
  });
}

function isDrawingTool() {
  if (state.flow !== 'annotate') return false;
  if (state.module === 'cad') return state.activeTool === 'cad_rect' || state.activeTool === 'cad_poly';
  if (state.module === 'video') return state.activeTool === 'vid_poly';
  return false;
}

function canvasPointFromClient(clientX, clientY) {
  const wrap = $('#canvasWrap');
  const r = wrap.getBoundingClientRect();
  const x = ((clientX - r.left) / r.width) * 100;
  const y = ((clientY - r.top) / r.height) * 100;
  return { x: clamp(x, 0, 100), y: clamp(y, 0, 100), r };
}

function showSnapHint(clientX, clientY, on) {
  const hint = $('#snapHint');
  if (!hint) return;
  if (!on) {
    hint.style.display = 'none';
    return;
  }
  hint.style.display = 'inline-flex';
  hint.style.left = clientX + 'px';
  hint.style.top = clientY + 'px';
}

function findSnapClientPoint(clientX, clientY) {
  const threshold = 10;
  const strokes = $$('.mockDrawing .stroke');
  if (!strokes.length) return { x: clientX, y: clientY, snapped: false };

  let bestDx = Infinity;
  let bestDy = Infinity;
  let sx = clientX;
  let sy = clientY;

  strokes.forEach(st => {
    const r = st.getBoundingClientRect();
    const edgesX = [r.left, r.right];
    const edgesY = [r.top, r.bottom];
    edgesX.forEach(ex => {
      const dx = Math.abs(clientX - ex);
      if (dx < bestDx) { bestDx = dx; sx = ex; }
    });
    edgesY.forEach(ey => {
      const dy = Math.abs(clientY - ey);
      if (dy < bestDy) { bestDy = dy; sy = ey; }
    });
  });

  const snapped = (bestDx <= threshold) || (bestDy <= threshold);
  return { x: (bestDx <= threshold ? sx : clientX), y: (bestDy <= threshold ? sy : clientY), snapped };
}

function ensureVectorLayerSize() {
  const svg1 = $('#vectorAnnoLayer');
  const svg2 = $('#vectorDraftLayer');
  const svg3 = $('#aiLayer');
  [svg1, svg2, svg3].filter(Boolean).forEach(svg => {
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
  });
}

function renderAiLayer() {
  const svg = $('#aiLayer');
  if (!svg) return;
  ensureVectorLayerSize();
  svg.innerHTML = '';
  const list = state.ai.candidates || [];
  list.forEach(c => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.classList.add('aiAnno');
    if (state.ai.selectedId === c.id) g.classList.add('selected');
    g.setAttribute('data-ai-id', c.id);

    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', String(c.x));
    r.setAttribute('y', String(c.y));
    r.setAttribute('width', String(c.w));
    r.setAttribute('height', String(c.h));
    g.appendChild(r);

    const handle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    handle.classList.add('aiHandle');
    handle.setAttribute('data-h', 'br');
    handle.setAttribute('cx', String(c.x + c.w));
    handle.setAttribute('cy', String(c.y + c.h));
    handle.setAttribute('r', '1.4');
    g.appendChild(handle);

    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', String(c.x + 0.8));
    t.setAttribute('y', String(Math.max(2, c.y - 0.8)));
    t.textContent = `${c.label} · ${(Math.round((c.score || 0) * 100))}%`;
    g.appendChild(t);

    svg.appendChild(g);
  });
  wireAiLayer();
}

function wireAiLayer() {
  const svg = $('#aiLayer');
  const wrap = $('#canvasWrap');
  if (!svg || !wrap) return;
  if (state._aiBound) return;
  state._aiBound = true;

  const pick = (id) => {
    state.ai.selectedId = id;
    renderAiLayer();
  };

  svg.addEventListener('mousedown', (e) => {
    if (state.flow !== 'annotate') return;
    const g = e.target.closest('.aiAnno');
    if (!g) return;
    const id = g.getAttribute('data-ai-id');
    if (!id) return;
    pick(id);

    const cand = (state.ai.candidates || []).find(x => x.id === id);
    if (!cand) return;
    const bbox = wrap.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;

    const isHandle = !!(e.target && e.target.classList && e.target.classList.contains('aiHandle'));
    state.ai.drag = {
      id,
      mode: isHandle ? 'resize' : 'move',
      sx,
      sy,
      bx: bbox.left,
      by: bbox.top,
      bw: bbox.width,
      bh: bbox.height,
      ox: cand.x,
      oy: cand.y,
      ow: cand.w,
      oh: cand.h
    };

    e.preventDefault();
    e.stopPropagation();
  });

  window.addEventListener('mousemove', (e) => {
    const d = state.ai.drag;
    if (!d) return;
    const cand = (state.ai.candidates || []).find(x => x.id === d.id);
    if (!cand) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    const dxPct = (dx / d.bw) * 100;
    const dyPct = (dy / d.bh) * 100;
    if (d.mode === 'move') {
      cand.x = clamp(d.ox + dxPct, 0, 100 - cand.w);
      cand.y = clamp(d.oy + dyPct, 0, 100 - cand.h);
    } else {
      cand.w = clamp(d.ow + dxPct, 1, 100 - d.ox);
      cand.h = clamp(d.oh + dyPct, 1, 100 - d.oy);
    }
    renderAiLayer();
  });

  window.addEventListener('mouseup', () => {
    if (!state.ai.drag) return;
    state.ai.drag = null;
  });

  svg.addEventListener('click', (e) => {
    const g = e.target.closest('.aiAnno');
    if (!g) return;
    const id = g.getAttribute('data-ai-id');
    if (!id) return;
    pick(id);
    e.preventDefault();
    e.stopPropagation();
  });
}

function clearAiCandidates() {
  state.ai.candidates = [];
  state.ai.selectedId = null;
  state.ai.drag = null;
  const svg = $('#aiLayer');
  if (svg) svg.innerHTML = '';
}

function genAiCandidates() {
  if (state.flow !== 'annotate') return;
  const mod = state.module;
  const base = Date.now();
  const mk = (x, y, w, h, label, score) => ({ id: `ai_${base}_${Math.abs(hashCode(label + x + y)) % 10000}`, x, y, w, h, label, score });
  let list = [];
  if (mod === 'cad') {
    list = [
      mk(16, 22, 14, 18, '柱C40', 0.94),
      mk(48, 24, 14, 18, '柱C40', 0.91),
      mk(30, 62, 20, 10, '梁L500×250', 0.86)
    ];
  } else if (mod === 'video') {
    list = [
      mk(18, 28, 16, 28, '未戴安全帽', 0.88),
      mk(46, 30, 16, 28, '未戴安全帽', 0.84)
    ];
  } else if (mod === 'bim') {
    list = [
      mk(42, 38, 12, 12, '碰撞点候选', 0.90)
    ];
  } else {
    list = [];
  }
  state.ai.candidates = list;
  state.ai.selectedId = list[0]?.id || null;
  renderAiLayer();
}

function acceptAiCandidate(id) {
  const cid = String(id || state.ai.selectedId || '');
  if (!cid) return;
  const idx = (state.ai.candidates || []).findIndex(x => x.id === cid);
  if (idx < 0) return;
  const c = state.ai.candidates[idx];

  const a = document.createElement('div');
  const nid = 'ai_anno_' + Date.now();
  a.className = 'anno';
  a.setAttribute('data-anno-id', nid);
  a.style.left = c.x + '%';
  a.style.top = c.y + '%';
  a.style.width = c.w + '%';
  a.style.height = c.h + '%';
  const lab = document.createElement('div');
  lab.className = 'annoLabel';
  lab.innerHTML = `<span class="badge">AI</span><span>${c.label}</span>`;
  a.appendChild(lab);
  $('#annoLayer').appendChild(a);

  state.ai.candidates.splice(idx, 1);
  state.ai.selectedId = state.ai.candidates[0]?.id || null;
  renderAiLayer();

  state.activeAnnoId = nid;
  highlightActiveAnno();
  renderPanel();
  setDirty(true);
  wireWorkspacePick();
}

function acceptAllAiCandidates() {
  const ids = (state.ai.candidates || []).map(x => x.id);
  ids.forEach(id => acceptAiCandidate(id));
}

function startRectDraft(pt) {
  ensureVectorLayerSize();
  const svg = $('#vectorDraftLayer');
  if (!svg) return;
  svg.innerHTML = '';
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  el.setAttribute('x', String(pt.x));
  el.setAttribute('y', String(pt.y));
  el.setAttribute('width', '0');
  el.setAttribute('height', '0');
  el.setAttribute('fill', 'rgba(24,144,255,.06)');
  el.setAttribute('stroke', 'var(--primary)');
  el.setAttribute('stroke-width', '2');
  el.setAttribute('stroke-dasharray', '6 4');
  svg.appendChild(el);
  state._draft = { kind: 'rect', start: pt, el };
}

function moveRectDraft(pt) {
  if (!state._draft || state._draft.kind !== 'rect') return;
  const s = state._draft.start;
  const x = Math.min(s.x, pt.x);
  const y = Math.min(s.y, pt.y);
  const w = Math.abs(pt.x - s.x);
  const h = Math.abs(pt.y - s.y);
  state._draft.el.setAttribute('x', String(x));
  state._draft.el.setAttribute('y', String(y));
  state._draft.el.setAttribute('width', String(w));
  state._draft.el.setAttribute('height', String(h));
}

function commitRectDraft() {
  if (!state._draft || state._draft.kind !== 'rect') return;
  const el = state._draft.el;
  const x = Number(el.getAttribute('x'));
  const y = Number(el.getAttribute('y'));
  const w = Number(el.getAttribute('width'));
  const h = Number(el.getAttribute('height'));
  $('#vectorDraftLayer').innerHTML = '';
  state._draft = null;
  showSnapHint(0, 0, false);

  if (w < 1 || h < 1) return;

  const a = document.createElement('div');
  const id = 'cad_new_' + Date.now();
  a.className = 'anno';
  a.setAttribute('data-anno-id', id);
  a.style.left = x + '%';
  a.style.top = y + '%';
  a.style.width = w + '%';
  a.style.height = h + '%';
  const lab = document.createElement('div');
  lab.className = 'annoLabel';
  lab.innerHTML = `<span class="badge">构件</span><span>新标注</span>`;
  a.appendChild(lab);
  $('#annoLayer').appendChild(a);
  state.activeAnnoId = id;
  highlightActiveAnno();
  renderPanel();
  setDirty(true);
  wireWorkspacePick();
}

function startPolyDraft(pt) {
  ensureVectorLayerSize();
  const svg = $('#vectorDraftLayer');
  if (!svg) return;
  svg.innerHTML = '';
  const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  poly.setAttribute('fill', 'rgba(24,144,255,.06)');
  poly.setAttribute('stroke', 'var(--primary)');
  poly.setAttribute('stroke-width', '2');
  poly.setAttribute('stroke-dasharray', '6 4');
  poly.setAttribute('points', `${pt.x},${pt.y}`);
  svg.appendChild(poly);
  state._draft = { kind: 'poly', points: [pt], poly };
}

function appendPolyPoint(pt) {
  if (!state._draft || state._draft.kind !== 'poly') return;
  state._draft.points.push(pt);
  const pts = state._draft.points.map(p => `${p.x},${p.y}`).join(' ');
  state._draft.poly.setAttribute('points', pts);
}

function movePolyHover(pt) {
  if (!state._draft || state._draft.kind !== 'poly') return;
  const pts = [...state._draft.points, pt].map(p => `${p.x},${p.y}`).join(' ');
  state._draft.poly.setAttribute('points', pts);
}

function commitPolyDraft() {
  if (!state._draft || state._draft.kind !== 'poly') return;
  const ptsArr = state._draft.points;
  $('#vectorDraftLayer').innerHTML = '';
  state._draft = null;
  if (ptsArr.length < 3) return;

  ensureVectorLayerSize();
  const svg = $('#vectorAnnoLayer');
  const id = (state.module === 'video' ? 'vid_poly_' : 'cad_poly_') + Date.now();
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('data-anno-id', id);
  const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  poly.classList.add('annoPoly');
  poly.setAttribute('data-anno-id', id);
  poly.setAttribute('points', ptsArr.map(p => `${p.x},${p.y}`).join(' '));
  g.appendChild(poly);

  ptsArr.forEach(p => {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.classList.add('polyVertex');
    c.setAttribute('cx', String(p.x));
    c.setAttribute('cy', String(p.y));
    c.setAttribute('r', '0.9');
    g.appendChild(c);
  });

  svg.appendChild(g);

  state.activeAnnoId = id;
  highlightActiveAnno();
  renderPanel();
  setDirty(true);
  wireWorkspacePick();
}

function wireCadDraw() {
  const center = $('#center');
  if (!center) return;

  let down = false;
  center.addEventListener('mousedown', (e) => {
    if (!isDrawingTool()) return;
    if (e.button !== 0) return;
    if (e.target.closest('.videoBar') || e.target.closest('.offlineEntry') || e.target.closest('.textDoc')) return;

    if (state.activeTool === 'cad_rect') {
      down = true;
      const snap = findSnapClientPoint(e.clientX, e.clientY);
      showSnapHint(e.clientX, e.clientY, snap.snapped);
      const pt = canvasPointFromClient(snap.x, snap.y);
      startRectDraft({ x: pt.x, y: pt.y });
      e.preventDefault();
    }

    if (state.activeTool === 'cad_poly') {
      const pt = canvasPointFromClient(e.clientX, e.clientY);
      if (!state._draft || state._draft.kind !== 'poly') startPolyDraft({ x: pt.x, y: pt.y });
      else appendPolyPoint({ x: pt.x, y: pt.y });
      e.preventDefault();
    }

    if (state.activeTool === 'vid_poly') {
      const pt = canvasPointFromClient(e.clientX, e.clientY);
      if (!state._draft || state._draft.kind !== 'poly') startPolyDraft({ x: pt.x, y: pt.y });
      else appendPolyPoint({ x: pt.x, y: pt.y });
      e.preventDefault();
    }
  });

  center.addEventListener('mousemove', (e) => {
    if (!isDrawingTool()) return;
    if (state.activeTool === 'cad_rect') {
      if (!down) return;
      const snap = findSnapClientPoint(e.clientX, e.clientY);
      showSnapHint(e.clientX, e.clientY, snap.snapped);
      const pt = canvasPointFromClient(snap.x, snap.y);
      moveRectDraft({ x: pt.x, y: pt.y });
    }
    if (state.activeTool === 'cad_poly') {
      if (!state._draft || state._draft.kind !== 'poly') return;
      const pt = canvasPointFromClient(e.clientX, e.clientY);
      movePolyHover({ x: pt.x, y: pt.y });
    }
    if (state.activeTool === 'vid_poly') {
      if (!state._draft || state._draft.kind !== 'poly') return;
      const pt = canvasPointFromClient(e.clientX, e.clientY);
      movePolyHover({ x: pt.x, y: pt.y });
    }
  });

  center.addEventListener('dblclick', (e) => {
    if (state.flow !== 'annotate') return;
    if (state.activeTool !== 'cad_poly' && state.activeTool !== 'vid_poly') return;
    if (!state._draft || state._draft.kind !== 'poly') return;
    commitPolyDraft();
    e.preventDefault();
  });

  window.addEventListener('mouseup', (e) => {
    if (!isDrawingTool()) return;
    if (state.activeTool === 'cad_rect') {
      if (!down) return;
      down = false;
      commitRectDraft();
    }
  });
}

function renderPanel() {
  const body = $('#panelBody');
  const actions = $('#panelActions');

  if (body) body.innerHTML = '';
  if (actions) actions.innerHTML = '';

  let module = String(state.module || 'cad').toLowerCase();

  // Guard removed: render if called
  if (state.flow === 'annotate') {
    // Guard removed
  } else {
    if (state.rightCollapsed) return;
  }

  try {
    const active = state.activeAnnoId;

    // Debug if module is unknown
    if (!['cad', 'bim', 'video', 'text'].includes(module)) {
      console.warn('Unknown module in renderPanel:', module);
      module = 'cad'; // Fallback
      state.module = 'cad';
    }

    if (state.flow === 'annotate' && taskTypeKey(activeTask()) === 'classification') {
      const t = activeTask();
      const sid = state.queue.focusId || '';
      const d = sid ? decisions()[sid] : null;
      const cand = sid ? getPrelabelCandidate(sid) : null;

      const std = getStandardByDraftSpec(state.taskDraft.spec);
      const ver = getStandardVersion(std, state.taskDraft.spec?.version);
      const tpl = ver?.templateJson;
      const firstLabel = (tpl && Array.isArray(tpl.labels) && tpl.labels[0]) ? tpl.labels[0] : null;
      const opts = (firstLabel && Array.isArray(firstLabel.values) && firstLabel.values.length)
        ? firstLabel.values
        : (t && String(t.name || '').includes('安全帽')) ? ['未戴安全帽', '已戴安全帽', '佩戴不规范'] : ['类别A', '类别B', '类别C'];

      const current = d?.label || cand?.label || '';
      $('#panelTitle').textContent = '分类标注';
      $('#panelDesc').textContent = sid ? `当前样本：${sid}` : '从工作列表进入一条样本后选择分类';

      body.innerHTML = `
          <div class="kv">
            <div class="k">任务</div><div class="v"><span class="badge">${t?.id || '-'}</span> <span class="badge">${escapeHTML(taskAnnoType(t) || '分类')}</span></div>
            <div class="k">建议</div><div class="v"><span class="badge warn">${escapeHTML(cand?.label || '—')}</span></div>
            <div class="k">当前</div><div class="v">${current ? `<span class=\"badge primary\">${escapeHTML(current)}</span>` : '<span class="muted">未选择</span>'}</div>
          </div>
          <div style="margin-top:12px; display:grid; gap:8px;">
            ${opts.map(v => {
        const on = (String(v) === String(current));
        return `<button class="btn ${on ? 'btnPrimary' : 'btnSecondary'}" type="button" data-cls="${escapeHTML(v)}">${escapeHTML(v)}</button>`;
      }).join('')}
          </div>
        `;

      actions.innerHTML = `
          <button class="btn btnPrimary" id="btnClsSave" type="button">保存并下一条</button>
          <button class="btn btnDanger" id="btnClsReject" type="button">驳回</button>
        `;

      state._clsPick = current;
      $$('#panelBody [data-cls]').forEach(btn => btn.addEventListener('click', () => {
        const v = btn.getAttribute('data-cls');
        state._clsPick = v;
        $$('#panelBody [data-cls]').forEach(x => x.className = 'btn btnSecondary');
        btn.className = 'btn btnPrimary';
      }));

      const jumpNext = () => {
        const m = sid.match(/^(IMG|CAD|BIM|TXT)\-(\d{6})$/i);
        if (!m) return;
        const idx = Number(m[2]) + 1;
        const nextSid = `${m[1].toUpperCase()}-${String(idx).padStart(6, '0')}`;
        if (!moveFocusWithLock(sid, nextSid)) {
          toast('error', '无法进入下一条', '下一条正在被他人处理');
        }
      };

      const save = $('#btnClsSave');
      if (save) save.onclick = () => {
        if (!sid) { toast('error', '无法保存', '请先从工作列表进入一条样本'); return; }
        const v = String(state._clsPick || '').trim();
        if (!v) { toast('error', '无法保存', '请选择一个分类'); return; }
        decisions()[sid] = { status: 'passed', label: v, time: Date.now() };
        setDirty(true);
        toast('success', '已保存', `已保存分类：${v}`);
        jumpNext();
        renderAnnotateQueue();
        renderPanel();
      };

      const rej = $('#btnClsReject');
      if (rej) rej.onclick = () => {
        if (!sid) { toast('error', '无法驳回', '请先从工作列表进入一条样本'); return; }
        decisions()[sid] = { status: 'rejected', reason: '需复核', time: Date.now() };
        setDirty(true);
        toast('success', '已驳回', '该样本已标记为需复核');
        jumpNext();
        renderAnnotateQueue();
        renderPanel();
      };

      sanitizeDeliveryDOM($('#rightWrap'));
      return;
    }

    if (state.flow === 'annotate' && taskTypeKey(activeTask()) === 'segmentation' && state.module === 'video') {
      const t = activeTask();
      const sid = state.queue.focusId || '';
      const d = sid ? decisions()[sid] : null;

      const std = getStandardByDraftSpec(state.taskDraft.spec);
      const ver = getStandardVersion(std, state.taskDraft.spec?.version);
      const tpl = ver?.templateJson;
      const firstLabel = (tpl && Array.isArray(tpl.labels) && tpl.labels[0]) ? tpl.labels[0] : null;
      const opts = (firstLabel && Array.isArray(firstLabel.values) && firstLabel.values.length)
        ? firstLabel.values
        : ['前景', '背景', '目标'];

      const current = d?.label || String(opts[0] || '目标');

      const polys = $$('#vectorAnnoLayer polygon.annoPoly').filter(p => String(p.getAttribute('data-anno-id') || '').startsWith('vid_poly_'));
      const polyN = polys.length;

      const clearSegPolys = () => {
        const groups = $$('#vectorAnnoLayer g').filter(g => {
          const id = String(g.getAttribute('data-anno-id') || '');
          return id.startsWith('vid_poly_');
        });
        groups.forEach(g => g.remove());
        const draft = $('#vectorDraftLayer');
        if (draft) draft.innerHTML = '';
        state._draft = null;
        state.activeAnnoId = null;
        setDirty(true);
      };

      const jumpNext = () => {
        const m = sid.match(/^(IMG|CAD|BIM|TXT)\-(\d{6})$/i);
        if (!m) return;
        const idx = Number(m[2]) + 1;
        const nextSid = `${m[1].toUpperCase()}-${String(idx).padStart(6, '0')}`;
        if (!moveFocusWithLock(sid, nextSid)) {
          toast('error', '无法进入下一条', '下一条正在被他人处理');
        }
      };

      $('#panelTitle').textContent = '分割标注';
      $('#panelDesc').textContent = sid ? `当前样本：${sid}` : '从工作列表进入一条样本后绘制轮廓并选择标签';

      body.innerHTML = `
          <div class="kv">
            <div class="k">标签</div>
            <div class="v">
              ${opts.map(v => {
        const on = String(v) === String(current);
        return `<button class="miniBtn" type="button" data-seg="${escapeHTML(v)}" aria-pressed="${on}">${escapeHTML(v)}</button>`;
      }).join(' ')}
            </div>
            <div class="k">轮廓</div><div class="v"><span class="badge ${polyN ? 'success' : 'warn'}">${polyN}个</span> <span class="badge">单击落点，双击闭合</span></div>
          </div>
        `;

      actions.innerHTML = `
          <button class="btn btnPrimary" id="btnSegSave" type="button">保存并下一条</button>
          <button class="btn btnSecondary" id="btnSegClear" type="button">清空轮廓</button>
          <button class="btn btnDanger" id="btnSegReject" type="button">驳回</button>
        `;

      state._segPick = current;
      $$('#panelBody [data-seg]').forEach(btn => btn.addEventListener('click', () => {
        const v = btn.getAttribute('data-seg');
        state._segPick = v;
        $$('#panelBody [data-seg]').forEach(x => x.setAttribute('aria-pressed', 'false'));
        btn.setAttribute('aria-pressed', 'true');
      }));

      const save = $('#btnSegSave');
      if (save) save.onclick = () => {
        if (!sid) { toast('error', '无法保存', '请先从工作列表进入一条样本'); return; }
        const v = String(state._segPick || '').trim();
        if (!v) { toast('error', '无法保存', '请选择一个标签'); return; }
        const polysNow = $$('#vectorAnnoLayer polygon.annoPoly').filter(p => String(p.getAttribute('data-anno-id') || '').startsWith('vid_poly_'));
        if (!polysNow.length) { toast('error', '无法保存', '请先绘制至少一个轮廓'); return; }
        decisions()[sid] = { status: 'passed', label: v, polys: polysNow.length, time: Date.now() };
        setDirty(true);
        toast('success', '已保存', `已保存分割：${v} · 轮廓${polysNow.length}个`);
        jumpNext();
        clearSegPolys();
        renderAnnotateQueue();
        renderPanel();
      };

      const clr = $('#btnSegClear');
      if (clr) clr.onclick = () => {
        clearSegPolys();
        toast('success', '已清空', '已清空当前轮廓');
        renderPanel();
      };

      const rej = $('#btnSegReject');
      if (rej) rej.onclick = () => {
        if (!sid) { toast('error', '无法驳回', '请先从工作列表进入一条样本'); return; }
        decisions()[sid] = { status: 'rejected', reason: '需复核', time: Date.now() };
        setDirty(true);
        toast('success', '已驳回', '该样本已标记为需复核');
        jumpNext();
        clearSegPolys();
        renderAnnotateQueue();
        renderPanel();
      };

      sanitizeDeliveryDOM($('#rightWrap'));
      return;
    }

    const common = `
        <div class="row">
          <div class="field">
            <label>标注人</label>
            <input id="f_user" value="${module === 'cad' ? '张三' : module === 'bim' ? '李四' : module === 'video' ? '王五' : '赵六'}" />
          </div>
          <div class="field">
            <label>标注时间</label>
            <input id="f_time" value="2025-06-10 14:30" />
          </div>
        </div>
      `;

    if (module === 'cad') {
      $('#panelTitle').textContent = '标注属性（图纸）';
      $('#panelDesc').textContent = active ? `当前选中：${active}` : '在图纸上选择或创建标注后编辑属性';

      const std = getStandardByDraftSpec(state.taskDraft.spec);
      const ver = getStandardVersion(std, state.taskDraft.spec?.version);
      const tpl = ver?.templateJson;
      const tplFields = (tpl && Array.isArray(tpl.labels)) ? tpl.labels : [];
      const tplRules = (tpl && Array.isArray(tpl.rules)) ? tpl.rules : [];
      const tplAcc = (tpl && tpl.acceptance) ? tpl.acceptance : null;
      const tplHTML = tplFields.length ? `
          <div class="field">
            <label>模板字段（${state.taskDraft.spec.template}）</label>
            <div class="kv" style="margin-top:8px;">
              ${tplFields.map(f => `
                <div class="k">${f.title}</div>
                <div class="v">
                  <select id="tpl_${f.key}" style="width:100%;">
                    ${(f.values || []).map(v => `<option>${v}</option>`).join('')}
                  </select>
                </div>
              `).join('')}
            </div>
          </div>
        ` : '';

      body.innerHTML = `
          <div class="field">
            <label>构件名称</label>
            <select id="f_comp">
              <option>柱C40</option>
              <option>梁L500×250</option>
              <option>墙体-剪力墙</option>
              <option>板-现浇楼板</option>
            </select>
          </div>
          <div class="row">
            <div class="field">
              <label>材质</label>
              <input id="f_mat" value="C40混凝土" />
            </div>
            <div class="field">
              <label>尺寸</label>
              <input id="f_size" value="500×500mm" />
            </div>
          </div>
          ${tplHTML}
          ${common}
        `;
      actions.innerHTML = `
          <button class="btn btnSecondary" id="p_tpl" type="button">套用模板预设</button>
          <button class="btn btnSecondary" id="p_link" type="button">规范条款/验收口径</button>
          <button class="btn btnDanger" id="p_del" type="button">删除标注</button>
        `;

      state._activeTpl = { std, ver, tpl, rules: tplRules, acceptance: tplAcc };
    }

    if (module === 'bim') {
      $('#panelTitle').textContent = '标注属性（BIM 3D）';
      $('#panelDesc').textContent = active ? `当前选中：${active}` : '点击模型或标注点后填写属性并保存';
      body.innerHTML = `
          <div class="field">
            <label>标注类型</label>
            <select id="f_type">
              <option>碰撞点标注</option>
              <option>偏差标注</option>
              <option>施工节点标注</option>
            </select>
          </div>
          <div class="row">
            <div class="field">
              <label>偏差值（mm）</label>
              <input id="f_dev" value="+5" />
            </div>
            <div class="field">
              <label>关联工序</label>
              <select id="f_proc">
                <option>管综安装</option>
                <option>支吊架安装</option>
                <option>压力试验</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>碰撞构件</label>
            <input id="f_clash" value="给水管线-排水管线" />
          </div>
          <div class="field">
            <label>碰撞位置</label>
            <input id="f_pos" value="地下车库B1层-轴线A3-A4" />
          </div>
          ${common}
        `;
      actions.innerHTML = `
          <button class="btn btnSecondary" id="p_ver" type="button">关联BIM版本：V2.0</button>
          <button class="btn btnSecondary" id="p_shot" type="button">导出标注截图</button>
          <button class="btn btnDanger" id="p_del" type="button">删除标注</button>
        `;
    }

    if (module === 'video') {
      $('#panelTitle').textContent = '标注属性（视频/图像）';
      const t = activeTask();
      const sampleId = state.queue.focusId;
      const reviewMode = t && t.workMode === 'review_prelabel' && !!sampleId;
      $('#panelDesc').textContent = reviewMode ? `审核样本：${sampleId}` : (active ? `当前选中：${active}` : '框选目标后在此配置隐患/工序属性');

      let pre = '';
      if (reviewMode) {
        const d = decisions()[sampleId];
        const cand = getPrelabelCandidate(sampleId);
        const conf = Math.round((0.55 + (Math.sin(hashCode(sampleId) * 0.01) + 1) * 0.225) * 100);
        const thr = Math.round((t.draft.label.confidenceThreshold || 0.92) * 100);
        const currentLabel = d?.label || cand.label;
        pre = `
            <div class="field" style="margin-bottom:12px;">
              <label>预标注候选（审核-修改模式）</label>
              <div class="kv" style="margin-top:8px;">
                <div class="k">候选标签</div><div class="v"><span class="badge primary">${currentLabel}</span></div>
                <div class="k">置信度</div><div class="v"><span class="badge ${conf < thr ? 'warn' : 'success'}">${conf}%</span> <span class="badge">阈值≥${thr}%</span></div>
                <div class="k">结论</div><div class="v">${d ? `<span class=\"badge ${d.status === 'passed' ? 'success' : 'danger'}\">${d.status === 'passed' ? '已通过' : '已驳回'}</span>` : '<span class="badge warn">待审核</span>'}</div>
              </div>
              <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
                <select id="pre_label" style="flex:1; min-width:160px;">
                  <option ${currentLabel === '未戴安全帽' ? 'selected' : ''}>未戴安全帽</option>
                  <option ${currentLabel === '已戴安全帽' ? 'selected' : ''}>已戴安全帽</option>
                  <option ${currentLabel === '佩戴不规范' ? 'selected' : ''}>佩戴不规范</option>
                </select>
                <button class="btn btnPrimary" id="pre_pass" type="button">通过并下一条</button>
                <button class="btn btnSecondary" id="pre_change" type="button">改类并通过</button>
                <button class="btn btnDanger" id="pre_reject" type="button">驳回</button>
              </div>
            </div>
          `;
      }
      body.innerHTML = `
          ${pre}
          <div class="field">
            <label>标注类型</label>
            <select id="f_vtype">
              <option>隐患标注</option>
              <option>工序标注</option>
            </select>
          </div>
          <div class="row">
            <div class="field">
              <label>隐患类型</label>
              <select id="f_hazard">
                <option>未戴安全帽</option>
                <option>高处作业未系安全带</option>
                <option>临边防护缺失</option>
              </select>
            </div>
            <div class="field">
              <label>隐患等级</label>
              <select id="f_level">
                <option value="general">一般（黄）</option>
                <option value="major" selected>较大（橙）</option>
                <option value="critical">重大（红）</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label>整改要求</label>
            <textarea id="f_req">立即停止作业，佩戴安全帽后复工</textarea>
          </div>
          <div class="row">
            <div class="field">
              <label>标注帧号</label>
              <input id="f_frame" value="${state.frame}" />
            </div>
            <div class="field">
              <label>视频总帧</label>
              <input id="f_total" value="${state.frameTotal}" />
            </div>
          </div>
          ${common}
        `;
      actions.innerHTML = `
          <button class="btn btnSecondary" id="p_cap" type="button">截图留存</button>
          <button class="btn btnSecondary" id="p_link" type="button">关联巡检记录</button>
          <button class="btn btnDanger" id="p_del" type="button">删除标注</button>
        `;
    }

    if (module === 'text') {
      $('#panelTitle').textContent = '标注属性（工程文本）';
      $('#panelDesc').textContent = state.propsDraft.selectedText ? `已选择：${state.propsDraft.selectedText}` : (active ? `当前选中：${active}` : '选中文本片段后设置实体/分类属性');
      body.innerHTML = `
          <div class="field">
            <label>标注类型</label>
            <select id="f_ttype">
              <option>实体标注</option>
              <option>分类标注</option>
              <option>验收标注</option>
              <option>变更标注</option>
            </select>
          </div>
          <div class="field">
            <label>实体类型</label>
            <select id="f_entity">
              <option>构件名称</option>
              <option>变更部位</option>
              <option>验收结果</option>
              <option>偏差值</option>
            </select>
          </div>
          <div class="field">
            <label>关联文档</label>
            <input id="f_doc" value="XX验收报告-20250610.pdf（点击跳转）" />
          </div>
          <div class="field">
            <label>标注说明</label>
            <textarea id="f_note">梁构件规格标注</textarea>
          </div>
          ${common}
        `;
      actions.innerHTML = `
          <button class="btn btnSecondary" id="p_export" type="button">批量导出</button>
          <button class="btn btnDanger" id="p_del" type="button">删除标注</button>
        `;
    }

    // Fallback: If no content was rendered
    if (!body.innerHTML || !body.innerHTML.trim()) {
      $('#panelTitle').textContent = '属性面板';
      const msg = state.activeAnnoId ? '无法加载该标注重属性' : '暂无属性内容<br><span style="font-size:12px; opacity:0.7">请选择一个标注对象</span>';
      body.innerHTML = `<div style="padding:24px 12px; color:var(--text1); text-align:center; font-size:14px;">${msg}</div>`;
    }
  } catch (e) {
    console.error('RenderPanel Error:', e);
    body.innerHTML = `<div style="padding:20px; color:red;">渲染错误: ${e.message}</div>`;
  }

  hydratePanelValues();
  wirePanelActions();
  wireAutosaveInputs();

  sanitizeDeliveryDOM($('#rightWrap'));
} // Close function renderPanel

function taskScopedKey(suffix) {
  const t = (typeof activeTask === 'function') ? activeTask() : null;
  const tid = t && t.id ? t.id : 'draft';
  return `mm_${tid}_${suffix}`;
}

function geomSavedKey(kind) {
  const k = String(kind || state.module || 'cad');
  return taskScopedKey(`anno_geom_${k}`);
}

function geometrySnapshot(kind) {
  const k = String(kind || state.module || 'cad');
  const annos = $$('#annoLayer .anno').map(el => {
    const id = el.getAttribute('data-anno-id') || '';
    const x = Number(String(el.style.left || '0').replace('%', ''));
    const y = Number(String(el.style.top || '0').replace('%', ''));
    const w = Number(String(el.style.width || '0').replace('%', ''));
    const h = Number(String(el.style.height || '0').replace('%', ''));
    const badge = $('.annoLabel .badge', el)?.textContent || '';
    const label = $$('.annoLabel span', el).slice(-1)[0]?.textContent || '';
    const color = (el.classList.contains('warn') ? 'warn' : el.classList.contains('danger') ? 'danger' : el.classList.contains('success') ? 'success' : '');
    return { id, x, y, w, h, badge, label, color };
  });

  const polys = $$('#vectorAnnoLayer polygon.annoPoly').map(p => ({
    id: p.getAttribute('data-anno-id') || '',
    points: p.getAttribute('points') || ''
  }));

  return { kind: k, time: Date.now(), annos, polys };
}

function renderGeometrySnapshot(snap) {
  if (!snap) return;
  const layer = $('#annoLayer');
  const svg = $('#vectorAnnoLayer');
  if (!layer || !svg) return;

  layer.innerHTML = '';
  svg.innerHTML = '';
  ensureVectorLayerSize();

  (snap.annos || []).forEach(a => {
    const el = document.createElement('div');
    el.className = `anno ${a.color || ''}`;
    el.setAttribute('data-anno-id', a.id);
    el.style.left = a.x + '%';
    el.style.top = a.y + '%';
    el.style.width = a.w + '%';
    el.style.height = a.h + '%';
    const lab = document.createElement('div');
    lab.className = 'annoLabel';
    lab.innerHTML = `<span class="badge ${a.color || ''}">${escapeHTML(a.badge || '')}</span><span>${escapeHTML(a.label || '')}</span>`;
    el.appendChild(lab);
    layer.appendChild(el);
  });

  (snap.polys || []).forEach(p => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('data-anno-id', p.id);
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    poly.classList.add('annoPoly');
    poly.setAttribute('data-anno-id', p.id);
    poly.setAttribute('points', p.points);
    g.appendChild(poly);
    svg.appendChild(g);
  });

  wireWorkspacePick();
  highlightActiveAnno();
}

function propsSavedKey() {
  const id = state.activeAnnoId ? String(state.activeAnnoId) : 'none';
  return taskScopedKey(`anno_props_${state.module}_${id}`);
}

function hydratePanelValues() {
  const panel = $('#panelBody');
  if (!panel) return;
  const apply = (obj) => {
    if (!obj) return;
    Object.keys(obj).forEach(k => {
      if (k.startsWith('_')) return;
      const el = document.getElementById(k);
      if (!el) return;
      try { el.value = obj[k]; } catch { }
    });
  };

  try {
    const saved = localStorage.getItem(propsSavedKey());
    if (saved) apply(JSON.parse(saved));
  } catch { }

  try {
    const draft = localStorage.getItem('mm_anno_props_draft_' + state.module);
    if (draft) apply(JSON.parse(draft));
  } catch { }
}

function applyTemplateDefaults() {
  const tpl = state._activeTpl?.tpl;
  if (!tpl || !Array.isArray(tpl.labels)) {
    toast('error', '无法套用', '未找到模板字段（原型演示）');
    return;
  }
  tpl.labels.forEach(f => {
    const el = document.getElementById('tpl_' + f.key);
    if (!el) return;
    const vals = Array.isArray(f.values) ? f.values : [];
    if (vals.length) el.value = vals[0];
  });
  setDirty(true);
  scheduleAutosave();
  toast('success', '已套用', '已按模板预设填充字段（原型演示）');
}

function wirePanelActions() {
  const prePass = $('#pre_pass');
  const preReject = $('#pre_reject');
  const preChange = $('#pre_change');
  const preLabel = $('#pre_label');

  const applyDecision = (status) => {
    const t = activeTask();
    const id = state.queue.focusId;
    if (!t || !id) {
      toast('error', '无法操作', '请先在左侧队列选择一个样本');
      return;
    }
    ensureTaskStores(t.id);
    const label = preLabel ? preLabel.value : '';
    const existed = decisions()[id];
    if (!existed) {
      t.stats.done = Math.min(t.stats.total, (t.stats.done || 0) + 1);
      if (status === 'passed') t.stats.passed = (t.stats.passed || 0) + 1;
      if (status === 'rejected') t.stats.rejected = (t.stats.rejected || 0) + 1;
    } else {
      if (existed.status !== status) {
        if (existed.status === 'passed') t.stats.passed = Math.max(0, (t.stats.passed || 0) - 1);
        if (existed.status === 'rejected') t.stats.rejected = Math.max(0, (t.stats.rejected || 0) - 1);
        if (status === 'passed') t.stats.passed = (t.stats.passed || 0) + 1;
        if (status === 'rejected') t.stats.rejected = (t.stats.rejected || 0) + 1;
      }
    }
    state.sampleDecisionsByTask[t.id][id] = { status, label, time: Date.now(), reason: status === 'rejected' ? '需返工' : '—' };
    syncTaskHeader();
    renderAnnotateQueue();
    renderRightFlow();
  };

  const gotoNextSample = () => {
    const total = queueTotal();
    const t = activeTask();
    if (!t || !state.queue.focusId) return;
    const m = state.queue.focusId.match(/^(IMG|CAD|BIM|TXT)\-(\d{6})$/i);
    if (!m) return;
    const idx = Number(m[2]);
    const nextIdx = Math.min(total, idx + 1);
    const pages = Math.max(1, Math.ceil(total / state.queue.pageSize));
    state.queue.page = clamp(Math.ceil(nextIdx / state.queue.pageSize), 1, pages);
    state.queue.focusId = `${m[1].toUpperCase()}-${String(nextIdx).padStart(6, '0')}`;
    renderAnnotateQueue();
    renderPanel();
  };

  if (prePass) prePass.addEventListener('click', () => { applyDecision('passed'); toast('success', '已通过', '预标注已确认（原型演示）'); gotoNextSample(); });
  if (preChange) preChange.addEventListener('click', () => { applyDecision('passed'); toast('success', '已改类并通过', '已更新类别并确认（原型演示）'); gotoNextSample(); });
  if (preReject) preReject.addEventListener('click', () => { applyDecision('rejected'); toast('success', '已驳回', '样本已驳回，进入返工队列（原型演示）'); gotoNextSample(); });

  const tpl = $('#p_tpl');
  if (tpl) tpl.addEventListener('click', () => applyTemplateDefaults());

  const del = $('#p_del');
  if (del) del.addEventListener('click', () => {
    if (!state.activeAnnoId) {
      toast('error', '未选中标注', '请先在工作区点击一个标注，再执行删除');
      return;
    }
    deleteActiveAnno();
  });

  const link = $('#p_link');
  if (link) link.addEventListener('click', () => {
    if (state.module === 'cad') openStandardRulesModal();
    else toast('success', '已关联', '已关联规范/巡检记录（原型演示）');
  });

  const ver = $('#p_ver');
  if (ver) ver.addEventListener('click', () => toast('success', '版本已关联', 'BIM模型版本：V2.0'));

  const shot = $('#p_shot');
  if (shot) shot.addEventListener('click', () => toast('success', '导出成功', '已导出标注截图（原型演示）'));

  const cap = $('#p_cap');
  if (cap) cap.addEventListener('click', () => toast('success', '截图已留存', '已生成当前帧截图（原型演示）'));

  const exp = $('#p_export');
  if (exp) exp.addEventListener('click', () => toast('success', '导出完成', '已批量导出标注结果（原型演示）'));
}

function wireAutosaveInputs() {
  const panel = $('#panelBody');
  if (!panel) return;
  $$('input, select, textarea', panel).forEach(inp => {
    inp.addEventListener('input', () => {
      setDirty(true);
      scheduleAutosave();
    });
  });
}

function scheduleAutosave() {
  $('#autosaveState').textContent = '同步中…';
  if (state.autosaveTimer) clearTimeout(state.autosaveTimer);
  state.autosaveTimer = setTimeout(() => {
    try {
      const data = collectPanelValues();
      localStorage.setItem('mm_anno_props_draft_' + state.module, JSON.stringify(data));
      $('#autosaveState').textContent = '已同步';
    } catch {
      $('#autosaveState').textContent = '未同步';
    }
  }, 500);
}

function collectPanelValues() {
  const panel = $('#panelBody');
  const values = {};
  if (!panel) return values;
  $$('input, select, textarea', panel).forEach(el => {
    if (!el.id) return;
    values[el.id] = el.value;
  });
  values._annoId = state.activeAnnoId;
  values._module = state.module;
  values._time = Date.now();
  return values;
}

function doSave() {
  const sid = String(state.queue?.focusId || '');
  const chk = checkAction('anno_save', { sampleId: sid });
  if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
  if (sid) {
    try {
      if (!acquireLock(sid)) {
        toast('error', '保存失败', '该样本正在由他人处理');
        return;
      }
    } catch { }
  }
  try {
    const data = collectPanelValues();
    localStorage.setItem(propsSavedKey(), JSON.stringify(data));
    $('#autosaveState').textContent = '已同步';
  } catch { }

  try {
    const snap = geometrySnapshot(state.module);
    localStorage.setItem(geomSavedKey(state.module), JSON.stringify(snap));
  } catch { }

  if (sid) {
    try { applySampleDecision(sid, 'done', decisions()[sid]?.label || ''); } catch { }
    try { renderAnnotateQueue(); } catch { }
  }
  setDirty(false);
  syncActionGuards();
  toast('success', '保存成功', '标注与属性已保存（3秒后自动消失）');
}

function deleteActiveAnno() {
  const id = state.activeAnnoId;
  if (!id) return;
  const el = $(`#annoLayer .anno[data-anno-id="${CSS.escape(id)}"]`);
  if (el) el.remove();
  const v = $(`#vectorAnnoLayer [data-anno-id="${CSS.escape(id)}"]`);
  if (v) v.remove();
  try { localStorage.removeItem(propsSavedKey()); } catch { }
  state.history.push({ type: 'delete', id });
  state.redo.length = 0;
  state.activeAnnoId = null;
  renderPanel();
  toast('success', '已删除', '标注已删除');
  setDirty(true);
}

function stepFrame(step) {
  state.frame = clamp(state.frame + step, 1, state.frameTotal);
  updateFrameUI();
  setDirty(true);
}

function updateFrameUI() {
  $('#frameText').textContent = `${state.frame}/${state.frameTotal}`;
  const pct = (state.frame / state.frameTotal) * 100;
  $('#scrubFill').style.width = `${pct}%`;
}

function togglePlay() {
  state.playing = !state.playing;
  $('#playText').textContent = state.playing ? '暂停' : '播放';
  $('#playIcon').setAttribute('d', state.playing ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
  if (state.playing) toast('success', '开始播放', '视频播放中（原型演示）');
}

