function buildAnnotateWorklistHTML() {
  const t = activeTask();
  const total = queueTotal();
  const done = queueDone();
  const anno = taskAnnoType(t) || '—';
  const type = typeLabel(normalizeInputType(t?.inputType || state.taskDraft.inputType));

  const want = 30;
  const take = Math.min(Math.max(8, want), Math.max(8, total || 50));
  const list = [];
  for (let i = 1; i <= Math.min(total || 200, take); i++) list.push(queueItemAt(i));

  const role = String(state.currentUser?.role || 'annotator');

  const qcView = String(state.worklist.qcView || 'pending');
  const qcPendingSet = (st) => (st === 'submitted' || st === 'review' || st === 'low');
  const qcDoneSet = (st) => (st === 'passed');
  const qcRejectSet = (st) => (st === 'rejected');

  const reworkOnly = !!state.worklist.reworkOnly;
  const mine = String(state.currentUser?.name || '');
  const view = (role === 'qc')
    ? list.filter(it => {
      const st = it.status;
      if (qcView === 'all') return qcPendingSet(st) || qcDoneSet(st) || qcRejectSet(st);
      if (qcView === 'pending') return qcPendingSet(st);
      if (qcView === 'done') return qcDoneSet(st);
      if (qcView === 'rejected') return qcRejectSet(st);
      return true;
    })
    : (reworkOnly ? list.filter(it => it.status === 'rejected' && (!it.assignee || it.assignee === mine)) : list);

  const qcCountPending = list.filter(it => qcPendingSet(it.status)).length;
  const qcCountDone = list.filter(it => qcDoneSet(it.status)).length;
  const qcCountRejected = list.filter(it => qcRejectSet(it.status)).length;

  const rows = view.map(it => {
    const st = it.status;
    const cls = (st === 'done' || st === 'passed') ? 'success'
      : (st === 'submitted') ? 'warn'
        : (st === 'review' || st === 'low') ? 'warn'
          : (st === 'rejected') ? 'danger' : '';

    const stText = (role === 'qc')
      ? ((st === 'submitted') ? '待质检' : (st === 'passed') ? '已完成' : (st === 'rejected') ? '打回' : (st === 'todo') ? '未提交' : (st === 'done') ? '已标注未提交' : (st === 'review') ? '待质检' : (st === 'low') ? '待质检(低置信度)' : st)
      : ((st === 'todo') ? '未开始' : (st === 'done') ? '已完成' : (st === 'submitted') ? '已提交' : (st === 'review') ? '待审核' : (st === 'low') ? '低置信度' : (st === 'passed') ? '已通过' : (st === 'rejected') ? '已驳回' : st);
    const btnText = (role === 'qc') ? '进入质检' : ((st === 'todo') ? '开始' : '继续');
    return `
          <tr data-sid="${it.id}" style="cursor:pointer;">
            <td class="mono">${it.id}</td>
            <td>${escapeHTML(it.title)}</td>
            <td><span class="badge ${cls}">${stText}</span></td>
            <td class="muted">${escapeHTML(it.sub || '')}</td>
            <td style="text-align:right;"><button class="miniBtn" data-act="open" data-sid="${it.id}" type="button">${btnText}</button></td>
          </tr>
        `;
  }).join('');

  const qcTabs = (role === 'qc') ? `
        <div id="qcWorkTabs" style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="miniBtn" data-qc="pending" type="button" aria-pressed="${qcView === 'pending' ? 'true' : 'false'}">待质检 <span class="badge">${qcCountPending}</span></button>
          <button class="miniBtn" data-qc="done" type="button" aria-pressed="${qcView === 'done' ? 'true' : 'false'}">已完成 <span class="badge">${qcCountDone}</span></button>
          <button class="miniBtn" data-qc="rejected" type="button" aria-pressed="${qcView === 'rejected' ? 'true' : 'false'}">打回 <span class="badge">${qcCountRejected}</span></button>
          <button class="miniBtn" data-qc="all" type="button" aria-pressed="${qcView === 'all' ? 'true' : 'false'}">全部</button>
        </div>
      ` : '';

  return `
        <div class="pageGrid">
          <div class="card">
            <div class="cardHead">
              <div>
                <div class="cardTitle">${String(state.currentUser?.role || 'annotator') === 'qc' ? '质检执行 · 我的工作列表' : '标注执行 · 我的工作列表'}</div>
                <div class="cardDesc">${String(state.currentUser?.role || 'annotator') === 'qc' ? '聚焦待质检/已完成/打回。' : '任务分配、完成状态与下一条跳转。'}</div>
              </div>
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
                <span class="badge">任务：${t?.id || '-'}</span>
                <span class="badge">类型：${type} · ${escapeHTML(anno)}</span>
                <span class="badge">进度：${formatNum(done)}/${formatNum(total)}</span>
                ${role === 'qc' ? qcTabs : `
                  <label class="pill" style="height:30px; gap:8px;">
                    <input type="checkbox" id="workReworkOnly" ${reworkOnly ? 'checked' : ''} />
                    <span>只看返工</span>
                  </label>
                `}
                <button class="btn btnPrimary" id="btnWorkNext" type="button">进入下一条</button>
              </div>
            </div>
            <div style="margin-top:10px;">${lifecycleHTML('annotate')}</div>
            <div style="margin-top:12px;">
              <table class="table" id="worklistTable">
                <thead><tr><th>样本ID</th><th>内容</th><th>状态</th><th>说明</th><th></th></tr></thead>
                <tbody>${rows}</tbody>
              </table>
            </div>
          </div>
        </div>
      `;
}

function wireAnnotateWorklist() {
  const reworkOnly = $('#workReworkOnly');
  if (reworkOnly) reworkOnly.addEventListener('change', () => {
    state.worklist.reworkOnly = !!reworkOnly.checked;
    renderCenterFlow();
  });

  const qcTabs = $$('#qcWorkTabs .miniBtn');
  if (qcTabs.length) {
    qcTabs.forEach(b => {
      b.addEventListener('click', () => {
        state.worklist.qcView = b.getAttribute('data-qc') || 'pending';
        renderCenterFlow();
      });
    });
  }

  const openOne = (sid) => {
    if (!sid) return;
    const from = state.queue.focusId;
    if (!moveFocusWithLock(from, sid)) return;
    const mine = String(state.currentUser?.name || '');
    if (state.currentUser?.role === 'annotator' && mine) {
      const store = dispatchStore();
      if (!store[sid]) store[sid] = { assignee: mine, time: Date.now() };
    }
    state.annotateView = 'workspace';
    renderCenterFlow();
    renderAnnotateQueue();
    renderPanel();
  };

  const nextBtn = $('#btnWorkNext');
  if (nextBtn) nextBtn.addEventListener('click', () => {
    const t = activeTask();
    const total = queueTotal();
    const mod = t?.module || state.module;
    const prefix = (mod === 'cad') ? 'CAD' : (mod === 'bim') ? 'BIM' : (mod === 'text') ? 'TXT' : 'IMG';
    const mine = String(state.currentUser?.name || '');
    const store = decisions();
    const disp = dispatchStore();
    const cap = Math.min(total || 999999, 240);
    let target = '';
    const role = String(state.currentUser?.role || 'annotator');

    if (role === 'qc') {
      const qcView = String(state.worklist.qcView || 'pending');
      const match = (st) => {
        if (qcView === 'all') return (st === 'submitted' || st === 'review' || st === 'low' || st === 'passed' || st === 'rejected');
        if (qcView === 'pending') return (st === 'submitted' || st === 'review' || st === 'low');
        if (qcView === 'done') return st === 'passed';
        if (qcView === 'rejected') return st === 'rejected';
        return true;
      };
      for (let i = 1; i <= cap; i++) {
        const it = queueItemAt(i);
        if (it && match(it.status)) { target = it.id; break; }
      }
    }

    for (let i = 1; i <= cap; i++) {
      const id = `${prefix}-${String(i).padStart(6, '0')}`;
      const d = store[id];
      const a = disp[id]?.assignee || '';
      if (d && d.status === 'rejected' && (!a || a === mine)) { target = id; break; }
    }
    if (!target) {
      for (let i = 1; i <= cap; i++) {
        const id = `${prefix}-${String(i).padStart(6, '0')}`;
        const d = store[id];
        if (!d || d.status === 'todo') { target = id; break; }
      }
    }
    if (!target) {
      const idx = Math.min(total || 999999, (queueDone() || 0) + 1);
      target = `${prefix}-${String(idx).padStart(6, '0')}`;
    }
    openOne(target);
  });

  $$('#worklistTable tbody tr').forEach(tr => {
    tr.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      const sid = btn ? btn.getAttribute('data-sid') : tr.getAttribute('data-sid');
      openOne(sid);
    });
  });
}

function openAnnotatePreviewForSampleId(sampleId) {
  const sid = String(sampleId || '');
  if (!sid) {
    toast('error', '未选择样本', '请先选择一条样本');
    return;
  }
  state.queue.focusId = sid;
  if (isMultiPage()) {
    navTo('task-annotate.html', { taskId: state.activeTaskId, flow: 'annotate', role: 'annotator', preview: '1' });
    return;
  }
  toast('success', '预览标注详情', '已定位样本并进入标注工作台（原型演示）');
  setFlow('annotate');
}

function renderQueueViewport() {
  const queueList = $('#queueList');
  const inner = $('#queueListInner');
  if (!queueList || !inner) return;
  const items = state.queue._virtualItems || [];
  const rowH = state.queue.rowH || 62;
  const overscan = 10;

  const viewH = queueList.clientHeight || 420;
  const scrollTop = queueList.scrollTop || 0;
  state.queue.scrollTop = scrollTop;

  const start = Math.max(0, Math.floor(scrollTop / rowH) - overscan);
  const end = Math.min(items.length, Math.ceil((scrollTop + viewH) / rowH) + overscan);
  inner.style.height = `${items.length * rowH}px`;
  inner.innerHTML = '';

  const frag = document.createDocumentFragment();
  for (let i = start; i < end; i++) {
    const it = items[i];
    const checked = state.queue.selectedIds.includes(it.id);
    const active = state.queue.focusId === it.id;
    const el = document.createElement('div');
    el.className = `queueItem ${active ? 'active' : ''}`;
    el.setAttribute('data-id', it.id);
    el.style.top = `${i * rowH}px`;
    el.style.cursor = 'pointer';
    el.innerHTML = `
          <input type="checkbox" class="qCheck" data-id="${it.id}" ${checked ? 'checked' : ''} />
          <div style="flex:1; min-width:0;">
            <div class="id">${it.id}</div>
            <div class="sub">${it.title} · ${it.sub}</div>
          </div>
        `;
    frag.appendChild(el);
  }
  inner.appendChild(frag);
}

function enforceStrictSelection() {
  if (state.queue.keepSelection) return;
  const keep = new Set(state.queue.viewIds || []);
  state.queue.selectedIds = state.queue.selectedIds.filter(id => keep.has(id));
}

function renderAnnotateQueue() {
  const t = activeTask();
  const total = queueTotal();
  const done = queueDone();

  if (state.queue.selectedOnly && (!state.queue.selectedIds || !state.queue.selectedIds.length)) {
    state.queue.selectedOnly = false;
  }

  const q0 = (state.queue.q || '').trim();
  if (q0 === '' && t && t.workMode !== 'review_prelabel' && (state.queue.status === 'review' || state.queue.status === 'low')) {
    state.queue.status = 'todo';
  }

  const selectedOnly = !!state.queue.selectedOnly;
  const viewTotal = selectedOnly ? (state.queue.selectedIds.length || 0) : total;
  const pages = Math.max(1, Math.ceil(viewTotal / state.queue.pageSize));
  state.queue.page = clamp(state.queue.page, 1, pages);

  const list = [];
  if (selectedOnly) {
    const startIdx = (state.queue.page - 1) * state.queue.pageSize;
    const endIdx = Math.min(viewTotal, startIdx + state.queue.pageSize);
    const ids = state.queue.selectedIds.slice(startIdx, endIdx);
    ids.forEach(id => {
      const it = queueItemById(id);
      if (it) list.push(it);
    });
  } else {
    const start = (state.queue.page - 1) * state.queue.pageSize + 1;
    const end = Math.min(total, start + state.queue.pageSize - 1);
    for (let i = start; i <= end; i++) list.push(queueItemAt(i));
  }

  const q = q0;

  const minV = Number(state.queue.confMin);
  const maxV = Number(state.queue.confMax);
  const hasMin = !Number.isNaN(minV) && String(state.queue.confMin).trim() !== '';
  const hasMax = !Number.isNaN(maxV) && String(state.queue.confMax).trim() !== '';
  const confOk = (it) => {
    const p = Math.round((it.confidence || 0) * 100);
    if (hasMin && p < minV) return false;
    if (hasMax && p > maxV) return false;
    return true;
  };

  const thrOk = (it) => {
    if (!state.queue.belowThrOnly) return true;
    return (it.confidence || 0) < (it.threshold || 0);
  };

  const byStatus = (it) => {
    if (state.queue.status === 'all') return true;
    if (state.queue.status === 'todo') return it.status === 'todo';
    if (state.queue.status === 'done') return it.status === 'done' || it.status === 'submitted' || it.status === 'passed' || it.status === 'rejected';
    if (state.queue.status === 'review') return it.status === 'review' || it.status === 'low';
    if (state.queue.status === 'low') return it.status === 'low';
    return true;
  };
  const base = list.filter(it => byStatus(it) && confOk(it) && thrOk(it));
  const filtered = q ? base.filter(it => (`${it.id} ${it.title} ${it.sub}`).toLowerCase().includes(q.toLowerCase())) : base;

  state.queue.viewIds = filtered.map(x => x.id);
  enforceStrictSelection();

  if (!state.queue.focusId && filtered.length) {
    state.queue.focusId = filtered[0].id;
  }

  const qStatus = $('#qStatus');
  const qSearch = $('#qSearch');
  const qPageSize = $('#qPageSize');
  const qKeep = $('#qKeep');
  const qSelectedOnly = $('#qSelectedOnly');
  const qBelowThr = $('#qBelowThr');
  const qConfMin = $('#qConfMin');
  const qConfMax = $('#qConfMax');
  if (qStatus) qStatus.value = state.queue.status;
  if (qSearch) qSearch.value = state.queue.q;
  if (qPageSize) qPageSize.value = String(state.queue.pageSize);
  if (qKeep) qKeep.checked = !!state.queue.keepSelection;
  if (qSelectedOnly) qSelectedOnly.checked = !!state.queue.selectedOnly;
  if (qBelowThr) qBelowThr.checked = !!state.queue.belowThrOnly;
  if (qConfMin) qConfMin.value = String(state.queue.confMin ?? '');
  if (qConfMax) qConfMax.value = String(state.queue.confMax ?? '');

  const setStat = (id, label, value) => {
    const el = $(id);
    if (!el) return;
    el.innerHTML = `<span class="n">${formatNum(value)}</span><span class="l">${label}</span>`;
  };
  setStat('#qTotal', '总量', total);
  setStat('#qDone', '已完成', done);

  const est = queueEstimatePending(total, done);
  setStat('#qTodo', '未标注', est.todo);
  setStat('#qReview', '待审', est.review);
  setStat('#qLow', '低置信度', est.low);
  setStat('#qSelected', '已选', state.queue.selectedIds.length);
  $('#qPageText').textContent = `${state.queue.page}/${pages}`;

  state.queue._virtualItems = filtered;

  const queueList = $('#queueList');
  if (queueList) {
    if (!state.queue.useVirtual) queueList.scrollTop = 0;
    if (state.queue.useVirtual) queueList.scrollTop = state.queue.scrollTop || 0;
  }
  if (state.queue.useVirtual) {
    renderQueueViewport();
  } else {
    renderQueueList(filtered);
  }

  $('#qSelectAll').checked = filtered.length > 0 && filtered.every(x => state.queue.selectedIds.includes(x.id));
  updateBatchButton();
  syncTaskHeader();
  try { syncActionGuards(); } catch { }
}

function renderQueueList(items) {
  const inner = $('#queueListInner');
  if (!inner) return;
  inner.classList.add('nonVirtual');
  inner.innerHTML = '';

  const groups = {
    todo: { title: '未标注', items: [] },
    review: { title: '待审核', items: [] },
    done: { title: '已标注', items: [] }
  };
  (items || []).forEach(it => {
    const k = (it.status === 'todo') ? 'todo' : ((it.status === 'review' || it.status === 'low') ? 'review' : 'done');
    groups[k].items.push(it);
  });
  const order = ['todo', 'review', 'done'].filter(k => groups[k].items.length);

  const frag = document.createDocumentFragment();
  order.forEach(k => {
    const g = groups[k];
    const collapsed = !!(state.queue.groupCollapsed && state.queue.groupCollapsed[k]);
    const h = document.createElement('div');
    if (k === 'todo') {
      // Check if all items in this group are selected
      const allSelected = g.items.length > 0 && g.items.every(it => state.queue.selectedIds.includes(it.id));
      const indeterminate = !allSelected && g.items.some(it => state.queue.selectedIds.includes(it.id));

      h.className = `queueGroup queueSelectAllHeader`;
      h.setAttribute('data-group', k);
      h.style.cursor = 'pointer';
      h.style.background = 'var(--panel)';
      h.style.borderBottom = '1px solid var(--border)';
      h.style.borderRadius = '12px 12px 0 0';
      h.innerHTML = `
          <div style="display:flex; align-items:center; gap:8px;">
            <input type="checkbox" class="qCheckHeader" ${allSelected ? 'checked' : ''} style="pointer-events:none;" />
            <div class="gTitle" style="font-size:13px; font-weight:600;">全部选中</div>
          </div>
          <div class="gMeta">
            <span class="badge" style="background:var(--bg);">${formatNum(g.items.length)}</span>
          </div>
       `;
      // Manually handle click via delegation in wireAnnotateQueue or add listener here if easier
    } else {
      h.className = `queueGroup ${collapsed ? 'collapsed' : ''}`;
      h.setAttribute('data-group', k);
      h.innerHTML = `
          <div class="gTitle">${g.title}</div>
          <div class="gMeta">
            <span class="badge">${formatNum(g.items.length)}</span>
            <span class="gCaret">${collapsed ? '▶' : '▼'}</span>
          </div>
        `;
    }
    frag.appendChild(h);
    if (collapsed) return;
    g.items.forEach(it => {
      const checked = state.queue.selectedIds.includes(it.id);
      const active = state.queue.focusId === it.id;
      const mod = String(it.id || '').split('-')[0].toUpperCase();
      const type = (mod === 'CAD') ? 'CAD' : (mod === 'BIM') ? 'BIM' : (mod === 'TXT') ? 'TXT' : 'IMG';
      const statusText = (it.status === 'todo') ? '未标注'
        : (it.status === 'review') ? '待审核'
          : (it.status === 'low') ? '低置信度'
            : (it.status === 'submitted') ? '已提交'
              : (it.status === 'passed') ? '已通过'
                : (it.status === 'rejected') ? '已驳回'
                  : '已标注';

      const el = document.createElement('div');
      el.className = `queueItem ${active ? 'active' : ''}`;
      el.setAttribute('data-id', it.id);
      el.style.cursor = 'pointer';
      // Force flex row on the container level just in case, though .queueItem is display:flex in app.css
      el.style.display = 'flex';
      el.style.alignItems = 'center';

      el.innerHTML = `
            <div style="display:flex; align-items:center; padding-right:8px;">
              <input type="checkbox" class="qCheck" data-id="${it.id}" ${checked ? 'checked' : ''} />
            </div>
            <!-- OVERRIDE flex-direction: column from app.css -->
            <div class="qMain" style="flex:1; min-width:0; display:flex; flex-direction:row !important; align-items:center; justify-content:space-between; gap:8px;">
              <div style="flex:1; min-width:0;">
                <div class="qCore" style="display:flex; align-items:center; gap:6px; margin-bottom:2px;">
                    <span class="id mono" style="font-weight:600; color:var(--text); font-size:13px;">${it.id}</span>
                    <span class="stDot ${it.status}"></span>
                </div>
                <div class="qDetail" style="font-size:12px; color:var(--text2); overflow:hidden; white-space:nowrap; text-overflow:ellipsis;">
                    ${escapeHTML(it.title || '无标题')}
                </div>
              </div>
              <div class="qThumb" style="width:40px; height:40px; flex:0 0 40px; border-radius:4px; overflow:hidden; background:var(--bg2); display:flex; align-items:center; justify-content:center; border:1px solid var(--border);">
                 ${(type === 'CAD') ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:20px; height:20px; opacity:0.6; color:#666;"><rect x="3" y="3" width="18" height="18" rx="2"/><polyline points="21 15 16 10 5 21"/></svg>`
          : (type === 'BIM') ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:20px; height:20px; opacity:0.6; color:#1890ff;"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`
            : (type === 'TXT') ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:20px; height:20px; opacity:0.6; color:#52c41a;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
              : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:20px; height:20px; opacity:0.6; color:#fa8c16;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`}
              </div>
            </div>
          `;
      frag.appendChild(el);
    });
  });

  inner.appendChild(frag);
}

function wireAnnotateQueue() {
  const qRefresh = $('#qRefresh');
  if (qRefresh) qRefresh.addEventListener('click', () => { renderAnnotateQueue(); toast('success', '已刷新', '队列已刷新（原型演示）'); });

  const qBoard = $('#qBoard');
  if (qBoard) qBoard.addEventListener('click', () => openDispatchModal());

  const qWide = $('#qWide');
  if (qWide) qWide.addEventListener('click', () => openQueueWide());

  const qStatus = $('#qStatus');
  const qSearch = $('#qSearch');
  if (qStatus) qStatus.addEventListener('change', () => { state.queue.status = qStatus.value; state.queue.page = 1; state.queue.scrollTop = 0; renderAnnotateQueue(); });
  if (qSearch) qSearch.addEventListener('input', () => { state.queue.q = qSearch.value; state.queue.scrollTop = 0; renderAnnotateQueue(); });

  const qPageSize = $('#qPageSize');
  if (qPageSize) qPageSize.addEventListener('change', () => {
    state.queue.pageSize = Number(qPageSize.value) || state.queue.pageSize;
    state.queue.page = 1;
    state.queue.scrollTop = 0;
    renderAnnotateQueue();
  });

  const qKeep = $('#qKeep');
  if (qKeep) qKeep.addEventListener('change', () => {
    state.queue.keepSelection = !!qKeep.checked;
    enforceStrictSelection();
    renderAnnotateQueue();
  });

  const qSelectedOnly = $('#qSelectedOnly');
  if (qSelectedOnly) qSelectedOnly.addEventListener('change', () => {
    state.queue.selectedOnly = !!qSelectedOnly.checked;
    state.queue.page = 1;
    state.queue.scrollTop = 0;
    renderAnnotateQueue();
  });

  const qBelowThr = $('#qBelowThr');
  if (qBelowThr) qBelowThr.addEventListener('change', () => {
    state.queue.belowThrOnly = !!qBelowThr.checked;
    state.queue.scrollTop = 0;
    renderAnnotateQueue();
  });

  const qConfMin = $('#qConfMin');
  const qConfMax = $('#qConfMax');
  const qConfReset = $('#qConfReset');
  if (qConfMin) qConfMin.addEventListener('input', () => { state.queue.confMin = qConfMin.value; state.queue.scrollTop = 0; renderAnnotateQueue(); });
  if (qConfMax) qConfMax.addEventListener('input', () => { state.queue.confMax = qConfMax.value; state.queue.scrollTop = 0; renderAnnotateQueue(); });
  if (qConfReset) qConfReset.addEventListener('click', () => {
    state.queue.confMin = '';
    state.queue.confMax = '';
    state.queue.scrollTop = 0;
    renderAnnotateQueue();
  });

  const qClear = $('#qClear');
  if (qClear) qClear.addEventListener('click', () => {
    state.queue.selectedIds = [];
    renderAnnotateQueue();
  });

  const qLocate = $('#qLocate');
  const qSample = $('#qSample');
  if (qLocate && qSearch) qLocate.addEventListener('click', () => {
    if (state.queue.selectedOnly) {
      state.queue.selectedOnly = false;
      if ($('#qSelectedOnly')) $('#qSelectedOnly').checked = false;
      renderAnnotateQueue();
    }
    const raw = (qSearch.value || '').trim();
    const m = raw.match(/^(IMG|CAD|BIM|TXT)\-(\d{6})$/i);
    if (!m) {
      toast('error', '无法定位', '请输入样本ID，例如 IMG-000120');
      return;
    }
    const idx = Number(m[2]);
    const total = queueTotal();
    if (!idx || idx < 1 || idx > total) {
      toast('error', '超出范围', `样本序号范围 1~${formatNum(total)} `);
      return;
    }
    const pages = Math.max(1, Math.ceil(total / state.queue.pageSize));
    state.queue.page = clamp(Math.ceil(idx / state.queue.pageSize), 1, pages);
    state.queue.focusId = `${m[1].toUpperCase()} -${String(idx).padStart(6, '0')} `;
    renderAnnotateQueue();
    renderPanel();
    toast('success', '已定位', `已跳转到：${state.queue.focusId} `);
  });

  if (qSample) qSample.addEventListener('click', () => {
    if (state.queue.selectedOnly) {
      state.queue.selectedOnly = false;
      if ($('#qSelectedOnly')) $('#qSelectedOnly').checked = false;
      renderAnnotateQueue();
    }
    const total = queueTotal();
    const idx = Math.max(1, Math.min(total, 1 + Math.floor(Math.random() * total)));
    const t = activeTask();
    const mod = t?.module || state.module;
    const prefix = (mod === 'cad') ? 'CAD' : (mod === 'bim') ? 'BIM' : (mod === 'text') ? 'TXT' : 'IMG';
    const pages = Math.max(1, Math.ceil(total / state.queue.pageSize));
    state.queue.page = clamp(Math.ceil(idx / state.queue.pageSize), 1, pages);
    state.queue.focusId = `${prefix} -${String(idx).padStart(6, '0')} `;
    renderAnnotateQueue();
    renderPanel();
    toast('success', '已抽样', `随机抽到：${state.queue.focusId} `);
  });

  const qPrev = $('#qPrev');
  const qNext = $('#qNext');
  const qGo = $('#qGo');
  const qJump = $('#qJump');

  if (qPrev) qPrev.addEventListener('click', () => { state.queue.page -= 1; state.queue.scrollTop = 0; renderAnnotateQueue(); });
  if (qNext) qNext.addEventListener('click', () => { state.queue.page += 1; state.queue.scrollTop = 0; renderAnnotateQueue(); });
  if (qGo && qJump) qGo.addEventListener('click', () => { state.queue.page = Number(qJump.value) || state.queue.page; state.queue.scrollTop = 0; renderAnnotateQueue(); });

  const qSelectAll = $('#qSelectAll');
  if (qSelectAll) qSelectAll.addEventListener('change', () => {
    const ids = (state.queue.viewIds || []).slice();
    if (qSelectAll.checked) {
      ids.forEach(id => { if (!state.queue.selectedIds.includes(id)) state.queue.selectedIds.push(id); });
    } else {
      state.queue.selectedIds = state.queue.selectedIds.filter(id => !ids.includes(id));
    }
    renderAnnotateQueue();
  });

  const list = $('#queueList');
  if (list && !list.dataset.wired) {
    list.dataset.wired = '1';
    list.addEventListener('scroll', () => {
      if (state.queue.useVirtual) renderQueueViewport();
    });
    list.addEventListener('click', (e) => {
      const item = e.target.closest('.queueItem');
      if (!item) return;
      const isCheck = e.target && e.target.classList && e.target.classList.contains('qCheck');
      if (isCheck) return;
      const id = item.getAttribute('data-id');
      state.queue.focusId = id;
      toast('success', '已打开样本', `当前样本：${id}（原型演示）`);
      renderAnnotateQueue();
      renderPanel();
      try { syncActionGuards(); } catch { }
    });

    list.addEventListener('change', (e) => {
      const chk = e.target;
      if (!chk || !chk.classList || !chk.classList.contains('qCheck')) return;
      const id = chk.getAttribute('data-id');
      if (chk.checked) {
        if (!state.queue.selectedIds.includes(id)) state.queue.selectedIds.push(id);
      } else {
        state.queue.selectedIds = state.queue.selectedIds.filter(x => x !== id);
      }
      renderAnnotateQueue();
      try { syncActionGuards(); } catch { }
    });

    // Handle Select All Header Click
    list.addEventListener('click', (e) => {
      const header = e.target.closest('.queueSelectAllHeader');
      if (header) {
        const groupKey = header.getAttribute('data-group');
        if (groupKey === 'todo') { // Currently only applied to todo group
          // Filter all visible items that are 'todo'
          const task = activeTask();
          const todoIds = (state.queue.viewIds || []).filter(id => {
            const s = getSampleStatus(id); // define helper or lookup
            return s === 'todo';
          });

          const allSelected = todoIds.length > 0 && todoIds.every(id => state.queue.selectedIds.includes(id));

          if (allSelected) {
            // Deselect all todo items
            state.queue.selectedIds = state.queue.selectedIds.filter(id => !todoIds.includes(id));
          } else {
            // Select all todo items
            todoIds.forEach(id => {
              if (!state.queue.selectedIds.includes(id)) state.queue.selectedIds.push(id);
            });
          }
          renderAnnotateQueue();
          try { syncActionGuards(); } catch { }
        }
      }
    });
  }

  function getSampleStatus(id) {
    const task = activeTask();
    if (!task) return 'todo';
    const dec = state.sampleDecisionsByTask?.[task.id]?.[id];
    if (dec && dec.status) return dec.status;
    return 'todo';
    // This is a simplified lookup. The actual one uses dispatch too possibly.
    // Ensure this matches 'renderAnnotateQueue' logic.
  }

  const qPass = $('#qPass');
  if (qPass) qPass.addEventListener('click', () => {
    const ids = state.queue.selectedIds.slice();
    const chk = checkAction('anno_batch_pass', { sampleIds: ids });
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    ids.forEach(id => {
      const label = getPrelabelCandidate(id)?.label || '';
      applySampleDecision(id, 'passed', label);
    });
    toast('success', '批量通过', `已处理${ids.length} 条（原型演示）`);
    renderAnnotateQueue();
    renderPanel();
    try { syncActionGuards(); } catch { }
  });

  const qReject = $('#qReject');
  if (qReject) qReject.addEventListener('click', () => {
    const ids = state.queue.selectedIds.slice();
    const chk = checkAction('anno_batch_reject', { sampleIds: ids });
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    ids.forEach(id => applySampleDecision(id, 'rejected', ''));
    toast('success', '批量驳回', `已处理${ids.length} 条（原型演示）`);
    renderAnnotateQueue();
    renderPanel();
    try { syncActionGuards(); } catch { }
  });

  const qExport = $('#qExport');
  if (qExport) qExport.addEventListener('click', () => {
    const ids = state.queue.selectedIds.slice();
    const chk = checkAction('anno_export', { sampleIds: ids });
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    const store = decisions();
    const rows = [['id', 'status', 'label', 'time']];
    ids.forEach(id => {
      const d = store[id];
      rows.push([id, d?.status || '', d?.label || '', d?.time ? new Date(d.time).toISOString() : '']);
    });
    const csv = rows.map(r => r.map(x => `"${String(x).replaceAll('"', '""')}"`).join(', ')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `export_${activeTask()?.id || 'task'}_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('success', '已导出', `已导出${ids.length}条CSV（原型演示）`);
  });
}

function updateBatchButton() {
  const label = $('#btnBatchLabel');
  if (!label) return;
  const n = state.queue.selectedIds.length;
  label.textContent = n ? `批量操作（${n}）` : '批量操作';

  // Also update Select All Header Checkbox if it exists in DOM
  // But renderAnnotateQueue re-renders it anyway.
}

function getSampleStatus(id) {
  const task = activeTask();
  if (!task) return 'todo';
  const dec = state.sampleDecisionsByTask?.[task.id]?.[id];
  if (dec && dec.status) return dec.status;
  return 'todo';
}

