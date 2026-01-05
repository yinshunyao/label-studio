

function wireAnnoGuide() {
  const close = () => { const m = $('#annoGuideMask'); if (m) m.style.display = 'none'; };
  const c1 = $('#btnCloseAnnoGuide');
  const c2 = $('#btnCloseAnnoGuideTop');
  const dont = $('#btnAnnoGuideDontShow');
  if (c1) c1.addEventListener('click', close);
  if (c2) c2.addEventListener('click', close);
  if (dont) dont.addEventListener('click', () => {
    try { localStorage.setItem('mm_anno_guide_seen', '1'); } catch { }
    close();
  });
}

function computeRangeProgress(start, end) {
  const t = activeTask();
  const s = Number(start) || 1;
  const e = Number(end) || s;
  const total = Math.max(0, e - s + 1);
  const doneAll = Number(t?.stats?.done || 0) || 0;
  const baseDone = Math.max(0, Math.min(total, doneAll - s + 1));
  const doneStates = new Set(['done', 'submitted', 'passed', 'rejected']);
  const dmap = decisions();
  let extra = 0;
  Object.keys(dmap || {}).forEach(id => {
    const m = String(id || '').match(/^(IMG|CAD|BIM|TXT)\-(\d{6})$/i);
    if (!m) return;
    const idx = Number(m[2]);
    if (!(idx > doneAll && idx >= s && idx <= e)) return;
    const st = String(dmap[id]?.status || '');
    if (doneStates.has(st)) extra += 1;
  });
  const done = Math.min(total, baseDone + extra);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return { total, done, pct };
}

function setBtnGuard(btn, res) {
  if (!btn) return;
  btn.disabled = !res.ok;
  btn.title = res.ok ? '' : res.desc;
}

function syncActionGuards() {
  try {
    setBtnGuard($('#btnSave'), checkAction('anno_save', { sampleId: state.queue?.focusId }));
    setBtnGuard($('#btnSubmit'), checkAction('anno_submit', { sampleId: state.queue?.focusId }));

    setBtnGuard($('#qPass'), checkAction('anno_batch_pass', { sampleIds: state.queue?.selectedIds || [] }));
    setBtnGuard($('#qReject'), checkAction('anno_batch_reject', { sampleIds: state.queue?.selectedIds || [] }));
    setBtnGuard($('#qExport'), checkAction('anno_export', { sampleIds: state.queue?.selectedIds || [] }));

    const checked = $$('.chkReview').filter(x => x.checked);
    const ids = checked.map(x => x.getAttribute('data-sid')).filter(Boolean);
    setBtnGuard($('#btnReviewPass'), checkAction('qc_pass', { sampleIds: ids }));
    setBtnGuard($('#btnReviewReject'), checkAction('qc_reject', { sampleIds: ids }));
    setBtnGuard($('#btnQaEvaluate'), checkAction('qc_evaluate', {}));
    setBtnGuard($('#btnFixCreate'), checkAction('qc_fix_create', {}));
    setBtnGuard($('#btnFixRecheck'), checkAction('qc_fix_recheck', {}));
    setBtnGuard($('#btnReviewToArbit'), checkAction('review_to_arbit', { sampleIds: ids }));
    setBtnGuard($('#btnArbitAcceptA'), checkAction('review_arbit_decide', {}));
    setBtnGuard($('#btnArbitAcceptB'), checkAction('review_arbit_decide', {}));
    setBtnGuard($('#btnArbitRule'), checkAction('review_arbit_decide', {}));
    setBtnGuard($('#btnQaFreeze'), checkAction('review_freeze', {}));

    try { syncTopBarGuards(); } catch { }
  } catch { }
}

function buildPlaceholderHTML() {
  return `
        <div class="pageGrid">
          <div class="card">
            <div class="cardHead">
              <div>
                <div class="cardTitle">${FLOW_META[state.flow].title}</div>
                <div class="cardDesc">该流程页已完成布局骨架。下一步我将按需求补齐该页的高保真表单/列表/交互。</div>
              </div>
              <span class="badge primary">数据集：${state.taskDraft.dataset}</span>
            </div>
            <div class="kv">
              <div class="k">当前子步骤</div><div class="v">${state.taskDraft.step}</div>
              <div class="k">标段</div><div class="v">${state.taskDraft.section}</div>
              <div class="k">任务场景</div><div class="v">${state.taskDraft.scene}</div>
            </div>
          </div>
        </div>
      `;
}

function boot() {
  hydrateState();
  applyBootParams(getBootParams());

  try { seedMockHQExternalIfNeeded(); } catch { }

  if (enforceRolePage()) return;

  wirePanZoom();
  wireTopActions();
  syncUserUI();
  wireRightCollapse();
  wireFlowTabs();
  wireDataTabs();
  wireShortcuts();
  wireVideoControls();
  wireAnnoGuide();
  wireOffline();
  wireLeftResizer();
  wireRightResizer();
  wireAnnotateDocks();
  wireCadDraw();

  window.addEventListener('beforeunload', () => {
    try { persistState(); } catch { }
  });

  window.addEventListener('resize', () => {
    if (state.flow !== 'annotate') return;
    if (!state.propFloatOpen) return;
    applyPropFloatPos();
  });

  loadTask(state.activeTaskId);
  seedMockNotifications();
  setFlow(state.flow || 'tasks');
  toast('success', '原型已加载', '右键/滚轮可体验缩放平移；右上角提示将自动消失');
}

boot();

// Force toolbar update on load after UI settles
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    if (state.flow === 'annotate') {
      try {
        const tb = document.getElementById('canvasToolbar');
        if (tb && (!tb.innerHTML || tb.innerHTML.trim() === '')) {
          renderToolbox();
        }
      } catch (e) { console.error('Toolbar auto-fix failed', e); }
    }
  }, 500);
});

