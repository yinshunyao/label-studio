function buildPublishHTML() {
  const step = state.taskDraft.step;
  const head = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">审核发布 · ${({ review1: '一审', review2: '二审（可选）', final: '终审', version: '生成版本', export: '导出', feedback: '回流复用' }[step] || '审核发布')}</div>
              <div class="cardDesc">质检通过后进入审核发布：一审/二审/终审 → 版本冻结 → 导出与回流。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <span class="badge">任务：${activeTask()?.id || '-'}</span>
              <span class="badge">当前版本：v2</span>
            </div>
          </div>
          <div style="margin-top:10px;">${lifecycleHTML('publish')}</div>
        </div>
      `;

  const commonActions = `
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
          <button class="btn btnSecondary" id="btnPubPass" type="button">${({ review1: '通过并提交二审', review2: '通过并提交终审', final: '通过并冻结版本', version: '确认生成并进入导出', export: '完成导出并进入回流', feedback: '完成回流并回到一审' }[step] || '通过并下一步')}</button>
          <button class="btn btnDanger" id="btnPubReturn" type="button">退回整改</button>
        </div>
      `;

  const stageCard = (title, desc, inner) => `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">${title}</div>
              <div class="cardDesc">${desc}</div>
            </div>
            ${commonActions}
          </div>
          ${inner}
        </div>
      `;

  const review1 = stageCard(
    '一审',
    '项目组长审核标注合规性/一致性，处理批注与整改回溯。',
    `
          <div class="kv">
            <div class="k">审核人</div><div class="v">项目组长</div>
            <div class="k">剩余时效</div><div class="v"><span class="badge warn">23h</span></div>
            <div class="k">范围</div><div class="v"><span class="badge">全量</span> <span class="badge">关键构件优先</span></div>
          </div>
          <div style="margin-top:12px;">
            <table class="table">
              <thead><tr><th>检查项</th><th>结论</th><th>备注</th></tr></thead>
              <tbody>
                <tr><td>标签与规范一致</td><td><span class="badge success">通过</span></td><td class="muted">抽样 200 条</td></tr>
                <tr><td>属性必填完整</td><td><span class="badge warn">待确认</span></td><td class="muted">少量缺失</td></tr>
                <tr><td>边界框偏移/漏标</td><td><span class="badge success">通过</span></td><td class="muted">已质检闭环</td></tr>
              </tbody>
            </table>
          </div>
        `
  );

  const review2 = stageCard(
    '二审',
    '专家复核涉密/高价值项目与关键构件，支持抽检与批注。',
    `
          <div class="kv">
            <div class="k">审核人</div><div class="v">行业专家</div>
            <div class="k">抽检比例</div><div class="v"><span class="badge">10%</span></div>
            <div class="k">一致性</div><div class="v"><span class="badge success">Kappa 0.92</span></div>
          </div>
          <div style="margin-top:12px;" class="split">
            <div>
              <div class="cardTitle" style="font-size:14px;">抽检清单</div>
              <div style="margin-top:10px;">
                <table class="table">
                  <thead><tr><th>样本</th><th>结果</th><th>备注</th></tr></thead>
                  <tbody>
                    <tr><td>dwg#L12</td><td><span class="badge success">通过</span></td><td class="muted">—</td></tr>
                    <tr><td>dwg#L18</td><td><span class="badge warn">需复核</span></td><td class="muted">尺寸字段缺失</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">批注与建议</div>
              <div class="field" style="margin-top:10px;"><textarea>关键构件属性需补齐后再冻结版本</textarea></div>
            </div>
          </div>
        `
  );

  const final = stageCard(
    '终审',
    '确认通过并冻结版本，生成对外可交付数据。',
    `
          <div class="kv">
            <div class="k">冻结对象</div><div class="v"><span class="badge">标注结果</span> <span class="badge">质检记录</span> <span class="badge">审核结论</span></div>
            <div class="k">版本号</div><div class="v"><span class="badge primary">v2</span></div>
            <div class="k">冻结策略</div><div class="v"><span class="badge">不可修改</span> <span class="badge">可追溯</span></div>
          </div>
          <div style="margin-top:12px;">
            <table class="table">
              <thead><tr><th>检查</th><th>状态</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td>质检闭环已关闭</td><td><span class="badge success">完成</span></td><td class="muted">无未关闭整改单</td></tr>
                <tr><td>导出策略已配置</td><td><span class="badge warn">待确认</span></td><td class="muted">默认 COCO/CSV</td></tr>
              </tbody>
            </table>
          </div>
        `
  );

  const version = stageCard(
    '生成版本',
    '为当前任务生成可追溯的发布版本快照。',
    `
          <div class="kv">
            <div class="k">version_id</div><div class="v"><span class="mono">ver_${String(Date.now()).slice(-6)}</span></div>
            <div class="k">schema</div><div class="v"><span class="badge">COCO</span> <span class="badge">CSV</span></div>
            <div class="k">hash</div><div class="v"><span class="mono">${String(Math.abs(hashCode(activeTask()?.id || 'T'))).padStart(6, '0')}</span></div>
          </div>
          <div style="margin-top:12px;" class="split">
            <div>
              <div class="cardTitle" style="font-size:14px;">包含内容</div>
              <div style="margin-top:10px;" class="kv">
                <div class="k">标注</div><div class="v"><span class="badge">几何</span> <span class="badge">属性</span></div>
                <div class="k">质检</div><div class="v"><span class="badge">规则</span> <span class="badge">队列</span> <span class="badge">闭环</span></div>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">版本说明</div>
              <div class="field" style="margin-top:10px;"><textarea>冻结发布版本 v2</textarea></div>
            </div>
          </div>
        `
  );

  const exportCard = stageCard(
    '导出',
    '将发布版本导出为下游可用格式，并记录导出审计。',
    `
          <div class="kv">
            <div class="k">导出格式</div><div class="v"><span class="badge">COCO</span> <span class="badge">JSONL</span> <span class="badge">CSV</span></div>
            <div class="k">权限</div><div class="v"><span class="badge">审批通过</span> <span class="badge">水印已启用</span></div>
          </div>
          <div style="margin-top:12px; display:flex; gap:10px; flex-wrap:wrap;">
            <button class="btn btnPrimary" type="button">下载 COCO</button>
            <button class="btn btnSecondary" type="button">下载 CSV</button>
            <button class="btn btnGhost" type="button">查看导出记录</button>
          </div>
        `
  );

  const feedback = stageCard(
    '回流复用',
    '将发布版本回流到数据集资产与治理流水线，支持复用与追溯。',
    `
          <div class="kv">
            <div class="k">回流目标</div><div class="v"><span class="badge primary">${escapeHTML(state.taskDraft.dataset)}</span></div>
            <div class="k">动作</div><div class="v"><span class="badge">入库</span> <span class="badge">生成新版本</span> <span class="badge">治理记录</span></div>
            <div class="k">可复用</div><div class="v"><span class="badge success">标签模板</span> <span class="badge success">标准模板</span></div>
          </div>
          <div style="margin-top:12px;">
            <table class="table">
              <thead><tr><th>回流项</th><th>状态</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td>数据集版本</td><td><span class="badge success">已生成</span></td><td class="muted">v3</td></tr>
                <tr><td>治理流水线记录</td><td><span class="badge success">已登记</span></td><td class="muted">可追溯</td></tr>
              </tbody>
            </table>
          </div>
        `
  );

  const body = (step === 'review1') ? review1
    : (step === 'review2') ? review2
      : (step === 'final') ? final
        : (step === 'version') ? version
          : (step === 'export') ? exportCard
            : (step === 'feedback') ? feedback
              : review1;

  return `<div class="pageGrid">${head}${body}</div>`;
}

function wirePublishPage() {
  const pass = $('#btnPubPass');
  const ret = $('#btnPubReturn');
  if (pass) pass.addEventListener('click', () => {
    const next = ({ review1: 'review2', review2: 'final', final: 'version', version: 'export', export: 'feedback', feedback: 'review1' }[state.taskDraft.step] || 'review1');
    state.taskDraft.step = next;
    toast('success', '已推进', `已进入：${next}（原型演示）`);
    renderCenterFlow();
    renderRightFlow();
  });
  if (ret) ret.addEventListener('click', () => {
    toast('error', '已退回', '已生成整改单并退回质检/标注队列（原型演示）');
    setFlow('collab');
  });
}

function seedQcMockData(taskId) {
  const qc = state.qcByTask?.[taskId];
  const SEED_VER = 2;
  if (!qc || qc._seeding) return;
  if (qc._seeded && Number(qc._seedVersion || 0) === SEED_VER) return;
  const t = (state.tasks || []).find(x => x.id === taskId);
  if (!t) return;

  qc._seeding = true;
  try {

    const reasonPool = [
      '标签层级不一致',
      '坐标未闭合/自交',
      '字段缺失/格式错误',
      '疑似作弊（异常速度）',
      '规范条款引用错误',
      '漏标/错标（抽检发现）'
    ];

    const annotators = parseUsers(t?.draft?.production?.annotators || state.taskDraft?.production?.annotators || []);
    const ownerText = annotators.length ? joinUsers(annotators) : '张三/李四';

    const ids = [];
    for (let i = 1; i <= 40; i++) {
      const it = queueItemAt(i);
      if (it && it.id) ids.push(it.id);
      if (ids.length >= 18) break;
    }
    if (!ids.length) {
      qc._seeded = true;
      return;
    }

    const now = Date.now();
    const makeId = (p, sid) => `${p}-${String(Math.abs(hashCode(taskId + '_' + sid + '_' + p)) % 10000).padStart(4, '0')}`;
    const pick = (i) => ids[i % ids.length];

    if (!qc.rfs.length) {
      for (let i = 0; i < 10; i++) {
        const sid = pick(i + 5);
        const reason = reasonPool[i % reasonPool.length];
        qc.rfs.push({
          id: makeId('RF', sid),
          sampleId: sid,
          reason,
          note: i % 2 === 0 ? '请按规范v1.2补齐字段并回传' : '请复核图层并重画闭合边界',
          owner: ownerText,
          status: i < 2 ? 'wait_recheck' : (i < 4 ? 'waiting' : 'closed'),
          createdAt: now - (i + 2) * 3600 * 1000,
          updatedAt: now - (i + 1) * 1800 * 1000
        });
      }
    }

    if (!qc.exports.length) {
      qc.exports.push({ id: makeId('REP', ids[0]), type: '质检报告', format: 'PDF', operator: '质检员', time: now - 3 * 3600 * 1000 });
      qc.exports.push({ id: makeId('REP', ids[1]), type: '打回清单', format: 'CSV', operator: '质检员', time: now - 2 * 3600 * 1000 });
      qc.exports.push({ id: makeId('REP', ids[2]), type: '抽检明细', format: 'XLSX', operator: '质检员', time: now - 1 * 3600 * 1000 });
    }

    if (!qc.releaseArtifacts.length) {
      qc.releaseArtifacts.push({ name: '数据集快照', version: 'v2', desc: '抽检通过后冻结版本（原型演示）', time: now - 2 * 3600 * 1000 });
      qc.releaseArtifacts.push({ name: '质检报告', version: 'v2', desc: '报告随版本归档，可追溯', time: now - 1 * 3600 * 1000 });
      qc.releaseArtifacts.push({ name: '导出包', version: 'v2', desc: 'COCO/CSV/JSONL 多格式交付', time: now - 30 * 60 * 1000 });
    }

    const store = state.sampleDecisionsByTask[taskId];
    const values = Object.values(store || {});
    const cnt = (s) => values.filter(d => d && String(d.status || '') === s).length;
    const need = {
      submitted: cnt('submitted') < 2,
      review: cnt('review') < 1,
      low: cnt('low') < 1,
      passed: cnt('passed') < 2,
      rejected: cnt('rejected') < 2
    };
    if (Object.values(need).some(Boolean)) {
      const setIfEmpty = (sid, status, extra) => {
        if (!sid) return;
        if (store[sid]) return;
        store[sid] = Object.assign({ status, label: getPrelabelCandidate(sid).label, time: now - Math.abs(hashCode('t' + sid)) % 86400000 }, extra || {});
      };
      if (need.submitted) {
        setIfEmpty(pick(0), 'submitted');
        setIfEmpty(pick(1), 'submitted');
      }
      if (need.review) setIfEmpty(pick(2), 'review');
      if (need.low) setIfEmpty(pick(3), 'low');
      if (need.passed) {
        setIfEmpty(pick(4), 'passed');
        setIfEmpty(pick(5), 'passed');
      }
      if (need.rejected) {
        setIfEmpty(pick(6), 'rejected', { reason: reasonPool[0] });
        setIfEmpty(pick(7), 'rejected', { reason: reasonPool[2] });
      }
    }

    qc._seeded = true;
    qc._seedVersion = SEED_VER;
  } finally {
    qc._seeding = false;
  }
}

function qcState() {
  const t = activeTask();
  if (!t) return { rfs: [], arbitrations: [], messages: [] };
  ensureTaskStores(t.id);
  return state.qcByTask[t.id];
}

function reviewState() {
  const t = activeTask();
  if (!t) return { items: {}, exports: [], published: false, qcTaskId: '', _seeded: false, _seeding: false };
  if (!state.reviewByTask) state.reviewByTask = {};
  if (!state.reviewByTask[t.id]) {
    state.reviewByTask[t.id] = { items: {}, exports: [], published: false, qcTaskId: t.id, _seeded: false, _seeding: false };
  }
  try { seedReviewerMockData(t.id); } catch { }
  return state.reviewByTask[t.id];
}

function seedReviewerMockData(taskId) {
  const s = state.reviewByTask?.[taskId];
  const SEED_VER = 2;
  if (!s || s._seeding) return;
  if (s._seeded && Number(s._seedVersion || 0) === SEED_VER) return;
  const t = (state.tasks || []).find(x => x.id === taskId);
  if (!t) return;
  s._seeding = true;
  try {
    const ids = [];
    for (let i = 1; i <= 60; i++) {
      const it = queueItemAt(i);
      if (it && it.id) ids.push(it.id);
      if (ids.length >= 16) break;
    }
    if (!ids.length) { s._seeded = true; return; }

    const now = Date.now();
    const qcTaskId = (t.module === 'cad') ? 'T-CAD-0002' : (t.module === 'bim') ? 'T-BIM-0002' : (t.module === 'text') ? 'T-TXT-0002' : 'T-IMG-0002';
    s.qcTaskId = qcTaskId;

    const mkDue = (i) => now + (12 * 3600 * 1000) - (i * 35 * 60 * 1000);
    const mk = (sid, status, qcResult, i) => {
      s.items[sid] = { id: sid, status, qcResult, dueAt: mkDue(i), updatedAt: now - (i * 40 * 60 * 1000) };
    };
    mk(ids[0], 'pending', 'passed', 0);
    mk(ids[1], 'pending', 'passed', 1);
    mk(ids[2], 'pending', 'passed', 2);
    mk(ids[3], 'doing', 'passed', 3);
    mk(ids[4], 'doing', 'passed', 4);
    mk(ids[5], 'approved', 'passed', 5);
    mk(ids[6], 'approved', 'passed', 6);
    mk(ids[7], 'approved', 'passed', 7);
    mk(ids[8], 'approved', 'passed', 8);
    mk(ids[9], 'approved', 'passed', 9);
    mk(ids[10], 'approved', 'passed', 10);
    mk(ids[11], 'approved', 'passed', 11);
    mk(ids[12], 'rejected', 'rejected', 12);

    if (!s.exports.length) {
      s.exports.push({ id: `AR-${String(Date.now()).slice(-6)}`, type: '审核报告', format: 'PDF', time: now - 2 * 3600 * 1000 });
      s.exports.push({ id: `AR-${String(Date.now() - 1).slice(-6)}`, type: '打回质检清单', format: 'CSV', time: now - 1 * 3600 * 1000 });
    }

    s._seeded = true;
    s._seedVersion = SEED_VER;
  } finally {
    s._seeding = false;
  }
}

function reviewerMetrics() {
  const s = reviewState();
  const items = Object.values(s.items || {});
  const pending = items.filter(x => x.status === 'pending').length;
  const doing = items.filter(x => x.status === 'doing').length;
  const approved = items.filter(x => x.status === 'approved' || x.status === 'published').length;
  const published = items.filter(x => x.status === 'published').length;
  const rejected = items.filter(x => x.status === 'rejected').length;
  const total = items.length || 0;
  const done = approved + rejected;
  const passRate = (done > 0) ? (approved / done) : 0;
  const publishProgress = (pending > 0 || doing > 0) ? 0 : (s.published ? 100 : 0);
  return { pending, doing, approved, rejected, published, total, passRate, publishProgress };
}

function collabMetrics() {
  const t = activeTask();
  const qc = qcState();

  try {
    const dmap = decisions();
    const vals = Object.values(dmap || {});
    const hasQc = vals.some(x => x && ['submitted', 'review', 'low', 'passed', 'rejected'].includes(String(x.status || '')));
    if (hasQc) {
      const passed = vals.filter(x => x && String(x.status || '') === 'passed').length;
      const rejected = vals.filter(x => x && String(x.status || '') === 'rejected').length;
      const pending = vals.filter(x => x && String(x.status || '') === 'submitted').length;
      const low = vals.filter(x => x && String(x.status || '') === 'low').length;
      const review = vals.filter(x => x && String(x.status || '') === 'review').length;
      const arbitrationPending = qc.arbitrations.filter(x => x.status === 'open').length;
      const rfOpen = qc.rfs.filter(x => x.status !== 'closed').length;
      return { pending, passed, rejected, arbitrationPending, rfOpen, low, review };
    }
  } catch { }

  const passed = t?.stats?.passed || 0;
  const rejected = t?.stats?.rejected || 0;
  const done = t?.stats?.done || 0;

  let pending = Math.max(0, done - passed - rejected);
  let low = 0;
  let review = 0;

  if (t && t.workMode === 'review_prelabel') {
    for (let i = 1; i <= Math.min(240, t.stats.total); i++) {
      const it = queueItemAt(i);
      if (it.status === 'low') low += 1;
      if (it.status === 'review') review += 1;
    }
    pending = Math.max(pending, low + review);
  }

  const arbitrationPending = qc.arbitrations.filter(x => x.status === 'open').length;
  const rfOpen = qc.rfs.filter(x => x.status !== 'closed').length;
  return { pending, passed, rejected, arbitrationPending, rfOpen, low, review };
}

function applySampleDecision(sampleId, status, label) {
  const t = activeTask();
  if (!t || !sampleId) return;
  ensureTaskStores(t.id);
  const store = state.sampleDecisionsByTask[t.id];
  const existed = store[sampleId];

  const m = String(sampleId).match(/\-(\d{6})$/);
  const idx = m ? Number(m[1]) : 0;
  const implicitDone = (!existed && idx && idx <= Number(t.stats?.done || 0));

  if (!existed) {
    if (!implicitDone) t.stats.done = Math.min(t.stats.total, (t.stats.done || 0) + 1);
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

  store[sampleId] = {
    status,
    label: label || existed?.label || '',
    time: Date.now(),
    reason: status === 'rejected' ? '需返工' : '—'
  };
}

function primaryReviewer() {
  return (state.taskDraft.production && parseUsers(state.taskDraft.production.reviewers1)[0])
    || (state.taskDraft.production && parseUsers(state.taskDraft.production.reviewers2)[0])
    || '审核员';
}

function rolePrimaryTarget(role) {
  const r = String(role || '').trim() || 'annotator';
  const id = state.activeTaskId;
  // Admin -> Task Center (Overview)
  if (r === 'admin') return { page: 'index.html', params: { taskId: id, flow: 'tasks', role: 'admin' } };
  // QC -> QC Workbench (use index.html for better compatibility)
  if (r === 'qc') return { page: 'index.html', params: { taskId: id, flow: 'collab', role: 'qc' } };
  // Reviewer -> Review Workbench
  if (r === 'reviewer') return { page: 'task-review.html', params: { taskId: id, flow: 'collab', role: 'reviewer', step: 'arbit' } };
  // External -> Portal
  if (r === 'external') return { page: 'hq-external.html', params: { taskId: id, flow: 'hq_ext', role: 'external' } };
  // Default (Annotator) -> Task Center (List)
  return { page: 'index.html', params: { taskId: id, flow: 'tasks', role: 'annotator' } };
}

function allowedFlowsByRole(role) {
  const r = String(role || '').trim() || 'annotator';
  if (r === 'admin') return new Set(['tasks', 'data', 'hq_dataset', 'settings']);
  if (r === 'qc' || r === 'inspector') return new Set(['tasks', 'collab', 'reports']);
  if (r === 'reviewer') return new Set(['tasks', 'collab', 'reports']);
  if (r === 'external') return new Set(['hq_ext']);
  return new Set(['tasks', 'annotate', 'samples']);
}

function allowedTaskActionsByRole(role) {
  const r = String(role || '').trim() || 'annotator';
  if (isPreviewMode()) return ['config', 'annotate', 'qc', 'review'];
  if (r === 'admin') return ['config'];
  if (r === 'qc') return ['qc'];
  if (r === 'reviewer') return ['review'];
  return ['annotate'];
}

function getCollabCheckedSampleIds() {
  const checked = $$('.chkReview').filter(x => x.checked);
  return checked.map(x => x.getAttribute('data-sid')).filter(Boolean);
}

function qcBatchSample() {
  if (state.flow !== 'collab') {
    toast('error', '无法抽检', '仅在“质检审核”工作台可抽检');
    return;
  }
  if (String(state.taskDraft.step || '') !== 'queue') {
    toast('error', '无法抽检', '请在“抽检队列”中操作');
    return;
  }
  const sampled = $$('.chkReview').filter(x => x.getAttribute('data-sample') === '1');
  if (!sampled.length) {
    toast('error', '无抽检样本', '当前列表没有抽检样本');
    return;
  }
  sampled.forEach(el => { el.checked = true; });
  try { syncActionGuards(); } catch { }
  toast('success', '批量抽检', `已选中抽检样本 ${sampled.length} 条（原型演示）`);
}

function openQcRecordModal() {
  const t = activeTask();
  const qc = qcState();
  const head = `<div class="cardTitle" style="font-size:14px;">质检记录（摘要）</div><div class="cardDesc" style="display:block;">任务：${escapeHTML(t?.id || '-')}&nbsp;&nbsp;·&nbsp;&nbsp;抽检/整改/仲裁摘要（原型演示）</div>`;
  const rfRows = (qc.rfs || []).slice(-12).reverse().map(r => `<tr><td class="mono">${escapeHTML(r.id || '')}</td><td class="mono">${escapeHTML(r.sampleId || '')}</td><td>${escapeHTML(r.reason || '')}</td><td><span class="badge ${r.status === 'closed' ? 'success' : 'warn'}">${r.status === 'closed' ? '已关闭' : '待整改'}</span></td></tr>`).join('') || `<tr><td colspan="4" class="muted">暂无整改单</td></tr>`;
  const arRows = (qc.arbitrations || []).slice(-12).reverse().map(a => `<tr><td class="mono">${escapeHTML(a.id || '')}</td><td class="mono">${escapeHTML(a.sampleId || '')}</td><td>${escapeHTML(a.reason || '')}</td><td><span class="badge ${a.status === 'open' ? 'warn' : 'success'}">${a.status === 'open' ? '待裁决' : '已裁决'}</span></td></tr>`).join('') || `<tr><td colspan="4" class="muted">暂无仲裁单</td></tr>`;
  const body = `
        ${head}
        <div style="margin-top:12px;" class="cardTitle">整改单</div>
        <div style="margin-top:10px;"><table class="table"><thead><tr><th>整改单</th><th>样本</th><th>原因</th><th>状态</th></tr></thead><tbody>${rfRows}</tbody></table></div>
        <div style="margin-top:14px;" class="cardTitle">仲裁单</div>
        <div style="margin-top:10px;"><table class="table"><thead><tr><th>冲突ID</th><th>样本</th><th>原因</th><th>状态</th></tr></thead><tbody>${arRows}</tbody></table></div>
      `;
  const actions = `<button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>`;
  openPlatformModal({ title: '质检记录', desc: '只读展示：抽检/整改/仲裁摘要', bodyHTML: body, actionsHTML: actions });
}

// --- New Inspector Workbench (Three-Pane) ---

function buildInspectorWorkbenchHTML() {
  if (!state.inspectorView) state.inspectorView = { q: '', status: 'all' };
  const activeTab = state.inspectorView.filterStatus || 'todo'; // todo, done, recheck
  const activeSample = state.inspectorView.activeSampleId || 'IMG-000001';

  // Get sample details for quality standards
  const sampleDatasetType = state.inspectorView.sampleDatasetType || 'general'; // general, industry_general, industry_specific
  const datasetTypeLabels = {
    general: '通识数据集',
    industry_general: '行业通识数据集',
    industry_specific: '行业专识数据集'
  };
  const datasetTypeBadgeColors = {
    general: '#3498DB',
    industry_general: '#9B59B6',
    industry_specific: '#E67E22'
  };

  // Tabs with color coding
  const tabColors = {
    todo: '#3498DB',
    done: '#27AE60',
    recheck: '#F59E0B'
  };

  const tabs = [
    { id: 'todo', label: '待质检', count: 12 },
    { id: 'done', label: '已质检', count: 45 },
    { id: 'recheck', label: '待复检', count: 3 }
  ].map(t => `
    <div class="inspTab ${activeTab === t.id ? 'active' : ''}" data-tab="${t.id}" 
         style="cursor:pointer; padding:8px 12px; border-radius:6px; 
                background:${activeTab === t.id ? tabColors[t.id] : 'transparent'}; 
                font-weight:${activeTab === t.id ? '600' : '400'}; 
                color:${activeTab === t.id ? '#fff' : '#666'}; 
                display:flex; align-items:center; gap:6px;
                transition: all 0.2s ease;">
       <span>${t.label}</span>
       <span style="font-size:11px; padding:2px 6px; border-radius:10px; background:${activeTab === t.id ? 'rgba(255,255,255,0.2)' : '#e0e0e0'};">${t.count}</span>
    </div>
  `).join('');

  // Quality standards based on dataset type
  const qualityStandards = {
    general: { threshold: '准确性≥92%', sampleRate: '抽检比例10%', rule: 'GB/T 42755-2023' },
    industry_general: { threshold: '准确性≥95% + 一致性核查', sampleRate: '抽检比例20%', rule: 'GB/T 42755-2023 + 行业规范' },
    industry_specific: { threshold: '准确性≥98% + 专家复核', sampleRate: '抽检比例50%', rule: '行业专识标准 + 业务场景验证' }
  };
  const standards = qualityStandards[sampleDatasetType];

  return `
    <div class="inspectorWorkbench" style="display:flex; height:100%; overflow:hidden; background:#f5f5f5;">
      <!-- LEFT: Sample List (25%) -->
      <div class="leftPanel" style="width:25%; min-width:280px; border-right:1px solid #e0e0e0; display:flex; flex-direction:column; background:#fff;">
          <div style="padding:16px; border-bottom:1px solid #e0e0e0;">
             <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
                <h3 style="font-size:16px; font-weight:700; color:#1E293B;">样本列表</h3>
                <span style="font-size:12px; color:#666;">共 60 个样本</span>
             </div>
             <div style="display:flex; gap:6px; margin-bottom:16px; padding:4px; background:#f5f5f5; border-radius:8px;">
                ${tabs}
             </div>
             <div style="position:relative;">
                <input id="inspSearch" placeholder="搜索样本ID..." 
                       style="width:100%; padding:8px 12px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px; background:#fff;">
                <svg style="position:absolute; right:12px; top:50%; transform:translateY(-50%); width:16px; height:16px; color:#999;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                </svg>
             </div>
          </div>
          <div id="inspectorList" style="flex:1; overflow:auto; padding:12px;">
              <!-- JS will render items here -->
          </div>
      </div>

      <!-- CENTER: Preview (50%) -->
      <div class="centerPanel" style="flex:1; display:flex; flex-direction:column; background:#e5e7eb; position:relative;">
          <div style="height:56px; background:#fff; border-bottom:1px solid #e0e0e0; display:flex; align-items:center; justify-content:space-between; padding:0 20px;">
             <div style="display:flex; align-items:center; gap:12px;">
                <span style="font-weight:600; color:#1E293B;">当前样本：</span>
                <span class="mono" id="inspCurrentId" style="color:#2F80ED; font-weight:600;">${activeSample}</span>
             </div>
             <div style="display:flex; align-items:center; gap:16px; font-size:13px; color:#666;">
                <span>标注员：<strong style="color:#333;">张工程师</strong></span>
                <span>关联数据集：<strong style="color:#333;">结构图纸数据集v1</strong></span>
             </div>
          </div>
          
          <!-- Loading Skeleton (initially hidden) -->
          <div id="inspLoading" style="display:none; flex:1; padding:20px;">
             <div style="background:#fff; border-radius:8px; height:100%; display:flex; align-items:center; justify-content:center;">
                <div style="text-align:center;">
                   <div class="spinner" style="width:40px; height:40px; border:4px solid #e0e0e0; border-top-color:#2F80ED; border-radius:50%; animation:spin 1s linear infinite; margin:0 auto 12px;"></div>
                   <div style="color:#666; font-size:14px;">加载中...</div>
                </div>
             </div>
          </div>
          
          <!-- Normal Preview -->
          <div id="inspPreview" style="flex:1; display:flex; align-items:center; justify-content:center; padding:20px;">
             <div class="mockPreview" style="width:90%; height:90%; background:#fff; display:flex; flex-direction:column; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,0.1); overflow:hidden;">
                <div style="flex:1; background:#000; display:flex; align-items:center; justify-content:center; color:#fff; font-size:18px; position:relative;">
                   <div style="text-align:center;">
                      <div style="font-size:48px; margin-bottom:12px;">🖼️</div>
                      <div>样本预览区域</div>
                      <div style="font-size:12px; color:#999; margin-top:8px;"></div>
                   </div>
                   <!-- Annotation highlight overlay -->
                   <div style="position:absolute; top:20%; left:20%; width:40%; height:30%; border:2px solid #E53E3E; border-radius:4px; cursor:pointer;" 
                        title="未完全覆盖头部的区域 - 符合GB/T 42755-2023 第3.2条"></div>
                </div>
                <div style="padding:12px; background:#f9f9f9; border-top:1px solid #e0e0e0; font-size:13px; color:#666;">
                   <strong style="color:#333;">原标注结果：</strong>佩戴不规范 | <strong style="color:#333;">标注依据：</strong>未覆盖头部
                </div>
             </div>
          </div>
          
          <!-- Comparison Overlay (for recheck) -->
          <div id="inspCompare" style="position:absolute; inset:56px 0 0 0; background:#e5e7eb; display:none; padding:20px; gap:12px;">
              <div style="background:#fff; border-radius:8px; padding:12px; margin-bottom:12px;">
                 <div style="font-size:13px; color:#666; margin-bottom:8px;">
                    <strong style="color:#E53E3E;">原标注：</strong>佩戴不规范 | 
                    <strong style="color:#27AE60;">整改后标注：</strong>未戴安全帽
                 </div>
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; flex:1;">
                 <div style="background:#fff; border-radius:8px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.1);">
                    <div style="padding:10px; background:#E53E3E; color:#fff; font-weight:600; font-size:14px;">整改前：原图片</div>
                    <div class="compareLeft" style="height:calc(100% - 44px); background:#000; display:flex; align-items:center; justify-content:center; color:#fff;">
                       <div style="text-align:center;">
                          <div style="font-size:36px; margin-bottom:8px;">📷</div>
                          <div>原标注结果</div>
                       </div>
                    </div>
                 </div>
                 <div style="background:#fff; border-radius:8px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.1);">
                    <div style="padding:10px; background:#27AE60; color:#fff; font-weight:600; font-size:14px;">整改后：新图片</div>
                    <div class="compareRight" style="height:calc(100% - 44px); background:#000; display:flex; align-items:center; justify-content:center; color:#fff;">
                       <div style="text-align:center;">
                          <div style="font-size:36px; margin-bottom:8px;">📷</div>
                          <div>整改后结果</div>
                       </div>
                    </div>
                 </div>
              </div>
          </div>
      </div>

      <!-- RIGHT: Operations (25%) -->
      <div class="rightPanel" style="width:25%; min-width:280px; border-left:1px solid #e0e0e0; background:#fff; display:flex; flex-direction:column;">
          <div style="padding:16px; border-bottom:1px solid #e0e0e0;">
             <h3 style="font-size:16px; font-weight:700; color:#1E293B;">质检操作</h3>
          </div>
          
          <div style="flex:1; overflow:auto; padding:16px; display:flex; flex-direction:column; gap:20px;">
              
              <!-- Quality Standards -->
              <div style="background:#f9f9f9; border-radius:6px; padding:12px; border-left:3px solid #2F80ED;">
                 <div style="font-weight:600; font-size:13px; color:#1E293B; margin-bottom:10px;">【质检标准栏】</div>
                 <div style="font-size:12px; color:#666; line-height:1.8;">
                    <div><strong style="color:#333;">数据集类型：</strong><span style="color:${datasetTypeBadgeColors[sampleDatasetType]}; font-weight:600;">${datasetTypeLabels[sampleDatasetType]}</span></div>
                    <div><strong style="color:#333;">质检阈值：</strong>${standards.threshold}</div>
                    <div><strong style="color:#333;">标注规则：</strong>${standards.rule}</div>
                    <div><strong style="color:#333;">${standards.sampleRate}</strong></div>
                 </div>
              </div>
              
              <!-- Decision -->
              <div class="field">
                 <label style="margin-bottom:10px; display:block; font-weight:600; color:#1E293B;">【质检结论】</label>
                 <div style="display:flex; gap:12px;">
                    <button class="btn qcDecisionBtn" id="btnPass" data-decision="pass"
                            style="flex:1; padding:10px; border:2px solid #27AE60; color:#27AE60; background:#fff; border-radius:6px; font-weight:600; cursor:pointer; transition:all 0.2s ease; display:flex; align-items:center; justify-content:center; gap:6px;">
                       <svg style="width:18px;height:18px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                       通过
                    </button>
                    <button class="btn qcDecisionBtn" id="btnReject" data-decision="reject"
                            style="flex:1; padding:10px; border:2px solid #E53E3E; color:#E53E3E; background:#fff; border-radius:6px; font-weight:600; cursor:pointer; transition:all 0.2s ease; display:flex; align-items:center; justify-content:center; gap:6px;">
                       <svg style="width:18px;height:18px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                       打回
                    </button>
                 </div>
              </div>

              <!-- Reject Reason -->
              <div id="rejectReasonBox" style="display:none;" class="field">
                 <label style="margin-bottom:8px; display:block; font-weight:600; color:#1E293B;">【打回原因】</label>
                 <select id="rejectReason" style="width:100%; padding:8px 12px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px; background:#fff;">
                    <option value="">▼ 请选择原因...</option>
                    <option value="accuracy">准确性不达标</option>
                    <option value="hierarchy">标签层级不一致</option>
                    <option value="boundary">边界贴合度差</option>
                    <option value="missed">存在漏标</option>
                    <option value="format">字段缺失/格式错误</option>
                    <option value="rule">规范条款引用错误</option>
                 </select>
                 <div style="font-size:11px; color:#999; margin-top:6px; padding:6px; background:#fff3cd; border-radius:4px; border-left:2px solid #ffc107;">
                    💡 准确性不达标：标注结果与实际内容不符
                 </div>
              </div>

              <!-- Differential Options (for industry_specific) -->
              <div id="differentialOptions" style="display:${sampleDatasetType === 'industry_specific' ? 'block' : 'none'};" class="field">
                 <label style="margin-bottom:8px; display:block; font-weight:600; color:#1E293B;">【差异化选项】</label>
                 <div style="display:flex; flex-direction:column; gap:8px;">
                    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; padding:8px; background:#f9f9f9; border-radius:4px; transition:background 0.2s;">
                       <input type="checkbox" id="chkDesensitized" style="width:16px; height:16px; cursor:pointer;">
                       <span style="font-size:13px; color:#333;">敏感信息已脱敏</span>
                    </label>
                    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; padding:8px; background:#f9f9f9; border-radius:4px; transition:background 0.2s;">
                       <input type="checkbox" id="chkScenarioMatch" style="width:16px; height:16px; cursor:pointer;">
                       <span style="font-size:13px; color:#333;">业务场景匹配</span>
                    </label>
                 </div>
              </div>

              <!-- Comment -->
              <div class="field">
                 <label style="margin-bottom:8px; display:block; font-weight:600; color:#1E293B;">【备注】</label>
                 <textarea id="qcComment" placeholder="输入具体整改要求..." 
                           style="width:100%; height:100px; padding:10px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px; resize:vertical; font-family:inherit;"></textarea>
                 <div style="text-align:right; font-size:11px; color:#999; margin-top:4px;">
                    <span id="commentCount">0</span>/200
                 </div>
              </div>
              
              <!-- Recheck Comment (only for recheck) -->
              <div id="recheckCommentBox" style="display:${activeTab === 'recheck' ? 'block' : 'none'};" class="field">
                 <label style="margin-bottom:8px; display:block; font-weight:600; color:#1E293B;">【复检备注】</label>
                 <textarea id="recheckComment" placeholder="记录复检结论与整改验证..." 
                           style="width:100%; height:80px; padding:10px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px; resize:vertical; font-family:inherit;"></textarea>
              </div>

          </div>

          <div style="padding:16px; border-top:1px solid #e0e0e0;">
              <button class="btn btnPrimary" id="btnSubmitQc" 
                      style="width:100%; padding:12px; background:#2F80ED; color:#fff; border:none; border-radius:6px; font-weight:600; font-size:14px; cursor:pointer; transition:all 0.2s ease;" 
                      disabled>
                 确认提交
              </button>
          </div>
      </div>
    </div>
    
    <style>
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
      
      .inspTab:hover {
        transform: scale(1.02);
        box-shadow: 0 2px 6px rgba(0,0,0,0.08);
      }
      
      .qcDecisionBtn:hover {
        transform: scale(1.02);
        box-shadow: 0 2px 8px rgba(0,0,0,0.12);
      }
      
      .qcDecisionBtn.selected {
        color: #fff !important;
      }
      
      #btnPass.selected {
        background: #27AE60 !important;
      }
      
      #btnReject.selected {
        background: #E53E3E !important;
      }
      
      #btnSubmitQc:not(:disabled):hover {
        background: #1a5bb8;
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(47,128,237,0.3);
      }
      
      #btnSubmitQc:disabled {
        background: #ccc;
        cursor: not-allowed;
      }
      
      .inspItem:hover {
        transform: scale(1.01);
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      }
    </style>
  `;
}

function renderInspectorList() {
  const list = $('#inspectorList');
  if (!list) return;
  const tab = state.inspectorView.filterStatus || 'todo';

  // Mock items based on tab with dataset types
  let items = [];
  if (tab === 'todo') {
    items = [
      { id: 'IMG-000001', name: '安全帽佩戴_001', annotator: '张工程师', date: '10分钟前', status: 'todo', datasetType: 'general', rule: '安全帽佩戴需符合GB/T 42755-2023' },
      { id: 'IMG-000002', name: '安全帽佩戴_002', annotator: '李工程师', date: '25分钟前', status: 'todo', datasetType: 'general', rule: '安全帽佩戴需符合GB/T 42755-2023' },
      { id: 'CAD-000005', name: '构件标注_005', annotator: '王工程师', date: '1小时前', status: 'todo', datasetType: 'industry_general', rule: '结构构件标注需符合建筑行业规范' },
      { id: 'BIM-000012', name: 'BIM模型质检_012', annotator: '赵工程师', date: '2小时前', status: 'todo', datasetType: 'industry_specific', rule: 'BIM模型需符合业务场景验证标准' }
    ];
  } else if (tab === 'recheck') {
    items = [
      { id: 'RF-0952', name: '整改-安全帽_952', annotator: '张工程师', date: '昨天', status: 'recheck', datasetType: 'general', rule: '整改后需重新验证合规性' },
      { id: 'RF-0863', name: '整改-构件_863', annotator: '李工程师', date: '昨天', status: 'recheck', datasetType: 'industry_general', rule: '整改后需专家复核' },
      { id: 'RF-0741', name: '整改-BIM_741', annotator: '王工程师', date: '2天前', status: 'recheck', datasetType: 'industry_specific', rule: '业务场景匹配验证' }
    ];
  } else {
    items = [
      { id: 'IMG-000003', name: '安全帽佩戴_003', annotator: '赵工程师', date: '昨天', status: 'done', datasetType: 'general', rule: '' },
      { id: 'IMG-000004', name: '安全帽佩戴_004', annotator: '钱工程师', date: '昨天', status: 'done', datasetType: 'general', rule: '' }
    ];
  }

  const datasetTypeLabels = {
    general: '通识数据集',
    industry_general: '行业通识数据集',
    industry_specific: '行业专识数据集'
  };
  const datasetTypeBadgeColors = {
    general: '#3498DB',
    industry_general: '#9B59B6',
    industry_specific: '#E67E22'
  };
  const statusColors = {
    todo: '#3498DB',
    done: '#27AE60',
    recheck: '#F59E0B'
  };
  const statusLabels = {
    todo: '待质检',
    done: '已质检',
    recheck: '待复检'
  };

  list.innerHTML = items.map(it => {
    const active = state.inspectorView.activeSampleId === it.id || (items.length && !state.inspectorView.activeSampleId && items[0].id === it.id);
    if (active && !state.inspectorView.activeSampleId) {
      state.inspectorView.activeSampleId = it.id;
      state.inspectorView.sampleDatasetType = it.datasetType;
    }

    const expandId = `expand_${it.id}`;
    const isExpanded = state.inspectorView.expandedSamples && state.inspectorView.expandedSamples[it.id];

    return `
          <div class="inspItem ${active ? 'active' : ''}" data-id="${it.id}" data-dataset-type="${it.datasetType}"
               style="padding:12px; border:1px solid ${active ? datasetTypeBadgeColors[it.datasetType] : '#e0e0e0'}; 
                      border-radius:8px; margin-bottom:10px; cursor:pointer; 
                      background:${active ? 'rgba(47,128,237,0.05)' : '#fff'}; 
                      transition:all 0.2s ease;
                      box-shadow:${active ? '0 2px 8px rgba(47,128,237,0.15)' : '0 1px 3px rgba(0,0,0,0.05)'};">
             <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:6px;">
                <div style="flex:1;">
                   <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">
                      <span class="mono" style="font-weight:600; font-size:13px; color:#1E293B;">${it.id}</span>
                      ${it.rule ? `<svg class="expandIcon" data-expand-id="${expandId}" style="width:14px; height:14px; color:#666; cursor:pointer; transform:rotate(${isExpanded ? '90deg' : '0deg'}); transition:transform 0.2s;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>` : ''}
                   </div>
                   <div style="font-size:12px; color:#333; margin-bottom:6px; font-weight:500;">${it.name}</div>
                </div>
                <span style="font-size:10px; padding:2px 6px; border-radius:10px; background:${statusColors[it.status]}; color:#fff; font-weight:600; white-space:nowrap;">${statusLabels[it.status]}</span>
             </div>
             <div style="display:flex; align-items:center; gap:6px; margin-bottom:6px;">
                <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:${datasetTypeBadgeColors[it.datasetType]}; color:#fff; font-weight:600;">▶ ${datasetTypeLabels[it.datasetType]}</span>
             </div>
             <div style="font-size:11px; color:#999; display:flex; justify-content:space-between;">
                <span>标注员：${it.annotator}</span>
                <span>${it.date}</span>
             </div>
             ${it.rule ? `
             <div id="${expandId}" style="display:${isExpanded ? 'block' : 'none'}; margin-top:8px; padding:8px; background:#f9f9f9; border-radius:4px; border-left:2px solid ${datasetTypeBadgeColors[it.datasetType]};">
                <div style="font-size:11px; color:#666; line-height:1.5;">
                   <strong style="color:#333;">标注规则摘要：</strong><br>${it.rule}
                </div>
             </div>
             ` : ''}
          </div>
        `;
  }).join('');

  // Wire expand icons
  $$('.expandIcon').forEach(icon => {
    icon.addEventListener('click', (e) => {
      e.stopPropagation();
      const expandId = icon.getAttribute('data-expand-id');
      const expandDiv = $(`#${expandId}`);
      const sampleId = expandId.replace('expand_', '');

      if (!state.inspectorView.expandedSamples) state.inspectorView.expandedSamples = {};
      const isExpanded = state.inspectorView.expandedSamples[sampleId];

      if (expandDiv) {
        expandDiv.style.display = isExpanded ? 'none' : 'block';
        icon.style.transform = isExpanded ? 'rotate(0deg)' : 'rotate(90deg)';
        state.inspectorView.expandedSamples[sampleId] = !isExpanded;
      }
    });
  });
}

function wireInspectorWorkbench() {
  // Tabs
  $$('.inspTab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.inspectorView.filterStatus = tab.getAttribute('data-tab');
      state.inspectorView.activeSampleId = null; // Clear active
      setFlow('collab'); // Re-render
    });
  });

  // List Items - with dataset type tracking
  const list = $('#inspectorList');
  if (list) {
    list.addEventListener('click', (e) => {
      const item = e.target.closest('.inspItem');
      if (item && !e.target.closest('.expandIcon')) {
        const sampleId = item.getAttribute('data-id');
        const datasetType = item.getAttribute('data-dataset-type');
        const prevDatasetType = state.inspectorView.sampleDatasetType;

        state.inspectorView.activeSampleId = sampleId;
        state.inspectorView.sampleDatasetType = datasetType;

        // If dataset type changed, re-render entire workbench to update quality standards
        if (prevDatasetType !== datasetType) {
          setFlow('collab');
          return;
        }

        // Show loading state
        const loading = $('#inspLoading');
        const preview = $('#inspPreview');
        if (loading && preview) {
          preview.style.display = 'none';
          loading.style.display = 'flex';
          setTimeout(() => {
            loading.style.display = 'none';
            preview.style.display = 'flex';
          }, 300);
        }

        // Re-render list and preview
        renderInspectorList();
        updateInspectorPreview();

        // Reset decision state
        resetDecisionState();
      }
    });
  }

  // Render List Initial
  renderInspectorList();
  updateInspectorPreview();

  // Operations
  const btnPass = $('#btnPass');
  const btnReject = $('#btnReject');
  const reasonBox = $('#rejectReasonBox');
  const rejectReason = $('#rejectReason');
  const btnSubmit = $('#btnSubmitQc');
  const commentTextarea = $('#qcComment');
  const commentCount = $('#commentCount');
  let decision = null;

  // Comment counter
  if (commentTextarea && commentCount) {
    commentTextarea.addEventListener('input', () => {
      const len = commentTextarea.value.length;
      commentCount.textContent = Math.min(len, 200);
      if (len > 200) {
        commentTextarea.value = commentTextarea.value.substring(0, 200);
      }
    });
  }

  const resetDecisionState = () => {
    decision = null;
    if (btnPass) {
      btnPass.classList.remove('selected');
      btnPass.style.background = '#fff';
      btnPass.style.color = '#27AE60';
    }
    if (btnReject) {
      btnReject.classList.remove('selected');
      btnReject.style.background = '#fff';
      btnReject.style.color = '#E53E3E';
    }
    if (reasonBox) reasonBox.style.display = 'none';
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = '确认提交';
    }
  };

  const validateSubmit = () => {
    if (!decision) return false;
    if (decision === 'reject') {
      const reason = rejectReason ? rejectReason.value : '';
      if (!reason) return false;
    }
    return true;
  };

  const setDecision = (d) => {
    decision = d;

    // Update button states
    if (d === 'pass') {
      if (btnPass) {
        btnPass.classList.add('selected');
        btnPass.style.background = '#27AE60';
        btnPass.style.color = '#fff';
      }
      if (btnReject) {
        btnReject.classList.remove('selected');
        btnReject.style.background = '#fff';
        btnReject.style.color = '#E53E3E';
      }
      if (reasonBox) reasonBox.style.display = 'none';
    } else {
      if (btnReject) {
        btnReject.classList.add('selected');
        btnReject.style.background = '#E53E3E';
        btnReject.style.color = '#fff';
      }
      if (btnPass) {
        btnPass.classList.remove('selected');
        btnPass.style.background = '#fff';
        btnPass.style.color = '#27AE60';
      }
      if (reasonBox) reasonBox.style.display = 'block';
    }

    // Update submit button
    if (btnSubmit) {
      const valid = validateSubmit();
      btnSubmit.disabled = !valid;
      btnSubmit.textContent = d === 'pass' ? '确认通过' : '确认打回';
    }
  };

  if (btnPass) btnPass.addEventListener('click', () => setDecision('pass'));
  if (btnReject) btnReject.addEventListener('click', () => setDecision('reject'));

  // Reject reason change validation
  if (rejectReason) {
    rejectReason.addEventListener('change', () => {
      if (btnSubmit && decision === 'reject') {
        btnSubmit.disabled = !validateSubmit();
      }
    });
  }

  // Submit handler
  if (btnSubmit) btnSubmit.addEventListener('click', () => {
    if (!validateSubmit()) return;

    btnSubmit.textContent = '提交中...';
    btnSubmit.disabled = true;

    setTimeout(() => {
      const sampleId = state.inspectorView.activeSampleId;
      const statusText = decision === 'pass' ? '通过' : '打回';
      const statusColor = decision === 'pass' ? '#27AE60' : '#E53E3E';

      // Show success toast
      toast('success', '操作成功', `样本 ${sampleId} 已${statusText}`);

      // Move to next item or clear
      state.inspectorView.activeSampleId = null;
      resetDecisionState();
      renderInspectorList();
      updateInspectorPreview();
    }, 800);
  });
}

function updateInspectorPreview() {
  const id = state.inspectorView.activeSampleId || 'IMG-000001';
  const label = $('#inspCurrentId');
  if (label) label.textContent = id;

  // Toggle Compare View if Recheck
  const isRecheck = state.inspectorView.filterStatus === 'recheck';
  const p = $('#inspPreview');
  const c = $('#inspCompare');

  if (isRecheck && c && p) {
    p.style.display = 'none';
    c.style.display = 'flex';

    // Enhanced recheck comparison view
    const sampleType = id.includes('CAD') ? 'CAD' : id.includes('BIM') ? 'BIM' : 'IMG';
    const mockImages = {
      CAD: { icon: '📐', name: 'CAD结构图纸', before: '构件标注不完整', after: '已补齐所有必填属性' },
      BIM: { icon: '🏗️', name: 'BIM模型视图', before: '业务场景不匹配', after: '已调整为实际施工场景' },
      IMG: { icon: '👷', name: '安全帽佩戴检测', before: '佩戴不规范', after: '未戴安全帽（整改后）' }
    };
    const mock = mockImages[sampleType];

    const compareInfo = c.querySelector('div[style*="background:#fff"]');
    if (compareInfo) {
      compareInfo.innerHTML = `
        <div style="font-size:13px; color:#666; margin-bottom:8px;">
          <strong style="color:#E53E3E;">原标注：</strong>${mock.before} | 
          <strong style="color:#27AE60;">整改后标注：</strong>${mock.after}
        </div>
      `;
    }

    const leftPanel = c.querySelector('.compareLeft');
    const rightPanel = c.querySelector('.compareRight');
    if (leftPanel) {
      leftPanel.innerHTML = `
        <div style="text-align:center; padding:20px;">
          <div style="font-size:64px; margin-bottom:16px;">${mock.icon}</div>
          <div style="font-size:16px; margin-bottom:8px;">${mock.name}</div>
          <div style="font-size:14px; color:#E53E3E; font-weight:600;">❌ ${mock.before}</div>
          <div style="margin-top:16px; padding:12px; background:rgba(229,62,62,0.1); border-radius:6px; font-size:12px; color:#666;">
            <strong>问题区域：</strong>红框标注区域不符合规范要求
          </div>
        </div>
      `;
    }
    if (rightPanel) {
      rightPanel.innerHTML = `
        <div style="text-align:center; padding:20px;">
          <div style="font-size:64px; margin-bottom:16px;">${mock.icon}</div>
          <div style="font-size:16px; margin-bottom:8px;">${mock.name}</div>
          <div style="font-size:14px; color:#27AE60; font-weight:600;">✓ ${mock.after}</div>
          <div style="margin-top:16px; padding:12px; background:rgba(39,174,96,0.1); border-radius:6px; font-size:12px; color:#666;">
            <strong>整改说明：</strong>已按质检要求完成整改
          </div>
        </div>
      `;
    }
  } else if (p && c) {
    c.style.display = 'none';
    p.style.display = 'flex';

    // Enhanced normal preview with real-looking content
    const sampleType = id.includes('CAD') ? 'CAD' : id.includes('BIM') ? 'BIM' : 'IMG';
    const datasetType = state.inspectorView.sampleDatasetType || 'general';

    const mockContent = {
      IMG: {
        icon: '👷',
        title: '安全帽佩戴检测图像',
        annotation: '佩戴不规范',
        basis: '未完全覆盖头部区域',
        rule: 'GB/T 42755-2023 第3.2条',
        highlightDesc: '红框区域：安全帽未覆盖头部后侧'
      },
      CAD: {
        icon: '📐',
        title: 'CAD结构图纸',
        annotation: '构件标注完整',
        basis: '梁柱节点标注符合规范',
        rule: 'GB 50010-2010 混凝土结构设计规范',
        highlightDesc: '蓝框区域：关键构件标注区域'
      },
      BIM: {
        icon: '🏗️',
        title: 'BIM模型质检',
        annotation: '模型参数完整',
        basis: '业务场景匹配验证通过',
        rule: '行业专识标准 + 业务场景验证',
        highlightDesc: '绿框区域：关键构件模型参数'
      }
    };

    const content = mockContent[sampleType];
    const highlightColor = sampleType === 'IMG' ? '#E53E3E' : sampleType === 'CAD' ? '#2F80ED' : '#27AE60';

    p.innerHTML = `
      <div class="mockPreview" style="width:90%; height:90%; background:#fff; display:flex; flex-direction:column; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,0.1); overflow:hidden;">
        <div style="flex:1; background:#1a1a1a; display:flex; align-items:center; justify-content:center; color:#fff; font-size:18px; position:relative;">
          <div style="text-align:center; z-index:1;">
            <div style="font-size:64px; margin-bottom:16px; filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3));">${content.icon}</div>
            <div style="font-size:18px; font-weight:600; margin-bottom:8px;">${content.title}</div>
            <div style="font-size:13px; color:#999; margin-top:8px;"></div>
          </div>
          
          <!-- Annotation highlight overlay with tooltip -->
          <div class="annotationHighlight" 
               style="position:absolute; top:25%; left:25%; width:35%; height:25%; 
                      border:3px solid ${highlightColor}; border-radius:6px; cursor:pointer;
                      background:${highlightColor}15;
                      animation:pulse 2s ease-in-out infinite;" 
               title="${content.highlightDesc}">
            <div style="position:absolute; top:-28px; left:0; background:${highlightColor}; color:#fff; 
                        padding:4px 8px; border-radius:4px; font-size:11px; white-space:nowrap;
                        box-shadow:0 2px 4px rgba(0,0,0,0.2);">
              ${content.highlightDesc}
            </div>
          </div>
          
          <!-- Zoom controls -->
          <div style="position:absolute; bottom:16px; right:16px; display:flex; gap:6px; background:rgba(0,0,0,0.8); padding:6px; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,0.3);">
            <button style="background:#fff; border:none; min-width:36px; height:36px; padding:0 8px; border-radius:6px; cursor:pointer; font-size:14px; font-weight:600; color:#333; display:flex; align-items:center; justify-content:center; transition:all 0.2s;" title="放大" onmouseover="this.style.background='#2F80ED'; this.style.color='#fff';" onmouseout="this.style.background='#fff'; this.style.color='#333';">+</button>
            <button style="background:#fff; border:none; min-width:36px; height:36px; padding:0 8px; border-radius:6px; cursor:pointer; font-size:14px; font-weight:600; color:#333; display:flex; align-items:center; justify-content:center; transition:all 0.2s;" title="缩小" onmouseover="this.style.background='#2F80ED'; this.style.color='#fff';" onmouseout="this.style.background='#fff'; this.style.color='#333';">−</button>
            <button style="background:#fff; border:none; min-width:36px; height:36px; padding:0 8px; border-radius:6px; cursor:pointer; font-size:18px; font-weight:600; color:#333; display:flex; align-items:center; justify-content:center; transition:all 0.2s;" title="重置" onmouseover="this.style.background='#2F80ED'; this.style.color='#fff';" onmouseout="this.style.background='#fff'; this.style.color='#333';">⟲</button>
          </div>
        </div>
        
        <div style="padding:14px; background:#f9f9f9; border-top:1px solid #e0e0e0;">
          <div style="display:grid; grid-template-columns:auto 1fr; gap:8px 12px; font-size:13px;">
            <strong style="color:#333;">原标注结果：</strong>
            <span style="color:#666;">${content.annotation}</span>
            
            <strong style="color:#333;">标注依据：</strong>
            <span style="color:#666;">${content.basis}</span>
            
            <strong style="color:#333;">规范引用：</strong>
            <span style="color:#2F80ED; font-weight:500;">${content.rule}</span>
          </div>
        </div>
      </div>
      
      <style>
        @keyframes pulse {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.02); }
        }
        .annotationHighlight:hover {
          border-width: 4px;
          animation: none;
          opacity: 1;
        }
      </style>
    `;
  }
}

function buildCollabHTML() {
  const userRole = String(state.currentUser?.role || 'annotator');
  if (userRole === 'reviewer') {
    return buildReviewerWorkbenchHTML();
  }
  if (userRole === 'inspector' || userRole === 'qc') {
    return buildInspectorWorkbenchHTML();
  }
  const step = state.taskDraft.step;
  const t = activeTask();
  const qc = qcState();
  const m = collabMetrics();

  const sampleRate = Math.round(state.taskDraft.production.sampleRate * 100);
  const accThr = Math.round((state.taskDraft.production.qcPassRate || 0.98) * 100);

  const role = String(state.currentUser?.role || 'annotator');

  if (role === 'reviewer') {
    const rev = reviewState();
    const rm = reviewerMetrics();
    if (state.revFocusId === undefined) state.revFocusId = '';
    if (state.revHandleTab === undefined) state.revHandleTab = 'doing';

    const sla = Number(state.taskDraft.schedule?.slaHours || 12);
    const slaText = `剩余${sla}h`;
    const thr = Number(state.taskDraft.production.reviewPassRate || 0.9);
    const canPublish = (rm.pending <= 0 && rm.doing <= 0 && rm.passRate >= thr);

    const topbar = `
          <div class="card">
            <div class="cardHead">
              <div>
                <div class="cardTitle">任务名称：${escapeHTML(t?.name || '结构图纸构件标注审核')} <span class="muted">关联质检任务：</span><button class="miniBtn" id="revQcTaskLink" type="button">${escapeHTML(rev.qcTaskId || '—')}</button></div>
                <div class="cardDesc" style="display:block;">关联数据集：<span class="badge">${escapeHTML(state.taskDraft.dataset || '结构图纸数据集v1')}</span> <span class="badge">${escapeHTML(state.taskDraft.section || '')}</span></div>
              </div>
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
                <span class="badge">审核截止：${slaText}</span>
              </div>
            </div>
            <div style="margin-top:10px; display:flex; gap:12px; flex-wrap:wrap;">
              <button class="miniBtn" id="revStatPending" type="button">待审核 <span class="badge warn">${formatNum(rm.pending)}</span></button>
              <button class="miniBtn" id="revStatPassed" type="button">已通过 <span class="badge success">${formatNum(rm.approved)}</span></button>
              <button class="miniBtn" id="revStatRejected" type="button">已打回质检 <span class="badge danger">${formatNum(rm.rejected)}</span></button>
            </div>
          </div>
        `;

    const head = `
          <div class="card">
            <div class="cardHead">
              <div>
                <div class="cardTitle">审核发布 · ${({ review_todo: '审核待办', review_handle: '审核处理', review_publish: '发布确认' }[step] || '审核待办')}</div>
                <div class="cardDesc">审核待办：接收质检结果并进入处理；审核处理：核对质检证据并判定；发布确认：阈值达标后冻结发布。</div>
              </div>
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
                <span class="badge">关联质检任务：${escapeHTML(rev.qcTaskId || '—')}</span>
                <span class="badge primary">审核通过率阈值：≥${Math.round(thr * 100)}%</span>
                <span class="badge ${canPublish ? 'success' : 'warn'}">${canPublish ? '阈值达标' : '未达标：禁止发布'}</span>
              </div>
            </div>
          </div>
        `;

    const listMode = (step === 'review_todo') ? 'pending' : String(state.revHandleTab || 'doing');
    const all = Object.values(rev.items || {});
    const list = all.filter(x => {
      if (step === 'review_todo') return x.status === 'pending';
      if (listMode === 'doing') return x.status === 'doing';
      return x.status === 'approved' || x.status === 'rejected' || x.status === 'published';
    }).slice(0, 14);

    const focusSid = (() => {
      const cur = String(state.revFocusId || '');
      const inList = list.some(x => String(x.id || '') === cur);
      if (inList) return cur;
      const fallback = list[0]?.id || '';
      return fallback;
    })();
    state.revFocusId = focusSid;
    const focus = focusSid ? (rev.items[focusSid] || null) : null;
    const qcResText = focus ? (focus.qcResult === 'rejected' ? '质检打回' : '质检通过') : '—';
    const qcResCls = focus ? (focus.qcResult === 'rejected' ? 'danger' : 'success') : '';
    const d = focusSid ? (decisions()[focusSid] || null) : null;
    const rf = focusSid ? (qc.rfs || []).slice().reverse().find(x => x && x.sampleId === focusSid) : null;
    const qcReason = String(rf?.reason || d?.reason || (focus?.qcResult === 'rejected' ? '需复核' : '—'));
    const qcNote = String(rf?.note || d?.note || '');
    const qcOwner = String(rf?.owner || '质检员');
    const qcTime = Number(rf?.updatedAt || focus?.updatedAt || Date.now());
    const oriLabel = focusSid ? (getPrelabelCandidate(focusSid)?.label || '—') : '—';
    const typeText = t?.inputType === 'cad' ? 'CAD' : t?.inputType === 'bim' ? 'BIM' : t?.inputType === 'text' ? '文本' : '图像/视频';

    const handleTabs = (step === 'review_handle') ? `
          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
            <button class="miniBtn" data-rhtab="doing" aria-pressed="${listMode === 'doing' ? 'true' : 'false'}">处理中</button>
            <button class="miniBtn" data-rhtab="done" aria-pressed="${listMode === 'done' ? 'true' : 'false'}">已处理</button>
          </div>
        ` : '';

    const listRows = list.map((r, idx) => {
      const st = String(r.status || '');
      const stText = (st === 'pending') ? '待办' : (st === 'doing') ? '处理中' : (st === 'published') ? '已发布' : (st === 'approved') ? '已通过' : (st === 'rejected') ? '已打回' : st;
      const stCls = (st === 'pending' || st === 'doing') ? 'warn' : (st === 'rejected') ? 'danger' : 'success';
      const active = String(r.id || '') === focusSid;
      const qcText = (r.qcResult === 'rejected') ? '质检打回' : '质检通过';
      const qcCls = (r.qcResult === 'rejected') ? 'danger' : 'success';
      return `<tr class="revPickRow" data-sid="${escapeHTML(r.id || '')}" style="cursor:pointer; ${active ? 'background:rgba(24,144,255,.06);' : ''}">
            <td class="mono">${escapeHTML(r.id || '')}</td>
            <td><span class="badge ${qcCls}">${qcText}</span></td>
            <td><span class="badge ${stCls}">${stText}</span></td>
            <td class="mono">${formatTime(r.dueAt || Date.now())}</td>
          </tr>`;
    }).join('') || `<tr><td colspan="4" class="muted">暂无数据项</td></tr>`;

    const rejectReasons = ['质检结论不充分', '证据材料缺失', '规范理解偏差', '需要补充复检材料'];
    const reviewerName = String(state.currentUser?.name || '审核员');

    const detail = `
          <div class="card" style="margin:0;">
            <div class="cardHead" style="padding-bottom:10px;">
              <div>
                <div class="cardTitle" style="font-size:14px;">质检详情区（核心）</div>
                <div class="cardDesc" style="display:block;">数据项：<span class="mono">${escapeHTML(focusSid || '-')}</span> · 类型：${escapeHTML(typeText)} · 当前：<span class="badge ${qcResCls}">${escapeHTML(qcResText)}</span></div>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;">
                <button class="miniBtn" id="revOpenPreview" type="button" ${focusSid ? '' : 'disabled'}>查看标注详情</button>
                <button class="miniBtn" id="revOpenQc" type="button" ${focusSid ? '' : 'disabled'}>查看质检记录</button>
              </div>
            </div>
            <div class="kv">
              <div class="k">原标注样本</div><div class="v"><span class="badge primary">${escapeHTML(oriLabel)}</span></div>
              <div class="k">质检员判断</div><div class="v"><span class="badge ${qcResCls}">${escapeHTML(qcResText)}</span> <span class="muted">（依据：${escapeHTML(qcReason || '—')}）</span></div>
              <div class="k">质检记录</div><div class="v">${escapeHTML(qcOwner)} · <span class="mono">${formatTime(qcTime)}</span>${qcNote ? ` · <span class="muted">${escapeHTML(qcNote)}</span>` : ''}</div>
              <div class="k">审核员</div><div class="v">${escapeHTML(reviewerName)}</div>
            </div>
            <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:12px;">
              ${step === 'review_todo' ? `
                <div class="cardTitle" style="font-size:14px;">进入处理</div>
                <div class="cardDesc" style="display:block;">将待办项加入处理中队列，进入“审核处理”。</div>
                <div style="margin-top:10px; display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap;">
                  <button class="btn btnPrimary" id="revStartHandle" type="button" ${focusSid ? '' : 'disabled'}>开始处理</button>
                  <button class="btn btnGhost" id="revNextTodo" type="button">下一个待办</button>
                </div>
              ` : `
                <div class="cardTitle" style="font-size:14px;">审核操作区</div>
                <div style="margin-top:10px; display:grid; gap:10px;">
                  <div class="row" style="margin:0;">
                    <label style="display:flex; gap:8px; align-items:center;"><input type="radio" name="rev_decision" value="pass" checked /> 审核通过</label>
                    <label style="display:flex; gap:8px; align-items:center;"><input type="radio" name="rev_decision" value="reject" /> 打回质检</label>
                  </div>
                  <div class="row" style="margin:0;">
                    <div class="field" style="margin:0; flex:1;">
                      <label>打回原因（必填）</label>
                      <select id="revDecisionReason">
                        ${rejectReasons.map(r => `<option>${escapeHTML(r)}</option>`).join('')}
                      </select>
                    </div>
                  </div>
                  <div class="field" style="margin:0;">
                    <label>备注（可选）</label>
                    <textarea id="revDecisionNote" rows="3">建议补充证据材料或复检说明</textarea>
                  </div>
                  <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end;">
                    <button class="btn btnSecondary" id="revConfirmAudit" type="button" ${focusSid ? '' : 'disabled'}>确认审核</button>
                    <button class="btn btnPrimary" id="revNextHandle" type="button">下一个</button>
                  </div>
                </div>
              `}
            </div>
          </div>
        `;

    const listCard = `
          <div class="card" style="margin:0;">
            <div class="cardHead" style="padding-bottom:10px;">
              <div>
                <div class="cardTitle" style="font-size:14px;">审核清单区（辅助）</div>
                <div class="cardDesc" style="display:block;">点击行切换当前数据项</div>
              </div>
              ${handleTabs}
            </div>
            <div style="margin-top:10px;">
              <table class="table" id="revListTable">
                <thead><tr><th>数据项</th><th>质检结果</th><th>处理状态</th><th>截止时间</th></tr></thead>
                <tbody>${listRows}</tbody>
              </table>
            </div>
            <div style="margin-top:12px; display:flex; justify-content:flex-end;">
              ${step !== 'review_publish' ? (canPublish ? `<button class="btn btnPrimary" id="revGoPublish" type="button">前往发布确认</button>` : `<button class="btn btnPrimary" id="revGoPublish" type="button" disabled>未达阈值，禁止发布</button>`) : ''}
            </div>
          </div>
        `;

    const todo = `
          <div class="card">
            <div class="cardHead">
              <div>
                <div class="cardTitle">${step === 'review_todo' ? '审核待办' : '审核处理'}</div>
                <div class="cardDesc">查看质检详情 → 合规判断 → 审核通过 / 打回质检（记录原因）</div>
              </div>
            </div>
            <div style="margin-top:12px; display:grid; grid-template-columns: 1.5fr 1fr; gap:12px; align-items:start;">
              <div>${detail}</div>
              <div>${listCard}</div>
            </div>
          </div>
        `;

    const publish = `
          <div class="card">
            <div class="cardHead">
              <div>
                <div class="cardTitle">发布确认</div>
                <div class="cardDesc">审核通过率达阈值后，才可进入发布确认并冻结版本。</div>
              </div>
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
                <button class="btn btnPrimary" id="btnRevPublish" type="button" ${canPublish ? '' : 'disabled'}>确认发布</button>
                <button class="btn btnSecondary" id="btnRevGoHq" type="button">查看高质量数据集</button>
              </div>
            </div>
            <div class="kv">
              <div class="k">发布进度</div><div class="v"><span class="badge">${rm.publishProgress}%</span> <span class="badge">待审核${formatNum(rm.pending)}项</span> <span class="badge">处理中${formatNum(rm.doing)}项</span></div>
              <div class="k">审核通过率</div><div class="v"><span class="badge ${rm.passRate >= thr ? 'success' : 'warn'}">当前${Math.round(rm.passRate * 100)}%</span> <span class="badge">≥${Math.round(thr * 100)}%</span></div>
              <div class="k">发布状态</div><div class="v"><span class="badge ${rev.published ? 'success' : ''}">${rev.published ? '已发布' : '待确认'}</span></div>
              <div class="k">阻断条件</div><div class="v"><span class="badge ${canPublish ? 'success' : 'danger'}">${canPublish ? '已满足发布条件' : '未满足：需清空待办/处理中并达阈值'}</span></div>
            </div>
          </div>
        `;

    const body = (step === 'review_publish') ? publish : todo;
    return `<div class="pageGrid">${topbar}${head}${body}</div>`;
  }
  if (state.qcViewTab === undefined) state.qcViewTab = 'pending';
  if (state.qcReasonFilter === undefined) state.qcReasonFilter = '';
  if (state.qcDoneFilter === undefined) state.qcDoneFilter = '';
  if (state.qcFixTab === undefined) state.qcFixTab = 'open';
  if (state.qcFocusId === undefined) state.qcFocusId = '';
  if (state.qcFixFocusId === undefined) state.qcFixFocusId = '';

  const sla = Number(state.taskDraft.schedule?.slaHours || 24);
  const slaText = sla >= 24 ? `剩余${sla}h` : `剩余${sla}h`;

  const topbar = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">任务名称：${escapeHTML(t?.name || '—')}</div>
              <div class="cardDesc" style="display:block;">关联数据集：<span class="badge">${escapeHTML(state.taskDraft.dataset || '—')}</span> <span class="badge">${escapeHTML(state.taskDraft.section || '')}</span></div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              ${role === 'qc' ? '' : `<button class="miniBtn" id="qcRuleLink" type="button" title="查看规则预设详情">抽检规则：比例${sampleRate}% / 准确率≥${accThr}%</button>`}
              <span class="badge">SLA截止：${slaText}</span>
            </div>
          </div>
          <div style="margin-top:10px; display:flex; gap:12px; flex-wrap:wrap;">
            <button class="miniBtn" id="qcStatPending" type="button" title="查看待质检列表">待质检 <span class="badge warn">${formatNum(m.pending)}</span></button>
            <button class="miniBtn" id="qcStatPassed" type="button" title="查看已通过列表">已通过 <span class="badge success">${formatNum(m.passed)}</span></button>
            <button class="miniBtn" id="qcStatRejected" type="button" title="查看已打回列表">已打回 <span class="badge danger">${formatNum(m.rejected)}</span></button>
          </div>
        </div>
      `;

  const head = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">质检执行 · ${({ queue: '抽检队列', fix: '整改复检' }[step] || '抽检队列')}</div>
              <div class="cardDesc">聚焦质检员核心工作：抽检判定 → 打回整改 → 复检闭环。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <button class="btn btnSecondary" id="btnUserRoleConfig" type="button">用户-角色</button>
              <span class="badge">抽检：${sampleRate}%</span>
              <span class="badge">准确率阈值：≥${accThr}%</span>
            </div>
          </div>
          <div class="kv">
            <div class="k">待审</div><div class="v"><span class="badge warn">${m.pending}项</span> <span class="badge">低置信度${m.low}</span></div>
            <div class="k">通过/打回</div><div class="v"><span class="badge success">${m.passed}通过</span> <span class="badge danger">${m.rejected}打回</span></div>
            <div class="k">仲裁待处理</div><div class="v"><span class="badge primary">${m.arbitrationPending}项</span> <span class="badge">整改单${m.rfOpen}</span></div>
          </div>
        </div>
      `;

  const rfRows = qc.rfs.slice(-6).reverse().map(r => `
        <tr class="qcFixRow" data-sid="${r.sampleId || ''}" title="点击跳转标注并定位">
          <td class="mono">${r.id}</td>
          <td>${r.reason}</td>
          <td>${r.owner}</td>
          <td><span class="badge ${r.status === 'closed' ? 'success' : 'warn'}">${r.status === 'closed' ? '已关闭' : '待整改'}</span></td>
        </tr>
      `).join('') || `<tr><td colspan="4" class="muted">暂无整改单</td></tr>`;

  const qcQueueItems = (tab) => {
    const arr = [];
    const dmap = decisions();
    const want = (tab === 'pending') ? new Set(['submitted'])
      : (tab === 'doing') ? new Set(['review', 'low'])
        : new Set(['passed', 'rejected']);

    const ids = Object.keys(dmap || {}).filter(id => want.has(String(dmap[id]?.status || '')));
    ids.sort((a, b) => (Number(dmap[b]?.time || 0) - Number(dmap[a]?.time || 0)));

    for (const id of ids) {
      const st = String(dmap[id]?.status || '');
      if (tab === 'done') {
        const passOk = !state.qcDoneFilter || state.qcDoneFilter === 'passed';
        const rejOk = !state.qcDoneFilter || state.qcDoneFilter === 'rejected';
        if (st === 'passed' && !passOk) continue;
        if (st === 'rejected' && !rejOk) continue;
        if (state.qcReasonFilter && st === 'rejected') {
          const r1 = String(dmap[id]?.reason || '');
          const r2 = String((qc.rfs || []).slice().reverse().find(x => x && x.sampleId === id)?.reason || '');
          if (!(r1 === state.qcReasonFilter || r2 === state.qcReasonFilter)) continue;
        }
      }
      const it = queueItemById(id) || { id };
      arr.push(it);
      if (arr.length >= 12) break;
    }

    if (arr.length >= 12) return arr;

    const limit = Math.min(400, t ? t.stats.total : 0);
    for (let i = 1; i <= limit; i++) {
      const it = queueItemAt(i);
      if (!it) continue;
      if (arr.some(x => x.id === it.id)) continue;
      const st = sampleStatus(it.id);
      if (tab === 'pending') {
        if (st === 'submitted') arr.push(it);
      } else if (tab === 'doing') {
        if (st === 'review' || st === 'low') arr.push(it);
      } else {
        if (st === 'passed' || st === 'rejected') arr.push(it);
      }
      if (arr.length >= 12) break;
    }
    return arr;
  };

  const queueTab = String(state.qcViewTab || 'pending');
  const items = qcQueueItems(queueTab);

  const queueRows = items.map((it, idx) => {
    const sample = (Math.abs(hashCode(it.id + '_sample')) % 100) < Math.round(state.taskDraft.production.sampleRate * 100);
    const st = sampleStatus(it.id);
    const stText = (st === 'passed') ? '已通过' : (st === 'rejected') ? '已打回' : (st === 'review' || st === 'low') ? '处理中' : (st === 'submitted') ? '待质检' : '—';
    const stCls = (st === 'passed') ? 'success' : (st === 'rejected') ? 'danger' : (st === 'review' || st === 'low' || st === 'submitted') ? 'warn' : '';
    const type = t?.inputType === 'cad' ? 'CAD' : t?.inputType === 'bim' ? 'BIM' : t?.inputType === 'text' ? '文本' : '图像/视频';
    return `
          <tr class="qcRow" data-sid="${it.id}">
            <td><input type="checkbox" class="chkReview" data-sid="${it.id}" ${idx < 2 ? 'checked' : ''} ${sample ? 'data-sample="1"' : ''} /></td>
            <td class="mono">${it.id}</td>
            <td class="mono">${escapeHTML(t?.id || '-')}</td>
            <td>${type}</td>
            <td><span class="badge">${sample ? '抽检' : '—'}</span></td>
            <td><span class="badge ${stCls}">${stText}</span></td>
          </tr>
        `;
  }).join('');

  const queueEmpty = `
        <tr><td colspan="6" class="muted">
          暂无待质检任务 → <button class="miniBtn" id="qcGoDone" type="button">查看已完成任务</button>
        </td></tr>
      `;

  const tabs = `
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          <button class="miniBtn" data-qtab="pending" aria-pressed="${queueTab === 'pending' ? 'true' : 'false'}">待质检</button>
          <button class="miniBtn" data-qtab="doing" aria-pressed="${queueTab === 'doing' ? 'true' : 'false'}">处理中</button>
          <button class="miniBtn" data-qtab="done" aria-pressed="${queueTab === 'done' ? 'true' : 'false'}">已完成</button>
          ${queueTab === 'done' && state.qcDoneFilter ? `<span class="badge" id="qcDoneChip" title="点击清除">${state.qcDoneFilter === 'passed' ? '仅已通过' : '仅已打回'}</span>` : ''}
          ${state.qcReasonFilter ? `<span class="badge warn" title="点击清除筛选" id="qcReasonChip">原因：${escapeHTML(state.qcReasonFilter)}</span>` : ''}
        </div>
      `;

  const nextCta = (() => {
    if (role !== 'qc') return '';
    if (step !== 'queue') return '';
    const hasFix = (qc.rfs || []).some(x => x && (x.status !== 'closed'));
    if (!hasFix) return `<button class="btn btnPrimary" id="qcGoFix" type="button" disabled>前往整改复检</button>`;
    return `<button class="btn btnPrimary" id="qcGoFix" type="button">前往整改复检</button>`;
  })();

  const focusSid = (() => {
    const list = qcQueueItems('pending');
    const fallback = list[0]?.id || items[0]?.id || '';
    const cur = String(state.qcFocusId || '');
    return cur || fallback;
  })();
  state.qcFocusId = focusSid;
  const focusIt = focusSid ? queueItemById(focusSid) : null;
  const focusLabel = focusSid ? (getPrelabelCandidate(focusSid)?.label || '—') : '—';
  const focusOwner = focusSid ? ((dispatchStore()[focusSid]?.assignee) || (parseUsers(state.taskDraft.production.annotators)[0] || '张三')) : '—';
  const focusStatus = focusSid ? sampleStatus(focusSid) : '';

  const qcReasons = ['标签层级不一致', '坐标未闭合/自交', '字段缺失/格式错误', '疑似作弊（异常速度）', '漏标/错标（抽检发现）'];
  const review = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">抽检队列</div>
              <div class="cardDesc">查看标注详情 → 判定合规 → 通过 / 打回（原因必填）</div>
            </div>
            ${tabs}
          </div>

          <div style="margin-top:12px; display:grid; grid-template-columns: 1.5fr 1fr; gap:12px; align-items:start;">
            <div>
              <div class="card" style="margin:0;">
                <div class="cardHead" style="padding-bottom:10px;">
                  <div>
                    <div class="cardTitle" style="font-size:14px;">样本质检区</div>
                    <div class="cardDesc" style="display:block;">当前样本：<span class="mono">${escapeHTML(focusSid || '-')}</span> · 标注员：${escapeHTML(focusOwner)}</div>
                  </div>
                  <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;">
                    <button class="miniBtn" id="qcOpenPreview" type="button" ${focusSid ? '' : 'disabled'}>查看标注详情</button>
                  </div>
                </div>

                <div class="kv">
                  <div class="k">原标注结果</div><div class="v"><span class="badge primary">${escapeHTML(focusLabel)}</span> <span class="muted">（标注员：${escapeHTML(focusOwner)}）</span></div>
                  <div class="k">当前状态</div><div class="v"><span class="badge">${escapeHTML({ submitted: '待质检', review: '处理中', low: '处理中', passed: '已通过', rejected: '已打回' }[focusStatus] || (focusStatus || '—'))}</span></div>
                </div>

                <div style="border-top:1px solid var(--border); padding-top:12px;">
                  <div class="cardTitle" style="font-size:14px;">质检操作区</div>
                  <div style="margin-top:10px; display:grid; gap:10px;">
                    <div class="row" style="margin:0;">
                      <label style="display:flex; gap:8px; align-items:center;"><input type="radio" name="qc_decision" value="pass" checked /> 通过</label>
                      <label style="display:flex; gap:8px; align-items:center;"><input type="radio" name="qc_decision" value="reject" /> 打回</label>
                    </div>
                    <div class="row" style="margin:0;">
                      <div class="field" style="margin:0; flex:1;">
                        <label>打回原因（必填）</label>
                        <select id="qcDecisionReason">
                          ${qcReasons.map(r => `<option>${escapeHTML(r)}</option>`).join('')}
                        </select>
                      </div>
                    </div>
                    <div class="field" style="margin:0;">
                      <label>备注（可选）</label>
                      <textarea id="qcDecisionNote" rows="3">建议按规范条款补齐字段/修正标签层级</textarea>
                    </div>
                    <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:flex-end;">
                      <button class="btn btnSecondary" id="qcConfirm" type="button" ${focusSid ? '' : 'disabled'}>确认质检</button>
                      <button class="btn btnPrimary" id="qcNext" type="button" ${focusSid ? '' : 'disabled'}>下一样本</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div class="card" style="margin:0;">
                <div class="cardHead" style="padding-bottom:10px;">
                  <div>
                    <div class="cardTitle" style="font-size:14px;">抽检列表区</div>
                    <div class="cardDesc" style="display:block;">点击行切换当前样本</div>
                  </div>
                </div>
                <div style="margin-top:10px;">
                  <table class="table" id="qcQueueTable">
                    <thead><tr><th>样本</th><th>状态</th><th>标注员</th></tr></thead>
                    <tbody>
                      ${(items.length ? items : []).map(it => {
    const st = sampleStatus(it.id);
    const stText = (st === 'passed') ? '已通过' : (st === 'rejected') ? '已打回' : (st === 'review' || st === 'low') ? '处理中' : (st === 'submitted') ? '待质检' : '—';
    const stCls = (st === 'passed') ? 'success' : (st === 'rejected') ? 'danger' : (st === 'review' || st === 'low' || st === 'submitted') ? 'warn' : '';
    const owner = (dispatchStore()[it.id]?.assignee) || (parseUsers(state.taskDraft.production.annotators)[0] || '张三');
    const active = it.id === focusSid;
    return `<tr class="qcPickRow ${active ? 'active' : ''}" data-sid="${it.id}" style="cursor:pointer; ${active ? 'background:rgba(24,144,255,.06);' : ''}"><td class="mono">${it.id}</td><td><span class="badge ${stCls}">${stText}</span></td><td>${escapeHTML(owner)}</td></tr>`;
  }).join('') || `<tr><td colspan="3" class="muted">暂无待质检样本</td></tr>`}
                    </tbody>
                  </table>
                </div>
                <div style="margin-top:12px; display:flex; justify-content:flex-end;">${nextCta}</div>
              </div>
            </div>
          </div>
        </div>
      `;

  const rules = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">规则预设（来自任务配置）</div>
              <div class="cardDesc">验收阶段只读展示规则与阈值：抽检比例、准确率阈值、字段完整性等。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <button class="btn btnPrimary" id="btnQaGoQueue" type="button">进入抽检队列</button>
            </div>
          </div>
          <div class="kv">
            <div class="k">IOU阈值</div><div class="v"><span class="badge primary">≥0.90</span></div>
            <div class="k">一致性</div><div class="v"><span class="badge primary">≥98%</span></div>
            <div class="k">漏标率</div><div class="v"><span class="badge primary">&lt;0.5%</span></div>
            <div class="k">抽检/阈值</div><div class="v"><span class="badge">抽检${sampleRate}%</span> <span class="badge">准确率≥${accThr}%</span></div>
            <div class="k">属性完整性</div><div class="v"><span class="badge">必填字段全覆盖</span></div>
          </div>
        </div>
      `;

  const release = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">冻结发布</div>
              <div class="cardDesc">冻结版本并将数据集入库到“高质量数据集”，随后可申请下载或API调用。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <button class="btn btnPrimary" id="btnQaFreeze" type="button">冻结并入库</button>
              <button class="btn btnSecondary" id="btnQaGoHq" type="button">查看高质量数据集</button>
            </div>
          </div>
          <div class="kv">
            <div class="k">数据集</div><div class="v"><span class="badge primary">${escapeHTML(state.taskDraft.dataset)}</span></div>
            <div class="k">版本</div><div class="v"><span class="badge">v2</span></div>
            <div class="k">结论</div><div class="v"><span class="badge success">抽检通过</span></div>
          </div>
          <div style="margin-top:12px;" class="split">
            <div>
              <div class="cardTitle" style="font-size:14px;">发布产物（示例）</div>
              <div style="margin-top:10px;">
                <table class="table">
                  <thead><tr><th>产物</th><th>版本</th><th>说明</th><th>时间</th></tr></thead>
                  <tbody>${(qc.releaseArtifacts || []).slice(-6).reverse().map(a => `<tr><td>${escapeHTML(a.name || '')}</td><td><span class="badge">${escapeHTML(a.version || '')}</span></td><td class="muted">${escapeHTML(a.desc || '')}</td><td class="mono">${formatTime(a.time || Date.now())}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">暂无产物</td></tr>`}</tbody>
                </table>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">导出记录（示例）</div>
              <div style="margin-top:10px;">
                <table class="table">
                  <thead><tr><th>ID</th><th>类型</th><th>格式</th><th>时间</th></tr></thead>
                  <tbody>${(qc.exports || []).slice(-8).reverse().map(e => `<tr><td class="mono">${escapeHTML(e.id || '')}</td><td>${escapeHTML(e.type || '')}</td><td><span class="badge">${escapeHTML(e.format || '')}</span></td><td class="mono">${formatTime(e.time || Date.now())}</td></tr>`).join('') || `<tr><td colspan="4" class="muted">暂无导出</td></tr>`}</tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;

  const fixPending = (qc.rfs || []).filter(x => x && (x.status !== 'closed'));
  const focusRfId = String(state.qcFixFocusId || (fixPending[0]?.id || ''));
  state.qcFixFocusId = focusRfId;
  const focusRf = focusRfId ? (qc.rfs || []).find(x => x.id === focusRfId) : null;
  const fixSid = String(focusRf?.sampleId || '');
  const fixOwner = fixSid ? ((dispatchStore()[fixSid]?.assignee) || (parseUsers(state.taskDraft.production.annotators)[0] || '张三')) : '—';
  const beforeLabel = focusRf?.beforeLabel || (fixSid ? (getPrelabelCandidate(fixSid)?.label || '—') : '—');
  const afterLabel = focusRf?.afterLabel || (fixSid ? (getPrelabelCandidate(fixSid + '_fix')?.label || getPrelabelCandidate(fixSid)?.label || '—') : '—');

  const fix = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">整改复检</div>
              <div class="cardDesc">对比整改前后标注 → 复检通过/再次打回</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <button class="btn btnSecondary" id="qcFixPass" type="button" ${focusRfId ? '' : 'disabled'}>确认复检通过</button>
              <button class="btn btnGhost" id="qcFixReject" type="button" ${focusRfId ? '' : 'disabled'}>再次打回</button>
            </div>
          </div>
          <div style="margin-top:12px; display:grid; grid-template-columns: 1.5fr 1fr; gap:12px; align-items:start;">
            <div>
              <div class="card" style="margin:0;">
                <div class="cardHead" style="padding-bottom:10px;">
                  <div>
                    <div class="cardTitle" style="font-size:14px;">对比质检区</div>
                    <div class="cardDesc" style="display:block;">整改单：<span class="mono">${escapeHTML(focusRfId || '-')}</span> · 样本：<span class="mono">${escapeHTML(fixSid || '-')}</span> · 标注员：${escapeHTML(fixOwner)}</div>
                  </div>
                  <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;">
                    <button class="miniBtn" id="qcFixOpenPreview" type="button" ${fixSid ? '' : 'disabled'}>查看标注详情</button>
                  </div>
                </div>
                <div class="kv">
                  <div class="k">原标注</div><div class="v"><span class="badge danger">${escapeHTML(beforeLabel)}</span> <span class="muted">（打回原因：${escapeHTML(focusRf?.reason || '—')}）</span></div>
                  <div class="k">整改后标注</div><div class="v"><span class="badge success">${escapeHTML(afterLabel)}</span> <span class="muted">（整改时间：${formatTime(focusRf?.fixedAt || Date.now())}）</span></div>
                </div>
                <div style="margin-top:12px; border-top:1px solid var(--border); padding-top:12px;">
                  <div class="field" style="margin:0;">
                    <label>复检备注（可选）</label>
                    <textarea id="qcFixNote" rows="3">整改已符合规范，复检通过</textarea>
                  </div>
                </div>
              </div>
            </div>
            <div>
              <div class="card" style="margin:0;">
                <div class="cardHead" style="padding-bottom:10px;">
                  <div>
                    <div class="cardTitle" style="font-size:14px;">整改单列表</div>
                    <div class="cardDesc" style="display:block;">待整改/待复检（点击切换）</div>
                  </div>
                </div>
                <div style="margin-top:10px;">
                  <table class="table" id="qcFixTable">
                    <thead><tr><th>整改单</th><th>原因</th><th>状态</th></tr></thead>
                    <tbody>
                      ${fixPending.slice(0, 12).map(r => {
    const active = r.id === focusRfId;
    const stText = (r.status === 'waiting') ? '待整改' : (r.status === 'wait_recheck') ? '待复检' : (r.status === 'recheck') ? '复检中' : r.status;
    const stCls = (r.status === 'waiting') ? 'danger' : (r.status === 'wait_recheck' || r.status === 'recheck') ? 'warn' : 'success';
    return `<tr class="qcFixPickRow" data-rfid="${escapeHTML(r.id)}" style="cursor:pointer; ${active ? 'background:rgba(24,144,255,.06);' : ''}"><td class="mono">${escapeHTML(r.id)}</td><td>${escapeHTML(r.reason || '')}</td><td><span class="badge ${stCls}">${escapeHTML(stText)}</span></td></tr>`;
  }).join('') || `<tr><td colspan="3" class="muted">暂无待复检整改单</td></tr>`}
                    </tbody>
                  </table>
                </div>
                <div class="muted" style="margin-top:10px; font-size:12px;">提示：待整改不可复检；标注员“提交复检”后进入待复检</div>
              </div>
            </div>
          </div>
        </div>
      `;

  const body = (step === 'fix') ? fix : review;

  return `<div class="pageGrid">${topbar}${head}${body}</div>`;
}

function wireCollabPage() {
  const userRole = String(state.currentUser?.role || 'annotator');
  if (userRole === 'reviewer') {
    if (typeof wireReviewerWorkbench === 'function') wireReviewerWorkbench();
    return;
  }
  if (userRole === 'inspector' || userRole === 'qc') {
    wireInspectorWorkbench();
    return;
  }

  const openRuleModal = () => {
    const sampleRate = Math.round(state.taskDraft.production.sampleRate * 100);
    const accThr = Math.round((state.taskDraft.production.qcPassRate || 0.98) * 100);
    const body = `
          <div class="kv">
            <div class="k">抽检比例</div><div class="v"><span class="badge">${sampleRate}%</span></div>
            <div class="k">准确率阈值</div><div class="v"><span class="badge primary">≥${accThr}%</span></div>
            <div class="k">埋雷比例</div><div class="v"><span class="badge">${Math.round(state.taskDraft.production.trapRate * 100)}%</span></div>
            <div class="k">一致性阈值</div><div class="v"><span class="badge">≥${Math.round(state.taskDraft.label.confidenceThreshold * 100)}%</span></div>
            <div class="k">SLA</div><div class="v"><span class="badge">${state.taskDraft.schedule.slaHours}h</span></div>
          </div>
        `;
    openPlatformModal({ title: '抽检规则（只读）', desc: '来自任务配置的质检阈值与规则预设', bodyHTML: body });
  };

  const ruleLink = $('#qcRuleLink');
  if (ruleLink) ruleLink.addEventListener('click', () => openRuleModal());

  const role = String(state.currentUser?.role || 'annotator');
  if (role === 'reviewer') {
    if (state.revHandleTab === undefined) state.revHandleTab = 'doing';
    if (!String(state.taskDraft.step || '').startsWith('review_')) {
      state.taskDraft.step = 'review_todo';
      try { renderLeftFlow(); } catch { }
    }

    const moveFocus = (sid) => {
      if (!sid) return;
      state.revFocusId = sid;
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    };

    const pickIdsBy = (mode) => {
      const rev = reviewState();
      const items = Object.values(rev.items || {});
      const want = (mode === 'pending') ? new Set(['pending'])
        : (mode === 'doing') ? new Set(['doing'])
          : new Set(['approved', 'rejected', 'published']);
      const ids = items.filter(x => want.has(String(x.status || '')))
        .slice()
        .sort((a, b) => (Number(a.dueAt || 0) - Number(b.dueAt || 0)))
        .map(x => String(x.id || ''))
        .filter(Boolean);
      return ids;
    };

    const qcLink = $('#revQcTaskLink');
    if (qcLink) qcLink.addEventListener('click', () => {
      toast('success', '已关联', '已定位关联质检任务（原型演示）');
    });

    const rs0 = $('#revStatPending');
    if (rs0) rs0.addEventListener('click', () => {
      state.taskDraft.step = 'review_todo';
      state.revHandleTab = 'doing';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });
    const rs1 = $('#revStatPassed');
    if (rs1) rs1.addEventListener('click', () => {
      state.taskDraft.step = 'review_handle';
      state.revHandleTab = 'done';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });
    const rs2 = $('#revStatRejected');
    if (rs2) rs2.addEventListener('click', () => {
      state.taskDraft.step = 'review_handle';
      state.revHandleTab = 'done';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });

    $$('#revListTable .revPickRow').forEach(row => {
      row.addEventListener('click', () => {
        const sid = String(row.getAttribute('data-sid') || '');
        moveFocus(sid);
      });
    });

    $$('#canvasContent [data-rhtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-rhtab');
        if (!tab) return;
        state.revHandleTab = tab;
        setDirty(true);
        renderCenterFlow();
        renderRightFlow();
      });
    });

    const openPrev = $('#revOpenPreview');
    if (openPrev) openPrev.addEventListener('click', () => {
      const sid = String(state.revFocusId || '');
      if (!sid) return;
      openAnnotatePreviewForSampleId(sid);
    });

    const openQc = $('#revOpenQc');
    if (openQc) openQc.addEventListener('click', () => openQcRecordModal());

    const start = $('#revStartHandle');
    if (start) start.addEventListener('click', () => {
      const sid = String(state.revFocusId || '');
      if (!sid) { toast('error', '无法开始处理', '未选择数据项'); return; }
      const rev = reviewState();
      const it = rev.items[sid];
      if (!it) { toast('error', '无法开始处理', '未找到数据项'); return; }
      if (it.status === 'pending') {
        it.status = 'doing';
        it.updatedAt = Date.now();
      }
      state.taskDraft.step = 'review_handle';
      state.revHandleTab = 'doing';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });

    const nextTodo = $('#revNextTodo');
    if (nextTodo) nextTodo.addEventListener('click', () => {
      const ids = pickIdsBy('pending');
      if (!ids.length) { toast('success', '暂无待办', '当前没有待审核数据项'); return; }
      const cur = String(state.revFocusId || '');
      const idx = Math.max(0, ids.indexOf(cur));
      const next = ids[Math.min(ids.length - 1, idx + 1)] || ids[0];
      moveFocus(next);
    });

    const confirm = $('#revConfirmAudit');
    if (confirm) confirm.addEventListener('click', () => {
      const sid = String(state.revFocusId || '');
      if (!sid) { toast('error', '无法审核', '未选择数据项'); return; }
      const rev = reviewState();
      const it = rev.items[sid];
      if (!it) { toast('error', '无法审核', '未找到数据项'); return; }
      if (it.status === 'pending') {
        toast('error', '无法审核', '请先点击“开始处理”进入处理中');
        return;
      }
      if (it.status !== 'doing') {
        toast('error', '无法审核', '仅可对“处理中”的数据项执行审核');
        return;
      }
      const decision = ($('input[name="rev_decision"]:checked') ? $('input[name="rev_decision"]:checked').value : 'pass');
      const reason = String($('#revDecisionReason')?.value || '').trim();
      const note = String($('#revDecisionNote')?.value || '').trim();
      const qc = qcState();
      if (decision === 'reject') {
        if (!reason) { toast('error', '原因必填', '请选择打回原因'); return; }
        it.status = 'rejected';
        it.updatedAt = Date.now();
        qc.rfs.push({
          id: `RF-REV-${String(Math.abs(hashCode(sid)) % 10000).padStart(4, '0')}`,
          sampleId: sid,
          reason,
          note,
          owner: joinUsers(state.taskDraft.production.qcs || state.taskDraft.production.annotators),
          status: 'open',
          createdAt: Date.now(),
          updatedAt: Date.now()
        });
        toast('success', '已打回质检', `已打回：${sid}`);
      } else {
        it.status = 'approved';
        it.updatedAt = Date.now();
        toast('success', '已审核通过', `已通过：${sid}`);
      }
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    });

    const nextHandle = $('#revNextHandle');
    if (nextHandle) nextHandle.addEventListener('click', () => {
      const tab = String(state.revHandleTab || 'doing');
      const ids = pickIdsBy(tab === 'done' ? 'done' : 'doing');
      if (!ids.length) { toast('success', '暂无数据', '当前列表为空'); return; }
      const cur = String(state.revFocusId || '');
      const idx = Math.max(0, ids.indexOf(cur));
      const next = ids[Math.min(ids.length - 1, idx + 1)] || ids[0];
      moveFocus(next);
    });

    const goPublish = $('#revGoPublish');
    if (goPublish) goPublish.addEventListener('click', () => {
      state.taskDraft.step = 'review_publish';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });

    const btnPublish = $('#btnRevPublish');
    if (btnPublish) btnPublish.addEventListener('click', () => {
      const rev = reviewState();
      const items = Object.values(rev.items || {});
      const rm = reviewerMetrics();
      const thr = 0.9;
      const canPublish = (rm.pending <= 0 && rm.doing <= 0 && rm.passRate >= thr);
      if (!canPublish) { toast('error', '无法发布', '未满足发布条件：需清空待办/处理中并达阈值'); return; }
      items.forEach(x => { if (x.status === 'approved') x.status = 'published'; });
      rev.published = true;
      rev.exports.push({ id: `AR-${String(Date.now()).slice(-6)}`, type: '发布确认记录', format: 'PDF', time: Date.now() });
      setDirty(true);
      toast('success', '已确认发布', '数据集已发布并生成版本记录（原型演示）');
      renderCenterFlow();
      renderRightFlow();
    });

    const btnGoHq = $('#btnRevGoHq');
    if (btnGoHq) btnGoHq.addEventListener('click', () => {
      state.dataAssetTab = 'hq';
      setFlow('data');
    });

  }

  if (role === 'qc') {
    const pickPendingList = () => {
      const t = activeTask();
      const total = Math.min(400, t ? t.stats.total : 0);
      const arr = [];
      for (let i = 1; i <= total; i++) {
        const it = queueItemAt(i);
        if (!it) continue;
        const st = sampleStatus(it.id);
        if (st === 'submitted' || st === 'review' || st === 'low') arr.push(it.id);
        if (arr.length >= 24) break;
      }
      return arr;
    };

    const openCurPreview = (sid) => {
      if (!sid) return;
      openAnnotatePreviewForSampleId(sid);
    };

    const openPrev = $('#qcOpenPreview');
    if (openPrev) openPrev.addEventListener('click', () => openCurPreview(String(state.qcFocusId || '')));

    $$('#qcQueueTable .qcPickRow').forEach(row => {
      row.addEventListener('click', () => {
        const sid = row.getAttribute('data-sid');
        if (!sid) return;
        state.qcFocusId = sid;
        setDirty(true);
        renderCenterFlow();
        renderRightFlow();
      });
    });

    const nextBtn = $('#qcNext');
    if (nextBtn) nextBtn.addEventListener('click', () => {
      const cur = String(state.qcFocusId || '');
      const list = pickPendingList();
      if (!list.length) return;
      const idx = Math.max(0, list.indexOf(cur));
      const next = list[Math.min(list.length - 1, idx + 1)] || list[0];
      state.qcFocusId = next;
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    });

    const confirm = $('#qcConfirm');
    if (confirm) confirm.addEventListener('click', () => {
      const sid = String(state.qcFocusId || '');
      if (!sid) { toast('error', '无法质检', '未选择样本'); return; }
      const decision = ($('input[name="qc_decision"]:checked') ? $('input[name="qc_decision"]:checked').value : 'pass');
      const reason = String($('#qcDecisionReason')?.value || '标签层级不一致');
      const note = String($('#qcDecisionNote')?.value || '').trim();
      const qc = qcState();
      const disp = dispatchStore();
      const owner = disp[sid]?.assignee || (parseUsers(state.taskDraft.production.annotators)[0] || '张三');

      if (decision === 'pass') {
        applySampleDecision(sid, 'passed', getPrelabelCandidate(sid)?.label || '');
        toast('success', '已通过', `已通过：${sid}`);
      } else {
        applySampleDecision(sid, 'rejected', getPrelabelCandidate(sid)?.label || '');
        try {
          const t = activeTask();
          if (t) {
            ensureTaskStores(t.id);
            const store = decisions();
            if (store[sid]) {
              store[sid].reason = reason;
              store[sid].note = note;
            }
          }
        } catch { }
        const id = `RF-${String(Date.now()).slice(-6)}-${String(Math.abs(hashCode(sid)) % 100).padStart(2, '0')}`;
        qc.rfs.push({
          id,
          sampleId: sid,
          reason,
          note,
          owner,
          status: 'waiting',
          beforeLabel: getPrelabelCandidate(sid)?.label || '—',
          createdAt: Date.now(),
          updatedAt: Date.now()
        });
        if (!disp[sid]) disp[sid] = { assignee: owner, time: Date.now() };
        toast('error', '已打回', `已生成整改单并推送标注员：${sid}`);
      }

      setDirty(true);
      const list = pickPendingList();
      state.qcFocusId = list[0] || '';
      renderCenterFlow();
      renderRightFlow();
      try { syncActionGuards(); } catch { }
    });

    const goFix = $('#qcGoFix');
    if (goFix) goFix.addEventListener('click', () => {
      state.taskDraft.step = 'fix';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });

    const fixPick = (id) => {
      if (!id) return;
      state.qcFixFocusId = id;
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    };

    $$('#qcFixTable .qcFixPickRow').forEach(row => {
      row.addEventListener('click', () => fixPick(row.getAttribute('data-rfid')));
    });

    const fixOpen = $('#qcFixOpenPreview');
    if (fixOpen) fixOpen.addEventListener('click', () => {
      const qc = qcState();
      const rf = (qc.rfs || []).find(x => x && x.id === String(state.qcFixFocusId || ''));
      const sid = String(rf?.sampleId || '');
      openCurPreview(sid);
    });

    const fixPass = $('#qcFixPass');
    if (fixPass) fixPass.addEventListener('click', () => {
      const qc = qcState();
      const rf = (qc.rfs || []).find(x => x && x.id === String(state.qcFixFocusId || ''));
      if (!rf) { toast('error', '无法复检', '未选择整改单'); return; }
      if (!(rf.status === 'wait_recheck' || rf.status === 'recheck')) { toast('error', '无法复检', '该整改单仍处于待整改状态'); return; }
      rf.status = 'closed';
      rf.updatedAt = Date.now();
      const sid = String(rf.sampleId || '');
      const label = String(rf.afterLabel || getPrelabelCandidate(sid + '_fix')?.label || getPrelabelCandidate(sid)?.label || '');
      applySampleDecision(sid, 'passed', label);
      toast('success', '复检通过', `已关闭整改单：${rf.id}`);
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    });

    const fixReject = $('#qcFixReject');
    if (fixReject) fixReject.addEventListener('click', () => {
      const qc = qcState();
      const rf = (qc.rfs || []).find(x => x && x.id === String(state.qcFixFocusId || ''));
      if (!rf) { toast('error', '无法打回', '未选择整改单'); return; }
      if (!(rf.status === 'wait_recheck' || rf.status === 'recheck')) { toast('error', '无法打回', '该整改单仍处于待整改状态'); return; }
      rf.status = 'waiting';
      rf.updatedAt = Date.now();
      toast('error', '再次打回', '已退回标注员继续整改（原型演示）');
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    });
  }

  const jumpTab = (tab, opts) => {
    const o = opts || {};
    state.qcViewTab = tab;
    state.qcReasonFilter = String(o.reason || '');
    state.qcDoneFilter = String(o.done || '');
    if (state.taskDraft.step !== 'queue') {
      state.taskDraft.step = 'queue';
      renderLeftFlow();
    }
    renderCenterFlow();
    renderRightFlow();
    try { syncActionGuards(); } catch { }
  };

  const s0 = $('#qcStatPending');
  if (s0) s0.addEventListener('click', () => jumpTab('pending', { done: '', reason: '' }));
  const s1 = $('#qcStatPassed');
  if (s1) s1.addEventListener('click', () => jumpTab('done', { done: 'passed', reason: '' }));
  const s2 = $('#qcStatRejected');
  if (s2) s2.addEventListener('click', () => jumpTab('done', { done: 'rejected', reason: '' }));

  $$('#canvasContent [data-qtab]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.qcViewTab = btn.getAttribute('data-qtab');
      state.qcReasonFilter = '';
      state.qcDoneFilter = '';
      renderCenterFlow();
      renderRightFlow();
    });
  });

  const chip = $('#qcReasonChip');
  if (chip) chip.addEventListener('click', () => {
    state.qcReasonFilter = '';
    renderCenterFlow();
    renderRightFlow();
  });

  const doneChip = $('#qcDoneChip');
  if (doneChip) doneChip.addEventListener('click', () => {
    state.qcDoneFilter = '';
    renderCenterFlow();
    renderRightFlow();
  });

  const goDone = $('#qcGoDone');
  if (goDone) goDone.addEventListener('click', () => {
    state.qcViewTab = 'done';
    state.qcReasonFilter = '';
    state.qcDoneFilter = '';
    renderCenterFlow();
    renderRightFlow();
  });

  const goFix = $('#qcGoFix');
  if (goFix) goFix.addEventListener('click', () => {
    state.taskDraft.step = 'fix';
    setDirty(true);
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  });

  const fixOpen = $('#qcFixTabOpen');
  if (fixOpen) fixOpen.addEventListener('click', () => {
    state.qcFixTab = 'open';
    renderCenterFlow();
    renderRightFlow();
  });
  const fixClosed = $('#qcFixTabClosed');
  if (fixClosed) fixClosed.addEventListener('click', () => {
    state.qcFixTab = 'closed';
    renderCenterFlow();
    renderRightFlow();
  });

  const go = $('#btnQaGoQueue');
  if (go) go.addEventListener('click', () => {
    state.taskDraft.step = 'queue';
    setDirty(true);
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  });

  const ur = $('#btnUserRoleConfig');
  if (ur) ur.addEventListener('click', () => openUserRoleModal());

  const fc = $('#btnFixCreate');
  if (fc) fc.addEventListener('click', () => {
    toast('success', '已生成', '整改单已生成并派发（原型演示）');
    state.taskDraft.step = 'fix';
    setDirty(true);
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  });
  const fr = $('#btnFixRecheck');
  if (fr) fr.addEventListener('click', () => {
    const qc = qcState();
    const open = (qc.rfs || []).filter(x => x.status !== 'closed');
    open.forEach(x => x.status = 'closed');
    toast('success', '复检通过', `复检通过并关闭整改单 ${open.length} 项（原型演示）`);

    const m = collabMetrics();
    state.taskDraft.collab.queuePending = m.pending;
    state.taskDraft.collab.queuePassed = m.passed;
    state.taskDraft.collab.queueRejected = m.rejected;
    state.taskDraft.collab.arbitrationPending = m.arbitrationPending;

    state.taskDraft.step = 'queue';
    setDirty(true);
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  });

  $$('.qcFixRow').forEach(row => {
    row.addEventListener('click', () => {
      const sid = row.getAttribute('data-sid');
      if (!sid) return;
      const qc = qcState();
      const rf = (qc.rfs || []).find(x => x.sampleId === sid) || null;
      state.queue.focusId = sid;
      if (isMultiPage()) {
        return navTo('task-annotate.html', { taskId: state.activeTaskId, flow: 'annotate', role: 'annotator', preview: '1' });
      }
      setFlow('annotate');
      toast('success', '跳转整改', `已跳转标注执行并定位：${sid}${rf ? ('；整改原因：' + rf.reason) : ''}`);
    });
  });

  $$('.qcRow').forEach(row => {
    row.addEventListener('click', (e) => {
      const chk = e.target && e.target.closest ? e.target.closest('input') : null;
      if (chk) return;
      const sid = row.getAttribute('data-sid');
      if (!sid) return;
      const detail = $(`.qcRowDetail[data-sid="${sid}"]`);
      if (detail) {
        detail.style.display = detail.style.display === 'none' ? '' : 'none';
      }
    });
  });

  $$('[data-open-preview]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sid = btn.getAttribute('data-open-preview');
      openAnnotatePreviewForSampleId(sid);
    });
  });

  $$('.chkReview').forEach(chk => {
    chk.addEventListener('change', () => {
      try { syncActionGuards(); } catch { }
    });
  });

  const next = $('#btnCollabRoundNext');
  if (next) next.addEventListener('click', () => {
    const qc = qcState();
    if (state.taskDraft.collab.round < state.taskDraft.collab.roundsTotal) {
      state.taskDraft.collab.round += 1;
      const reduce = Math.max(1, Math.min(3, Math.ceil(state.taskDraft.collab.queuePending * 0.35)));
      state.taskDraft.collab.queuePending = Math.max(0, state.taskDraft.collab.queuePending - reduce);
      state.taskDraft.collab.queuePassed += reduce;

      const openRf = qc.rfs.filter(x => x.status !== 'closed');
      openRf.slice(0, Math.min(openRf.length, 2)).forEach(r => r.status = 'closed');
      const openArb = qc.arbitrations.filter(x => x.status === 'open');
      openArb.slice(0, Math.min(openArb.length, 1)).forEach(a => a.status = 'closed');

      const m = collabMetrics();
      state.taskDraft.collab.queuePending = m.pending;
      state.taskDraft.collab.queuePassed = m.passed;
      state.taskDraft.collab.queueRejected = m.rejected;
      state.taskDraft.collab.arbitrationPending = m.arbitrationPending;

      setDirty(true);
      toast('success', '已进入', '已进入下一轮验收（原型演示）');
      renderCenterFlow();
      renderRightFlow();
    } else {
      state.taskDraft.collab.queuePassed += state.taskDraft.collab.queuePending;
      state.taskDraft.collab.queuePending = 0;
      setDirty(true);
      toast('success', '验收完成', '已完成全部验收轮次，数据归档入库（原型演示）');
      const t = activeTask();
      if (t) {
        t.status = '已归档';
        t.stats.done = t.stats.total;
        t.stats.passed = Math.max(t.stats.passed, t.stats.done - t.stats.rejected);
        t.draft = JSON.parse(JSON.stringify(state.taskDraft));
      }

      qc.rfs.forEach(r => r.status = 'closed');
      qc.arbitrations.forEach(a => a.status = 'closed');

      state.taskDraft.step = 'search';
      setFlow('data');
    }
  });

  const exp = $('#btnCollabExport');
  if (exp) exp.addEventListener('click', () => toast('success', '已导出', '质检报告已导出（原型演示）'));

  const pause = $('#btnCollabTogglePause');
  if (pause) pause.addEventListener('click', () => {
    state.taskDraft.collab.pauseDispatch = !state.taskDraft.collab.pauseDispatch;
    setDirty(true);
    toast('success', '已更新', state.taskDraft.collab.pauseDispatch ? '已暂停派单（原型演示）' : '已恢复派单（原型演示）');
    renderCenterFlow();
    renderRightFlow();
  });

  const pass = $('#btnReviewPass');
  if (pass) pass.addEventListener('click', () => {
    const checkedEls = $$('.chkReview').filter(x => x.checked);
    const checked = checkedEls.length;
    const ids = checkedEls.map(x => x.getAttribute('data-sid')).filter(Boolean);
    const chk = checkAction('qc_pass', { sampleIds: ids });
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    if (checked) {
      const t = activeTask();
      checkedEls.forEach(el => {
        const sid = el.getAttribute('data-sid');
        applySampleDecision(sid, 'passed', getPrelabelCandidate(sid).label);
      });

      const trapHit = checkedEls.filter(x => x.getAttribute('data-trap') === '1').length;
      if (trapHit) {
        state.taskDraft.collab.trapAccuracy = Math.min(0.99, state.taskDraft.collab.trapAccuracy + 0.01 * trapHit);
      }

      const m = collabMetrics();
      state.taskDraft.collab.queuePending = m.pending;
      state.taskDraft.collab.queuePassed = m.passed;
      state.taskDraft.collab.queueRejected = m.rejected;
      state.taskDraft.collab.arbitrationPending = m.arbitrationPending;

      setDirty(true);
      toast('success', '已通过', `已通过 ${checked} 项（原型演示）`);
      renderCenterFlow();
      renderRightFlow();
    }
  });

  const rej = $('#btnReviewReject');
  if (rej) rej.addEventListener('click', () => {
    const checkedEls = $$('.chkReview').filter(x => x.checked);
    const checked = checkedEls.length;
    const ids = checkedEls.map(x => x.getAttribute('data-sid')).filter(Boolean);
    const chk = checkAction('qc_reject', { sampleIds: ids });
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    if (!checked) {
      toast('error', '未选择样本', '请勾选待质检任务');
      return;
    }

    const body = `
          <div class="field" style="margin:0;">
            <label>打回原因</label>
            <select id="qcRejectReason">
              <option>标签层级不一致</option>
              <option>坐标未闭合/自交</option>
              <option>字段缺失/格式错误</option>
              <option>疑似作弊（异常速度）</option>
            </select>
          </div>
          <div class="field" style="margin-top:10px;">
            <label>备注</label>
            <textarea id="qcRejectNote" rows="3">建议按规范v1.2补齐构件属性字段</textarea>
          </div>
          <div class="muted" style="margin-top:10px;">将生成整改单并流转到“整改复检”。</div>
        `;
    const actions = `
          <button class="btn btnGhost" id="qcRejectCancel" type="button">取消</button>
          <button class="btn btnPrimary" id="qcRejectOk" type="button">确认打回</button>
        `;
    openPlatformModal({ title: '批量打回', desc: `已选 ${checked} 条`, bodyHTML: body, actionsHTML: actions });

    const cancel = $('#qcRejectCancel');
    if (cancel) cancel.addEventListener('click', () => closePlatformModal());
    const ok = $('#qcRejectOk');
    if (ok) ok.addEventListener('click', () => {
      const reason = ($('#qcRejectReason') ? $('#qcRejectReason').value : '标签层级不一致');
      const note = ($('#qcRejectNote') ? $('#qcRejectNote').value : '');
      const qc = qcState();
      const disp = dispatchStore();
      checkedEls.forEach(el => {
        const sid = el.getAttribute('data-sid');
        applySampleDecision(sid, 'rejected', getPrelabelCandidate(sid).label);
        if (!disp[sid]) {
          const owner = (parseUsers(state.taskDraft.production.annotators)[0] || '张三');
          disp[sid] = { assignee: owner, time: Date.now() };
        }
        qc.rfs.push({
          id: `RF-${new Date().toISOString().slice(5, 10).replace('-', '')}-${String(Math.abs(hashCode(sid)) % 100).padStart(2, '0')}`,
          sampleId: sid,
          reason,
          note,
          owner: joinUsers(state.taskDraft.production.annotators),
          status: 'open'
        });
      });

      const m = collabMetrics();
      state.taskDraft.collab.queuePending = m.pending;
      state.taskDraft.collab.queuePassed = m.passed;
      state.taskDraft.collab.queueRejected = m.rejected;
      state.taskDraft.collab.arbitrationPending = m.arbitrationPending;
      setDirty(true);
      closePlatformModal();

      const body2 = `<div class="cardTitle" style="font-size:14px;">已打回</div><div class="cardDesc" style="display:block;">已生成整改单并流转到整改复检。</div>`;
      const actions2 = `<button class="btn btnSecondary" id="qcStay" type="button">留在当前页</button><button class="btn btnPrimary" id="qcGoFixNow" type="button">前往整改复检</button>`;
      openPlatformModal({ title: '流转确认', desc: '', bodyHTML: body2, actionsHTML: actions2 });

      const stay = $('#qcStay');
      if (stay) stay.addEventListener('click', () => closePlatformModal());
      const goFix = $('#qcGoFixNow');
      if (goFix) goFix.addEventListener('click', () => {
        closePlatformModal();
        state.taskDraft.step = 'fix';
        renderLeftFlow();
        renderCenterFlow();
        renderRightFlow();
      });
    });
  });

  const evalBtn = $('#btnQaEvaluate');
  if (evalBtn) evalBtn.addEventListener('click', () => {
    const chk = checkAction('qc_evaluate', {});
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    const sampled = $$('.chkReview').filter(x => x.getAttribute('data-sample') === '1');
    if (!sampled.length) {
      toast('error', '无法判定', '当前列表没有抽检样本');
      return;
    }
    let bad = 0;
    let ok = 0;
    sampled.forEach(el => {
      const sid = el.getAttribute('data-sid');
      const d = decisions()[sid];
      if (d && d.status === 'rejected') bad += 1;
      if (d && (d.status === 'passed' || d.status === 'submitted')) ok += 1;
    });
    const accuracy = sampled.length ? (ok / sampled.length) : 0;
    const thr = Number(state.taskDraft.production.qcPassRate || 0.98);
    if (accuracy < thr) {
      toast('error', '未通过', `抽检准确率 ${(accuracy * 100).toFixed(1)}% < 阈值 ${(thr * 100).toFixed(1)}%，进入整改复检`);
      state.taskDraft.step = 'fix';
    } else {
      toast('success', '已通过', `抽检准确率 ${(accuracy * 100).toFixed(1)}% ≥ 阈值 ${(thr * 100).toFixed(1)}%，进入冻结发布`);
      state.taskDraft.step = 'release';
    }
    setDirty(true);
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  });

  const freeze = $('#btnQaFreeze');
  if (freeze) freeze.addEventListener('click', () => {
    const chk = checkAction('review_freeze', {});
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    const id = hqCreateFromTask();
    toast('success', '已入库', `已入库高质量数据集：${id}`);
    state.dataAssetTab = 'hq';
    state.taskDraft.step = 'search';
    setFlow('data');
  });

  const goHq = $('#btnQaGoHq');
  if (goHq) goHq.addEventListener('click', () => {
    state.dataAssetTab = 'hq';
    setFlow('data');
  });

  const note = $('#btnReviewAnnot');
  if (note) note.addEventListener('click', () => {
    const qc = qcState();
    const sid = state.queue.focusId || ($('.chkReview:checked') ? $('.chkReview:checked').getAttribute('data-sid') : '');
    const text = ($('#reviewNote') ? $('#reviewNote').value : '');
    qc.messages.push({ id: `MSG-${Date.now()}`, text: `旁注（${sid || '未选择样本'}）：${text}`, pinned: false, time: Date.now() });
    setDirty(true);
    toast('success', '已提交', '旁注已提交并关联对象（原型演示）');
  });

  const toArb = $('#btnReviewToArbit');
  if (toArb) toArb.addEventListener('click', () => {
    const qc = qcState();
    const checkedEls = $$('.chkReview').filter(x => x.checked);
    const ids = checkedEls.map(x => x.getAttribute('data-sid')).filter(Boolean);
    const chk = checkAction('review_to_arbit', { sampleIds: ids });
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    const reason = ($('#reviewReason') ? $('#reviewReason').value : '标签层级不一致');
    checkedEls.slice(0, 3).forEach(el => {
      const sid = el.getAttribute('data-sid');
      qc.arbitrations.push({
        id: `CF-${String(Math.abs(hashCode(sid)) % 10000).padStart(4, '0')}`,
        sampleId: sid,
        reason,
        from: `${primaryReviewer()} vs 二审`,
        status: 'open',
        note: ($('#reviewNote') ? $('#reviewNote').value : ''),
        time: Date.now()
      });
    });

    const m = collabMetrics();
    state.taskDraft.collab.arbitrationPending = m.arbitrationPending;
    setDirty(true);
    toast('success', '已提交', '已提交仲裁（原型演示）');
    renderCenterFlow();
    renderRightFlow();
  });

  const aA = $('#btnArbitAcceptA');
  const aB = $('#btnArbitAcceptB');
  const aR = $('#btnArbitRule');
  const dec = () => {
    const chk = checkAction('review_arbit_decide', {});
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }
    const qc = qcState();
    const lastOpen = [...qc.arbitrations].reverse().find(x => x.status === 'open');
    if (lastOpen) lastOpen.status = 'closed';
    const m = collabMetrics();
    state.taskDraft.collab.arbitrationPending = m.arbitrationPending;
    state.taskDraft.collab.trapAccuracy = Math.min(0.99, state.taskDraft.collab.trapAccuracy + 0.01);
    setDirty(true);
    toast('success', '已裁决', '仲裁结果已回写并计入绩效（原型演示）');
    renderCenterFlow();
    renderRightFlow();
  };
  if (aA) aA.addEventListener('click', dec);
  if (aB) aB.addEventListener('click', dec);
  if (aR) aR.addEventListener('click', dec);

  const send = $('#btnMsgSend');
  if (send) send.addEventListener('click', () => {
    const qc = qcState();
    const text = ($('#msgInput') ? $('#msgInput').value : '');
    qc.messages.push({ id: `MSG-${Date.now()}`, text, pinned: false, time: Date.now() });
    setDirty(true);
    toast('success', '已发送', '消息已发送并沉淀到决策记录（原型演示）');
    renderCenterFlow();
    renderRightFlow();
  });

  const link = $('#btnMsgLink');
  if (link) link.addEventListener('click', () => {
    const qc = qcState();
    const sid = state.queue.focusId || '';
    qc.messages.push({ id: `MSG-${Date.now()}`, text: `引用对象：${sid || '未选择样本'}`, pinned: false, time: Date.now() });
    setDirty(true);
    toast('success', '已引用', '已引用当前标注对象（原型演示）');
    renderCenterFlow();
    renderRightFlow();
  });

  const pin = $('#btnMsgPin');
  if (pin) pin.addEventListener('click', () => {
    const qc = qcState();
    const last = qc.messages[qc.messages.length - 1];
    if (last) last.pinned = true;
    setDirty(true);
    toast('success', '已置顶', '决策已置顶（原型演示）');
    renderCenterFlow();
    renderRightFlow();
  });

  const rf = $('#btnMsgCreateRf');
  if (rf) rf.addEventListener('click', () => {
    const qc = qcState();
    const sid = state.queue.focusId || 'IMG-000001';
    qc.rfs.push({
      id: `RF-${new Date().toISOString().slice(5, 10).replace('-', '')}-${String(Math.abs(hashCode(sid)) % 100).padStart(2, '0')}`,
      sampleId: sid,
      reason: '消息沟通生成整改单',
      owner: primaryReviewer(),
      status: 'open',
      time: Date.now()
    });
    setDirty(true);
    toast('success', '已生成', '整改单已生成并派发（原型演示）');
    renderCenterFlow();
    renderRightFlow();
  });
}

// --- Reviewer Workbench (Audit Center) ---

function buildReviewerWorkbenchHTML() {
  const taskId = state.activeReviewTaskId || 'SH-001';
  const task = (state.tasks_reviewer || []).find(x => x.id === taskId) || {
    id: taskId,
    name: '未知任务',
    datasetType: 'general',
    relatedQcTask: '—',
    dataset: '—'
  };

  if (task.status === 'recheck') {
    return buildReviewerRecheckHTML(task);
  }

  const dsTypeLabels = {
    general: '通识数据集',
    industry_general: '行业通识数据集',
    industry_special: '行业专识数据集'
  };
  const dsTypeColors = {
    general: '#3498DB',
    industry_general: '#9B59B6',
    industry_special: '#E67E22'
  };

  const mock = state.reviewer_mock_details || {};
  const complianceItems = mock.compliance?.[task.datasetType] || [];
  const reportData = mock.reports?.[task.datasetType] || {};

  // Top Bar
  const head = `
    <div style="height:60px; background:#1E293B; display:flex; align-items:center; justify-content:space-between; padding:0 20px; color:#fff;">
      <div style="font-size:16px; font-weight:600; display:flex; align-items:center; gap:12px;">
        <span>质检报告审核 · 任务ID: ${task.id}</span>
      </div>
      <div>
        <button class="btn btnGhost" style="color:#fff; border-color:rgba(255,255,255,0.3);" onclick="setFlow('tasks')">返回列表</button>
      </div>
    </div>
    <div style="background:#fff; padding:12px 20px; border-bottom:1px solid #e0e0e0; display:flex; flex-wrap:wrap; gap:20px; font-size:13px; color:#333;">
      <div><strong>任务名称：</strong>${escapeHTML(task.name)}</div>
      <div><strong>关联质检任务：</strong><span style="color:#2F80ED; cursor:pointer; text-decoration:underline;">${escapeHTML(task.relatedQcTask)}</span></div>
      <div><strong>关联数据集：</strong>${escapeHTML(task.dataset)}</div>
      <div><strong>数据集类型：</strong><span style="color:${dsTypeColors[task.datasetType]}; background:${dsTypeColors[task.datasetType]}1a; padding:2px 6px; border-radius:4px;">${dsTypeLabels[task.datasetType] || task.datasetType}</span></div>
      <div style="color:#666; margin-left:auto;"><strong>审核截止时间：</strong>2026/1/1 07:38:20</div>
    </div>
  `;

  // Left: Compliance Check
  const complianceRows = complianceItems.map(item => `
    <div class="complianceItem" style="padding:12px; border-bottom:1px solid #f0f0f0; transition:background 0.2s;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <span style="font-weight:600; color:#333;">${item.id}. ${item.name}</span>
        <span style="font-size:16px; cursor:pointer;" title="查看详情">📄</span>
      </div>
      <div style="font-size:12px; color:#666; line-height:1.6;">
        <div>要求：${item.req}</div>
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>实际：<span style="font-weight:600;">${item.act}</span></div>
          <span class="badge ${item.pass ? 'success' : 'danger'}">${item.pass ? '✅ 通过' : '❌ 不通过'}</span>
        </div>
      </div>
    </div>
  `).join('');

  const complianceResult = complianceItems.every(x => x.pass)
    ? { text: '全部通过', cls: 'success' }
    : { text: '存在异议', cls: 'danger' };

  // Center: Report Details
  let expertSection = '';
  if (task.datasetType === 'industry_special' && reportData.expert) {
    expertSection = `
      <div style="margin-top:20px;">
        <div style="font-weight:600; color:#1E293B; margin-bottom:10px; border-left:3px solid #E67E22; padding-left:8px;">【专家复核意见】</div>
        <div style="background:#fff7ed; padding:12px; border-radius:6px; font-size:13px; color:#333; border:1px solid #ffedd5;">
          <div style="margin-bottom:6px;"><strong>专家：</strong>${reportData.expert.name}</div>
          <div><strong>意见：</strong>${reportData.expert.opinion}</div>
        </div>
      </div>
    `;
  }

  const reportDetails = `
    <div style="padding:20px;">
      <div style="margin-bottom:20px;">
        <div style="font-weight:600; color:#1E293B; margin-bottom:10px; border-left:3px solid #2F80ED; padding-left:8px;">【抽检统计】</div>
        <div style="display:flex; gap:16px; background:#f8fafc; padding:16px; border-radius:6px; justify-content:space-around;">
          <div style="text-align:center;">
            <div style="font-size:24px; font-weight:700; color:#333;">${reportData.total}</div>
            <div style="font-size:12px; color:#666;">抽检样本数</div>
          </div>
          <div style="text-align:center;">
            <div style="font-size:24px; font-weight:700; color:#27AE60;">${reportData.passed}</div>
            <div style="font-size:12px; color:#666;">通过</div>
          </div>
           <div style="text-align:center;">
            <div style="font-size:24px; font-weight:700; color:#E53E3E;">${reportData.rejected}</div>
            <div style="font-size:12px; color:#666;">打回</div>
          </div>
        </div>
      </div>

      <div style="margin-bottom:20px;">
        <div style="font-weight:600; color:#1E293B; margin-bottom:10px; border-left:3px solid #2F80ED; padding-left:8px;">
          【评分明细（基础维度）】 <span style="font-size:12px; font-weight:400; color:#2F80ED; cursor:pointer;">展开全部 ▼</span>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
           <div style="background:#fff; border:1px solid #e0e0e0; padding:12px; border-radius:6px; text-align:center;">
             <div style="font-size:18px; font-weight:600; color:#333;">${reportData.scores?.norm || '-'}分</div>
             <div style="font-size:12px; color:#666;">规范性</div>
           </div>
           <div style="background:#fff; border:1px solid #e0e0e0; padding:12px; border-radius:6px; text-align:center;">
             <div style="font-size:18px; font-weight:600; color:#333;">${reportData.scores?.accuracy || '-'}分</div>
             <div style="font-size:12px; color:#666;">准确性</div>
           </div>
           ${reportData.scores?.consistency ? `
           <div style="background:#fff; border:1px solid #e0e0e0; padding:12px; border-radius:6px; text-align:center;">
             <div style="font-size:18px; font-weight:600; color:#333;">${reportData.scores?.consistency || '-'}分</div>
             <div style="font-size:12px; color:#666;">一致性</div>
           </div>` : ''}
        </div>
      </div>

      <div>
        <div style="font-weight:600; color:#1E293B; margin-bottom:10px; border-left:3px solid #2F80ED; padding-left:8px;">【质检结论】</div>
        <div style="background:#f0fdf4; border:1px solid #bbf7d0; padding:12px; border-radius:6px; color:#15803d; font-size:13px; line-height:1.5;">
          ${reportData.conclusion}
        </div>
      </div>

      ${expertSection}
    </div>
  `;

  // Right: Action Area
  const actionArea = `
    <div style="padding:20px;">
      <div class="card" style="padding:16px;">
        <div class="cardTitle" style="font-size:16px;">审核操作</div>
        <div style="margin-top:16px;">
          <label style="display:flex; align-items:center; gap:8px; margin-bottom:12px; cursor:pointer;">
             <input type="radio" name="reviewDecision" value="pass" checked>
             <span style="font-weight:600;">审核通过</span>
          </label>
          <label style="display:flex; align-items:center; gap:8px; margin-bottom:12px; cursor:pointer;">
             <input type="radio" name="reviewDecision" value="reject">
             <span style="font-weight:600;">打回质检</span>
          </label>
        </div>

        <div id="reviewRejectReasonBox" style="display:none; margin-top:16px;">
           <label style="display:block; font-size:13px; font-weight:600; margin-bottom:6px;">【打回原因】</label>
           <select id="reviewRejectReason" style="width:100%; padding:8px; border:1px solid #94A3B8; border-radius:4px;">
              <option value="">▼ 请选择原因</option>
              <option value="ratio">抽检比例不足</option>
              <option value="standard">评分依据不符</option>
              <option value="role">参与角色不合规</option>
              <option value="quality">质量评级有误</option>
           </select>
        </div>

        <div style="margin-top:20px;">
           <label style="display:block; font-size:13px; font-weight:600; margin-bottom:6px;">【备注】</label>
           <textarea id="reviewComment" placeholder="输入具体异议说明..." style="width:100%; height:80px; padding:8px; border:1px solid #e0e0e0; border-radius:4px; font-size:13px;"></textarea>
        </div>

        <div style="margin-top:24px;">
           <button id="btnReviewSubmit" class="btn btnPrimary" style="width:100%; justify-content:center;">确认提交</button>
        </div>
      </div>
    </div>
  `;

  return `
    <div style="display:flex; flex-direction:column; height:100%; background:#f5f5f5; overflow:hidden;">
      ${head}
      <div style="flex:1; display:flex; overflow:hidden;">
        <!-- Left 30% -->
        <div style="width:30%; min-width:300px; background:#fff; border-right:1px solid #e0e0e0; display:flex; flex-direction:column;">
           <div style="padding:16px; border-bottom:1px solid #f0f0f0; font-weight:700; color:#1E293B;">
             合规性核查
           </div>
           <div style="flex:1; overflow:auto;">
             ${complianceRows}
           </div>
           <div style="padding:16px; border-top:1px solid #f0f0f0; background:#fafafa;">
             <div style="font-size:13px; color:#333;">【合规性结论】：<span class="badge ${complianceResult.cls}">${complianceResult.text}</span></div>
           </div>
        </div>

        <!-- Center 40% -->
        <div style="width:40%; flex:1; overflow:auto; display:flex; flex-direction:column; padding:10px;">
           <div style="background:#fff; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.1); flex:1;">
             <div style="padding:16px; border-bottom:1px solid #f0f0f0; font-weight:700; color:#1E293B;">
               质检报告详情
             </div>
             ${reportDetails}
           </div>
        </div>

        <!-- Right 30% -->
        <div style="width:30%; min-width:300px; background:#fff; border-left:1px solid #e0e0e0; overflow:auto;">
           ${actionArea}
        </div>
      </div>
    </div>
    <style>
      .complianceItem:hover { background: #F1F5F9 !important; }
    </style>
  `;
}

function wireReviewerWorkbench() {
  const taskId = state.activeReviewTaskId || 'SH-001';
  const task = (state.tasks_reviewer || []).find(x => x.id === taskId);
  if (task && task.status === 'recheck') {
    if (typeof wireReviewerRecheck === 'function') wireReviewerRecheck(task);
    return;
  }

  const decisions = $$('input[name="reviewDecision"]');
  const rejectBox = $('#reviewRejectReasonBox');
  const btnSubmit = $('#btnReviewSubmit');
  const rejectSelect = $('#reviewRejectReason');

  // Verify compliance to disable Pass if needed

  decisions.forEach(radio => {
    radio.addEventListener('change', () => {
      if (radio.value === 'reject') {
        if (rejectBox) rejectBox.style.display = 'block';
      } else {
        if (rejectBox) rejectBox.style.display = 'none';
      }
      validateReviewSubmit();
    });
  });

  if (rejectSelect) {
    rejectSelect.addEventListener('change', validateReviewSubmit);
  }

  function validateReviewSubmit() {
    const dec = document.querySelector('input[name="reviewDecision"]:checked')?.value;
    const reason = rejectSelect?.value;

    // Check compliance result from DOM (simple way for prototype)
    const isComplianceFailed = document.body.innerText.includes('❌ 不通过');

    // Rule: If compliance failed, cannot Pass
    const passRadio = document.querySelector('input[name="reviewDecision"][value="pass"]');
    if (isComplianceFailed && passRadio) {
      passRadio.disabled = true;
      if (passRadio.checked) {
        // auto switch to reject if forced
        document.querySelector('input[name="reviewDecision"][value="reject"]').click();
        return; // trigger change again
      }
    }

    if (dec === 'pass') {
      if (btnSubmit) btnSubmit.disabled = isComplianceFailed;
    } else {
      if (btnSubmit) btnSubmit.disabled = !reason;
    }
  }

  if (btnSubmit) {
    btnSubmit.addEventListener('click', () => {
      const btnText = btnSubmit.innerHTML;
      btnSubmit.innerHTML = '提交中...';
      btnSubmit.disabled = true;

      setTimeout(() => {
        toast('success', '操作成功', '审核结果已提交，任务已流转');
        setFlow('tasks');
      }, 1500);
    });
  }

  // Initial check
  validateReviewSubmit();
}

// --- Reviewer Recheck Workbench ---

function buildReviewerRecheckHTML(task) {
  const mock = state.reviewer_mock_details?.recheck?.[task.datasetType] || state.reviewer_mock_details?.recheck?.general;
  if (!mock) return `<div class="p-4">加载整改数据失败</div>`;

  const issues = mock.issues || [];
  const dsTypeLabels = {
    general: '通识数据集',
    industry_general: '行业通识数据集',
    industry_special: '行业专识数据集'
  };
  const dsTypeColors = {
    general: '#3498DB',
    industry_general: '#9B59B6',
    industry_special: '#E67E22'
  };

  // Top Bar
  const head = `
    <div style="height:60px; background:#1E293B; display:flex; align-items:center; justify-content:space-between; padding:0 20px; color:#fff;">
      <div style="font-size:16px; font-weight:600; display:flex; align-items:center; gap:12px;">
        <span>整改复核 · 任务ID: ${task.id}-RE01</span>
      </div>
      <div>
        <button class="btn btnGhost" style="color:#fff; border-color:rgba(255,255,255,0.3);" onclick="setFlow('tasks')">返回列表</button>
      </div>
    </div>
    <div style="background:#fff; padding:12px 20px; border-bottom:1px solid #e0e0e0; display:flex; flex-wrap:wrap; gap:20px; font-size:13px; color:#333;">
      <div><strong>原审核任务：</strong>${escapeHTML(task.name)}</div>
      <div><strong>关联数据集：</strong>${escapeHTML(task.dataset)}</div>
      <div><strong>数据集类型：</strong><span style="color:${dsTypeColors[task.datasetType]}; background:${dsTypeColors[task.datasetType]}1a; padding:2px 6px; border-radius:4px;">${dsTypeLabels[task.datasetType] || task.datasetType}</span></div>
      <div><strong>原异议：</strong><span style="color:#E53E3E; cursor:pointer; text-decoration:underline;" id="viewOriginalIssue">抽检比例不足等${issues.length}项</span></div>
      <div style="color:#666; margin-left:auto;"><strong>复核截止时间：</strong>2026/1/2 10:00:00</div>
    </div>
  `;

  // Left: Issue List
  const issueListHTML = issues.map((item, idx) => `
    <div class="issueCard ${idx === 0 ? 'active' : ''}" data-id="${item.id}"
         style="padding:12px; border:1px solid #f0f0f0; border-radius:6px; margin-bottom:10px; cursor:pointer; background:#fff; transition:all 0.2s;">
      <div style="font-weight:600; color:#333; margin-bottom:6px; font-size:13px;">异议项${item.id}：${item.title}</div>
      <div style="font-size:12px; color:#666; line-height:1.6;">
        <div>原要求：${item.req}</div>
        <div>原实际：${item.act}</div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;">
          <span class="badge ${item.status === 'fixed' ? 'success' : 'warn'}">${item.status === 'fixed' ? '已整改' : '整改中'}</span>
          <span class="checkStatusBadge badge" data-id="${item.id}" style="background:#f1f5f9; color:#94a3b8;">未核查</span>
        </div>
      </div>
    </div>
  `).join('');

  // Right: Action Area
  const actionArea = `
    <div style="padding:20px;">
      <div class="card" style="padding:16px;">
        <div class="cardTitle" style="font-size:16px;">复核结果判定</div>
        <div style="margin-top:16px;">
          <label style="display:flex; align-items:center; gap:8px; margin-bottom:12px; cursor:pointer;">
             <input type="radio" name="recheckDecision" value="pass" checked>
             <span style="font-weight:600;">复核通过</span>
          </label>
          <label style="display:flex; align-items:center; gap:8px; margin-bottom:12px; cursor:pointer;">
             <input type="radio" name="recheckDecision" value="reject">
             <span style="font-weight:600;">二次打回</span>
          </label>
        </div>

        <div id="recheckRejectBox" style="display:none; margin-top:16px;">
           <label style="display:block; font-size:13px; font-weight:600; margin-bottom:6px;">【二次打回原因】</label>
           <select id="recheckRejectReason" style="width:100%; padding:8px; border:1px solid #94A3B8; border-radius:4px;">
              <option value="">▼ 请选择原因</option>
              <option value="incomplete">整改不彻底</option>
              <option value="material">补充材料不足</option>
              <option value="unsolved">异议项未解决</option>
           </select>
           
           <label style="display:block; font-size:13px; font-weight:600; margin-top:12px; margin-bottom:6px;">【整改期限】</label>
           <input type="text" value="1个工作日" style="width:100%; padding:8px; border:1px solid #e0e0e0; border-radius:4px;">
        </div>

        <div style="margin-top:20px;">
           <label style="display:block; font-size:13px; font-weight:600; margin-bottom:6px;">【复核备注】</label>
           <textarea id="recheckComment" placeholder="输入复核结论说明..." style="width:100%; height:80px; padding:8px; border:1px solid #e0e0e0; border-radius:4px; font-size:13px;"></textarea>
        </div>

        <div style="margin-top:24px;">
           <button id="btnRecheckSubmit" class="btn btnPrimary" style="width:100%; justify-content:center;">确认提交</button>
           <div id="submitErrorTip" style="font-size:12px; color:#E53E3E; text-align:center; margin-top:8px; display:none;">请先完成所有异议项核查</div>
        </div>
      </div>
    </div>
  `;

  return `
    <div style="display:flex; flex-direction:column; height:100%; background:#f5f5f5; overflow:hidden;">
      ${head}
      <div style="flex:1; display:flex; overflow:hidden;">
        <!-- Left 25% -->
        <div style="width:25%; min-width:260px; background:#fff; border-right:1px solid #e0e0e0; display:flex; flex-direction:column;">
           <div style="padding:16px; border-bottom:1px solid #f0f0f0; display:flex; justify-content:space-between; align-items:center;">
             <span style="font-weight:700; color:#1E293B;">待复核异议项</span>
             <span class="badge">${issues.length}项</span>
           </div>
           <div class="issueListContainer" style="flex:1; overflow:auto; padding:12px;">
             ${issueListHTML}
           </div>
           <div style="padding:16px; border-top:1px solid #f0f0f0; background:#fafafa;">
             <div style="font-size:13px; color:#333;">【复核进度】：<span id="recheckProgress">0/${issues.length}</span> 项已核查</div>
           </div>
        </div>

        <!-- Center 50% -->
        <div style="width:50%; flex:1; overflow:auto; display:flex; flex-direction:column; padding:16px; background:#f1f5f9;">
           <div id="recheckDiffArea" style="background:#fff; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.1); flex:1; padding:20px; display:flex; flex-direction:column;">
              <!-- Diff content loaded by JS -->
           </div>
        </div>

        <!-- Right 25% -->
        <div style="width:25%; min-width:260px; background:#fff; border-left:1px solid #e0e0e0; overflow:auto;">
           ${actionArea}
        </div>
      </div>
    </div>
    <style>
      .issueCard.active { background: #EBF8FF !important; border-color: #3498DB !important; }
      .issueCard:hover { background: #F8FAFC; border-color: #d1d5db; }
      .btn:disabled { opacity: 0.6; cursor: not-allowed; }
    </style>
  `;
}

function wireReviewerRecheck(task) {
  const mock = state.reviewer_mock_details?.recheck?.[task.datasetType] || state.reviewer_mock_details?.recheck?.general;
  const issues = mock.issues || [];
  const diffs = mock.diffs || {};
  let activeIssueId = issues[0]?.id;
  const checkedIssues = new Set(); // Store verified issue IDs

  const issueCards = $$('.issueCard');
  const diffArea = $('#recheckDiffArea');
  const progressText = $('#recheckProgress');
  const btnSubmit = $('#btnRecheckSubmit');
  const errTip = $('#submitErrorTip');
  const rejectBox = $('#recheckRejectBox');
  const decisions = $$('input[name="recheckDecision"]');
  const rejectSelect = $('#recheckRejectReason');

  function renderDiff(id) {
    const data = diffs[id];
    const issue = issues.find(x => x.id === id);
    if (!data) {
      diffArea.innerHTML = '<div class="muted">暂无对比数据</div>'; // Skeleton placeholder could go here
      return;
    }

    const isExpert = !!data.after.expertConfirm;

    diffArea.innerHTML = `
        <div style="border-bottom:1px solid #eee; padding-bottom:12px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center;">
           <div style="font-size:16px; font-weight:700; color:#1E293B;">异议项${id}：${escapeHTML(issue.title)} · 整改对比</div>
           ${!checkedIssues.has(id) ?
        `<button class="btn btnPrimary btnMarkChecked" data-id="${id}" style="padding:4px 12px; font-size:12px;">✅ 标记已核查</button>` :
        `<span class="badge success" style="font-size:13px;">✅ 已核查</span>`
      }
        </div>

        <div style="flex:1; display:flex; flex-direction:column; gap:20px; overflow:auto;">
           <!-- Before -->
           <div style="border:1px solid #FED7D7; background:#FFF5F5; border-radius:6px; padding:12px;">
              <div style="font-weight:600; color:#C53030; margin-bottom:8px;">【整改前状态】</div>
              <div style="font-size:13px; color:#333; line-height:1.6;">
                 <div>${data.before.desc}</div>
                 <div class="muted">质检记录：${data.before.record}</div>
              </div>
           </div>

           <!-- After -->
           <div style="border:1px solid #48BB78; background:#F0FFF4; border-radius:6px; padding:12px;">
              <div style="font-weight:600; color:#2F855A; margin-bottom:8px;">【整改后状态】</div>
              <div style="font-size:13px; color:#333; line-height:1.6;">
                 <div>${data.after.desc}</div>
                 ${data.after.samples ? `<div>补充样本：<span class="mono">${data.after.samples.join(', ')}</span></div>` : ''}
                 <div>补充质检记录：${data.after.record}</div>
              </div>
           </div>
           
           <!-- Proof -->
           <div style="border:1px solid #e0e0e0; background:#f9f9f9; border-radius:6px; padding:12px;">
              <div style="font-weight:600; color:#333; margin-bottom:8px;">【整改证明材料】</div>
              <div style="display:flex; gap:10px;">
                 <button class="btn btnSecondary" onclick="toast('info','查看明细','弹窗加载补充样本明细...')">📄 查看补充抽检明细</button>
                 ${data.after.file ? `<button class="btn btnSecondary" onclick="toast('info','预览附件','打开标准文档预览...')">📎 查看评分依据附件</button>` : ''}
              </div>
           </div>

           ${isExpert ? `
           <div style="margin-top:auto; padding:12px; border:1px solid #E67E22; background:#FFFAF0; border-radius:6px;">
              <div style="font-weight:600; color:#E67E22; margin-bottom:6px;">🕵️‍♂️ 专家二次复核意见</div>
              <div style="font-size:13px;">同意整改结果。签字：<span style="font-family:cursive;">王教授</span></div>
              <label style="display:flex; align-items:center; gap:6px; margin-top:8px; cursor:pointer;">
                 <input type="checkbox" id="expertConfirmCheck"> <span style="font-size:12px;">我已确认专家复核意见</span>
              </label>
           </div>` : ''}
        </div>
     `;

    const btnMark = diffArea.querySelector('.btnMarkChecked');
    if (btnMark) {
      btnMark.addEventListener('click', () => {
        checkedIssues.add(id);
        // Update Badge
        const badge = document.querySelector(`.checkStatusBadge[data-id="${id}"]`);
        if (badge) {
          badge.className = 'checkStatusBadge badge success';
          badge.innerText = '已核查';
          badge.style.background = '#d1fae5';
          badge.style.color = '#065f46';
        }
        // Re-render to show state change
        renderDiff(activeIssueId);
        updateProgress();
        validateSubmit();
      });
    }
  }

  function updateProgress() {
    progressText.innerText = `${checkedIssues.size}/${issues.length}`;
  }

  function validateSubmit() {
    const dec = document.querySelector('input[name="recheckDecision"]:checked')?.value;
    const reason = rejectSelect?.value;
    const allChecked = checkedIssues.size === issues.length;

    // Check expert confirm if needed
    const expertChecks = $$('#expertConfirmCheck');
    const expertConfirmed = expertChecks.length === 0 || expertChecks.every(c => c.checked);

    let valid = true;
    let tip = '';

    if (!allChecked && dec === 'pass') {
      valid = false;
      tip = '请先完成所有异议项核查';
    }

    if (dec === 'pass' && !expertConfirmed) {
      valid = false;
      tip = '请确认专家复核意见';
    }

    if (dec === 'reject' && !reason) {
      valid = false;
      tip = '请选择二次打回原因';
    }

    btnSubmit.disabled = !valid;
    errTip.style.display = valid ? 'none' : 'block';
    if (!valid && tip) errTip.innerText = tip;
  }

  // Bind Issue List Click
  issueCards.forEach(card => {
    card.addEventListener('click', () => {
      issueCards.forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      activeIssueId = Number(card.getAttribute('data-id'));
      renderDiff(activeIssueId);
    });
  });

  // Bind Decisions
  decisions.forEach(radio => {
    radio.addEventListener('change', () => {
      rejectBox.style.display = (radio.value === 'reject') ? 'block' : 'none';
      validateSubmit();
    });
  });

  if (rejectSelect) rejectSelect.addEventListener('change', validateSubmit);

  // Use event delegation for dynamic expert checkbox
  diffArea.addEventListener('change', (e) => {
    if (e.target.id === 'expertConfirmCheck') validateSubmit();
  });

  // Top Bar interaction
  const viewOrig = $('#viewOriginalIssue');
  if (viewOrig) {
    viewOrig.addEventListener('click', () => {
      const body = `
         <div class="kv">
           <div class="k">审核人</div><div class="v">张三</div>
           <div class="k">打回时间</div><div class="v">2025/12/30 14:00</div>
           <div class="k">主要原因</div><div class="v"><span class="badge danger">抽检比例不足</span></div>
         </div>
         <div style="margin-top:12px; padding:10px; background:#f9f9f9; border-radius:4px;">
           <div style="font-weight:600; margin-bottom:4px;">备注说明：</div>
           <div style="font-size:13px; color:#666;">通识数据集要求抽检比例至少10%，当前仅8%，请补充抽检样本。</div>
         </div>
       `;
      openPlatformModal({ title: '原异议记录', bodyHTML: body });
    });
  }

  if (btnSubmit) {
    btnSubmit.addEventListener('click', () => {
      const val = document.querySelector('input[name="recheckDecision"]:checked')?.value;
      const btnText = btnSubmit.innerHTML;
      btnSubmit.innerHTML = '提交中...';
      btnSubmit.disabled = true;

      setTimeout(() => {
        toast('success', val === 'pass' ? '复核通过' : '已二次打回', '任务状态已更新');
        setFlow('tasks');
      }, 1500);
    });
  }

  // Initial Render
  renderDiff(activeIssueId);
  validateSubmit();
}

