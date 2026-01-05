function buildHQExternalHTML() {
  ensureHQStore();
  const q = String(state.hqExternalQuery || '').trim().toLowerCase();
  const datasets = (state.hqStore?.datasets || []).filter(d => {
    const open = (d && d.externalOpen !== false);
    const ok = String(d?.status || '') === '可用';
    if (!open || !ok) return false;
    if (!q) return true;
    const hay = `${d.dataset || ''} ${d.standardName || ''} ${d.version || ''}`.toLowerCase();
    return hay.includes(q);
  });

  const meId = String(state.currentUser?.id || '');
  const myReqs = (state.hqStore?.requests || []).filter(r => String(r?.requesterId || '') === meId);

  const statusText = (st) => (st === 'approved') ? '审批通过' : (st === 'rejected') ? '已驳回' : '待审批';
  const statusCls = (st) => (st === 'approved') ? 'success' : (st === 'rejected') ? 'danger' : 'warn';

  const rows1 = datasets.map(d => `
        <tr>
          <td><strong>${escapeHTML(d.dataset || '—')}</strong></td>
          <td>${escapeHTML(d.standardName || '—')}</td>
          <td><span class="badge">${escapeHTML(d.version || '—')}</span></td>
          <td class="mono">${new Date(d.createdAt || Date.now()).toLocaleDateString()}</td>
          <td><span class="badge success">可用</span></td>
          <td style="text-align:right;"><button class="miniBtn" data-hqext-act="apply" data-id="${escapeHTML(d.id)}" type="button">申请使用</button></td>
        </tr>
      `).join('') || `<tr><td colspan="6" class="muted">暂无可用高质量数据集</td></tr>`;

  const rows2 = myReqs.map(r => {
    const it = (state.hqStore?.datasets || []).find(x => x.id === r.hqId);
    const canUse = r.status === 'approved';
    const op = canUse ? `<button class=\"miniBtn\" data-hqext-act=\"use\" data-id=\"${escapeHTML(r.id)}\" type=\"button\">${r.mode === 'api' ? '获取API' : '下载'}</button>` : '';
    return `
          <tr>
            <td class="mono">${escapeHTML(r.id || '')}</td>
            <td>${escapeHTML(it?.dataset || r.hqId || '—')}</td>
            <td><span class="badge">${r.mode === 'api' ? 'API' : '下载'}</span></td>
            <td><span class="badge ${statusCls(r.status)}">${escapeHTML(statusText(r.status))}</span></td>
            <td style="text-align:right;">${op}</td>
          </tr>
        `;
  }).join('') || `<tr><td colspan="5" class="muted">暂无申请记录</td></tr>`;

  return `
        <div class="pageGrid">
          <div class="card">
            <div class="cardHead">
              <div>
                <div class="cardTitle">高质量数据集资源库</div>
                <div class="cardDesc">外部用户专属入口：检索可用高质量数据集并发起下载/API申请。</div>
              </div>
            </div>
            <div class="row" style="margin-top:10px;">
              <div class="field" style="margin:0; flex:1;">
                <label>搜索</label>
                <input id="hqExtSearch" placeholder="按数据集名称/标准搜索" value="${escapeHTML(state.hqExternalQuery || '')}" />
              </div>
            </div>
            <div style="margin-top:12px;">
              <div class="cardTitle" style="font-size:14px;">数据集列表（仅显示可用且对外开放）</div>
              <table class="table" style="margin-top:10px;" id="hqExtTable">
                <thead><tr><th>数据集名称</th><th>标准</th><th>版本</th><th>入库时间</th><th>状态</th><th></th></tr></thead>
                <tbody>${rows1}</tbody>
              </table>
            </div>
            <div style="margin-top:14px;">
              <div class="cardTitle" style="font-size:14px;">我的申请</div>
              <table class="table" style="margin-top:10px;" id="hqExtMyTable">
                <thead><tr><th>申请ID</th><th>数据集</th><th>申请模式</th><th>状态</th><th></th></tr></thead>
                <tbody>${rows2}</tbody>
              </table>
            </div>
          </div>
        </div>
      `;
}

function wireHQExternalPage() {
  ensureHQStore();
  const s = $('#hqExtSearch');
  if (s) s.addEventListener('input', () => {
    state.hqExternalQuery = s.value;
    renderCenterFlow();
    renderRightFlow();
  });

  const openApply = (hqId) => {
    const it = (state.hqStore?.datasets || []).find(x => x.id === hqId);
    if (!it) { toast('error', '无法申请', '未找到数据集'); return; }
    const body = `
          <div class="kv">
            <div class="k">数据集</div><div class="v"><span class="badge primary">${escapeHTML(it.dataset || '—')}</span> <span class="badge">${escapeHTML(it.version || '—')}</span></div>
            <div class="k">标准</div><div class="v">${escapeHTML(it.standardName || '—')}</div>
          </div>
          <div class="field" style="margin-top:10px;">
            <label>申请用途</label>
            <textarea id="hqExtReason">用于模型训练/评测</textarea>
          </div>
          <div class="field" style="margin-top:10px;">
            <label>申请模式</label>
            <select id="hqExtMode"><option value="download">下载</option><option value="api">API</option></select>
          </div>
        `;
    const actions = `
          <button class="btn btnPrimary" id="hqExtSubmit" type="button">提交申请</button>
          <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
        `;
    openPlatformModal({ title: '申请使用', desc: '填写用途并选择下载/API模式，提交后进入审批', bodyHTML: body, actionsHTML: actions });
    const btn = $('#hqExtSubmit');
    if (btn) btn.addEventListener('click', () => {
      const reason = String($('#hqExtReason')?.value || '').trim();
      const mode = String($('#hqExtMode')?.value || 'download');
      const id = `REQ-${String(Date.now()).slice(-6)}`;
      const requesterId = String(state.currentUser?.id || '');
      const requesterName = String(state.currentUser?.name || '外部用户');
      state.hqStore.requests.unshift({ id, hqId, mode, reason, days: 7, status: 'pending', createdAt: Date.now(), requesterId, requesterName, token: '' });
      if (!Array.isArray(it.logs)) it.logs = [];
      it.logs.push({ time: Date.now(), action: 'request', note: `外部用户申请${mode === 'api' ? 'API' : '下载'}`, version: it.version, reqId: id });
      closePlatformModal();
      toast('success', '已提交', '申请已提交，等待管理员审批');
      renderCenterFlow();
      renderRightFlow();
    });
  };

  const openUse = (reqId) => {
    const r = (state.hqStore?.requests || []).find(x => x.id === reqId);
    if (!r) { toast('error', '无法打开', '未找到申请'); return; }
    if (r.status !== 'approved') { toast('error', '不可用', '当前申请尚未通过审批'); return; }
    const it = (state.hqStore?.datasets || []).find(x => x.id === r.hqId);
    const body = (r.mode === 'api') ? `
          <div class="kv">
            <div class="k">数据集</div><div class="v"><span class="badge primary">${escapeHTML(it?.dataset || '—')}</span></div>
            <div class="k">API Token</div><div class="v"><span class="mono">${escapeHTML(r.token || 'tok_demo')}</span></div>
          </div>
          <div class="muted" style="margin-top:10px;">原型演示：复制 Token 后可调用 API。</div>
        ` : `
          <div class="kv">
            <div class="k">数据集</div><div class="v"><span class="badge primary">${escapeHTML(it?.dataset || '—')}</span></div>
            <div class="k">下载链接</div><div class="v"><span class="mono">${escapeHTML(r.token || 'dl_demo')}</span></div>
          </div>
          <div class="muted" style="margin-top:10px;">原型演示：点击下载将模拟下载动作。</div>
        `;
    const actions = (r.mode === 'api') ? `
          <button class="btn btnPrimary" id="btnClosePlatform" type="button">关闭</button>
        ` : `
          <button class="btn btnPrimary" id="hqExtDownload" type="button">下载</button>
          <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
        `;
    openPlatformModal({ title: r.mode === 'api' ? '获取API' : '下载数据集', desc: '审批通过后可使用', bodyHTML: body, actionsHTML: actions });
    const dl = $('#hqExtDownload');
    if (dl) dl.addEventListener('click', () => {
      toast('success', '开始下载', '已触发下载（原型演示）');
      closePlatformModal();
    });
  };

  const t1 = $('#hqExtTable');
  if (t1) t1.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-hqext-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-hqext-act');
    const id = btn.getAttribute('data-id');
    if (act === 'apply') return openApply(id);
  });
  const t2 = $('#hqExtMyTable');
  if (t2) t2.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-hqext-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-hqext-act');
    const id = btn.getAttribute('data-id');
    if (act === 'use') return openUse(id);
  });
}

function ensureHQStore() {
  if (!state.hqStore) state.hqStore = { datasets: [], requests: [] };
  if (!Array.isArray(state.hqStore.datasets)) state.hqStore.datasets = [];
  if (!Array.isArray(state.hqStore.requests)) state.hqStore.requests = [];

  // normalize for backward compatibility
  (state.hqStore.datasets || []).forEach(d => {
    if (!d) return;
    if (d.externalOpen === undefined) d.externalOpen = true;
  });
  (state.hqStore.requests || []).forEach(r => {
    if (!r) return;
    if (!r.requesterId) r.requesterId = 'u_ext_a';
    if (!r.requesterName) r.requesterName = '外部用户A';
    if (!r.status) r.status = 'pending';
  });
}

function seedMockHQExternalIfNeeded() {
  try {
    const p = String(location.pathname || '').toLowerCase();
    if (!p.endsWith('hq-external.html')) return;
  } catch { return; }
  ensureHQStore();
  if ((state.hqStore.datasets || []).length) return;
  const now = Date.now();
  state.hqStore.datasets.unshift(
    { id: 'HQ-MOCK-001', dataset: '结构图纸数据集 v1', version: 'v3', taskId: 'T-1001', taskName: '结构构件标注任务', annoType: '分类', createdAt: now - 1000 * 60 * 40, approved: true, status: '可用', externalOpen: true, standardName: '图纸构件标注规范', versions: [{ version: 'v3', time: now - 1000 * 60 * 40, note: '入库' }], logs: [{ time: now - 1000 * 60 * 40, action: 'create', note: '入库高质量数据集', version: 'v3' }] },
    { id: 'HQ-MOCK-002', dataset: '安全巡检视频库 v1', version: 'v2', taskId: 'T-1002', taskName: '安全巡检隐患识别', annoType: '分类', createdAt: now - 1000 * 60 * 90, approved: true, status: '可用', externalOpen: true, standardName: '安全巡检标注规范', versions: [{ version: 'v2', time: now - 1000 * 60 * 90, note: '入库' }], logs: [{ time: now - 1000 * 60 * 90, action: 'create', note: '入库高质量数据集', version: 'v2' }] }
  );
}

function hqCreateFromTask() {
  ensureHQStore();
  const t = activeTask();
  const ds = String(t?.draft?.dataset || state.taskDraft.dataset || '未命名数据集');
  const ver = 'v' + String(2 + (Math.abs(hashCode(t?.id || 't')) % 3));
  const id = `HQ-${String(Date.now()).slice(-6)}`;
  const std = getStandardByDraftSpec(state.taskDraft.spec);
  const verObj = getStandardVersion(std, state.taskDraft.spec?.version);
  state.hqStore.datasets.unshift({
    id,
    dataset: ds,
    version: ver,
    taskId: t?.id || '-',
    taskName: t?.name || '',
    annoType: taskAnnoType(t) || (t?.annotationType || '—'),
    createdAt: Date.now(),
    approved: true,
    status: '可用',
    externalOpen: true,
    standardName: state.taskDraft.spec?.name || '',
    versions: [{ version: ver, time: Date.now(), note: '入库' }],
    logs: [{ time: Date.now(), action: 'create', note: '入库高质量数据集', version: ver, standard: verObj?.version || state.taskDraft.spec?.version || '' }]
  });
  return id;
}

function hqSetRequestStatus(reqId, status, note) {
  ensureHQStore();
  const req = state.hqStore.requests.find(x => x.id === reqId);
  if (!req) return false;
  const item = state.hqStore.datasets.find(x => x.id === req.hqId);
  const n = String(note || '').trim();
  if (status === 'approved') {
    req.status = 'approved';
    req.token = req.token || ((req.mode === 'api') ? `tok_${String(Date.now()).slice(-6)}` : `dl_${String(Date.now()).slice(-6)}`);
    req.approvedAt = Date.now();
    req.approveNote = n || '通过';
    if (item) {
      if (!Array.isArray(item.logs)) item.logs = [];
      item.logs.push({ time: Date.now(), action: 'approve', note: req.approveNote ? `审批通过：${req.approveNote}` : '审批通过', version: item.version, reqId: req.id });
    }
    return true;
  }
  if (status === 'rejected') {
    req.status = 'rejected';
    req.token = '';
    req.rejectedAt = Date.now();
    req.approveNote = n || '驳回';
    if (item) {
      if (!Array.isArray(item.logs)) item.logs = [];
      item.logs.push({ time: Date.now(), action: 'reject', note: req.approveNote ? `审批驳回：${req.approveNote}` : '审批驳回', version: item.version, reqId: req.id });
    }
    return true;
  }
  return false;
}

function openHQRejectReasonModal(reqId) {
  ensureHQStore();
  if (!isRoleAllowed('hq_approve')) { toast('error', '无权限', '仅审核员/管理员可审批'); return; }
  const req = state.hqStore.requests.find(x => x.id === reqId);
  if (!req) { toast('error', '无法打开', '未找到申请'); return; }
  const item = state.hqStore.datasets.find(x => x.id === req.hqId);
  const body = `
        <div class="kv">
          <div class="k">申请</div><div class="v"><span class="mono">${escapeHTML(req.id)}</span> <span class="badge">${req.mode === 'api' ? 'API' : '下载'}</span></div>
          <div class="k">申请人</div><div class="v">${escapeHTML(req.requesterName || '—')}</div>
          <div class="k">数据集</div><div class="v"><span class="badge primary">${escapeHTML(item?.dataset || req.hqId || '—')}</span></div>
        </div>
        <div class="field" style="margin-top:10px;">
          <label>驳回原因</label>
          <textarea id="hqRejectNote">资料不足，建议补充用途与范围说明</textarea>
        </div>
      `;
  const actions = `
        <button class="btn btnDanger" id="btnHqRejectOk" type="button">确认驳回</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
      `;
  openPlatformModal({ title: '驳回申请', desc: '填写原因并驳回，外部用户端会同步状态', bodyHTML: body, actionsHTML: actions });
  const ok = $('#btnHqRejectOk');
  if (ok) ok.addEventListener('click', () => {
    const note = String($('#hqRejectNote')?.value || '').trim();
    hqSetRequestStatus(reqId, 'rejected', note);
    closePlatformModal();
    toast('success', '已驳回', '申请已驳回并同步到外部端');
    renderCenterFlow();
    renderRightFlow();
  });
}

function openHQVersionModal(hqId) {
  ensureHQStore();
  const item = state.hqStore.datasets.find(x => x.id === hqId);
  if (!item) { toast('error', '无法打开', '未找到高质量数据集'); return; }
  if (!Array.isArray(item.versions)) item.versions = [{ version: item.version || 'v1', time: item.createdAt || Date.now(), note: '入库' }];
  if (!Array.isArray(item.logs)) item.logs = [];
  const body = `
        <div class="kv">
          <div class="k">HQ</div><div class="v"><span class="mono">${escapeHTML(item.id)}</span> <span class="badge">${escapeHTML(item.dataset)}</span></div>
          <div class="k">当前版本</div><div class="v"><span class="badge primary">${escapeHTML(item.version || '—')}</span></div>
        </div>
        <div style="margin-top:12px;" class="cardTitle" style="font-size:14px;">版本列表</div>
        <table class="table" style="margin-top:10px;" id="hqVerTable">
          <thead><tr><th>时间</th><th>版本</th><th>说明</th><th></th></tr></thead>
          <tbody>
            ${(item.versions || []).slice().reverse().map(v => `
              <tr>
                <td class="mono">${new Date(v.time || Date.now()).toLocaleString()}</td>
                <td><span class="badge">${escapeHTML(v.version || '')}</span></td>
                <td>${escapeHTML(v.note || '')}</td>
                <td style="text-align:right;">${String(v.version || '') !== String(item.version || '') ? `<button class="miniBtn" data-ver="${escapeHTML(v.version || '')}" type="button">回滚</button>` : ''}</td>
              </tr>
            `).join('') || `<tr><td colspan="4" class="muted">暂无版本</td></tr>`}
          </tbody>
        </table>
        <div style="margin-top:12px;" class="cardTitle" style="font-size:14px;">修改日志</div>
        <table class="table" style="margin-top:10px;">
          <thead><tr><th>时间</th><th>动作</th><th>说明</th></tr></thead>
          <tbody>
            ${(item.logs || []).slice().reverse().slice(0, 10).map(l => `<tr><td class="mono">${new Date(l.time || Date.now()).toLocaleString()}</td><td><span class="badge">${escapeHTML(l.action || '')}</span></td><td>${escapeHTML(l.note || '')}</td></tr>`).join('') || `<tr><td colspan="3" class="muted">暂无日志</td></tr>`}
          </tbody>
        </table>
      `;
  openPlatformModal({ title: '高质量数据集 · 版本与回滚', desc: '原型演示：版本列表与修改日志', bodyHTML: body });
  const tbl = $('#hqVerTable');
  if (tbl) tbl.onclick = (e) => {
    const btn = e.target.closest('button[data-ver]');
    if (!btn) return;
    const v = btn.getAttribute('data-ver');
    if (!v) return;
    if (!Array.isArray(item.versions)) item.versions = [{ version: item.version || 'v1', time: item.createdAt || Date.now(), note: '入库' }];
    if (!Array.isArray(item.logs)) item.logs = [];
    const i = (item.versions || []).findIndex(x => String(x.version || '') === String(v));
    if (i >= 0) {
      item.versions = item.versions.slice(0, i + 1);
    }
    item.version = v;
    item.logs.push({ time: Date.now(), action: 'rollback', note: `回滚到 ${v}`, version: v });
    $('#platformMask').style.display = 'none';
    toast('success', '已回滚', `已回滚到 ${v}`);
    renderCenterFlow();
    renderRightFlow();
  };
}

function openHQRequestModal(hqId, mode) {
  ensureHQStore();
  const item = state.hqStore.datasets.find(x => x.id === hqId);
  if (!item) { toast('error', '无法申请', '未找到高质量数据集'); return; }
  const body = `
        <div class="kv">
          <div class="k">数据集</div><div class="v"><span class="badge primary">${escapeHTML(item.dataset)}</span> <span class="badge">${escapeHTML(item.version)}</span></div>
          <div class="k">方式</div><div class="v"><span class="badge">${mode === 'api' ? 'API调用' : '下载'}</span></div>
        </div>
        <div class="field" style="margin-top:10px;">
          <label>用途说明</label>
          <textarea id="hqReqReason">用于模型训练/评测</textarea>
        </div>
        <div class="row">
          <div class="field" style="margin:0;">
            <label>有效期（天）</label>
            <input id="hqReqDays" value="7" />
          </div>
          <div class="field" style="margin:0;">
            <label>脱敏/水印</label>
            <select id="hqReqSec"><option>开启</option><option>关闭</option></select>
          </div>
        </div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnHqReqSubmit" type="button">提交申请</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
      `;
  openPlatformModal({ title: '高质量数据集 · 申请权限', desc: '申请下载/API权限并进入审批', bodyHTML: body, actionsHTML: actions });
  const btn = $('#btnHqReqSubmit');
  if (btn) btn.onclick = () => {
    const reason = String($('#hqReqReason')?.value || '').trim();
    const days = Math.max(1, Number($('#hqReqDays')?.value || 7));
    const id = `REQ-${String(Date.now()).slice(-6)}`;
    const requesterId = String(state.currentUser?.id || '');
    const requesterName = String(state.currentUser?.name || roleLabel(state.currentUser?.role));
    state.hqStore.requests.unshift({ id, hqId, mode, reason, days, status: 'pending', createdAt: Date.now(), approver: primaryReviewer(), token: '', requesterId, requesterName });
    if (!Array.isArray(item.logs)) item.logs = [];
    item.logs.push({ time: Date.now(), action: 'request', note: `提交${mode === 'api' ? 'API' : '下载'}申请`, version: item.version, reqId: id });
    $('#platformMask').style.display = 'none';
    toast('success', '已提交', '申请已提交，等待审批');
    renderCenterFlow();
    renderRightFlow();
  };
}

function openHQApproveModal(reqId) {
  ensureHQStore();
  if (!isRoleAllowed('hq_approve')) { toast('error', '无权限', '仅审核员/管理员可审批'); return; }
  const req = state.hqStore.requests.find(x => x.id === reqId);
  if (!req) { toast('error', '无法打开', '未找到申请'); return; }
  const item = state.hqStore.datasets.find(x => x.id === req.hqId);
  const body = `
        <div class="kv">
          <div class="k">申请</div><div class="v"><span class="mono">${escapeHTML(req.id)}</span> <span class="badge">${req.mode === 'api' ? 'API' : '下载'}</span> <span class="badge warn">${req.status}</span></div>
          <div class="k">申请人</div><div class="v">${escapeHTML(req.requesterName || '—')}</div>
          <div class="k">数据集</div><div class="v"><span class="badge primary">${escapeHTML(item?.dataset || '-')}</span> <span class="badge">${escapeHTML(item?.version || '-')}</span></div>
          <div class="k">用途</div><div class="v">${escapeHTML(req.reason || '')}</div>
          <div class="k">有效期</div><div class="v"><span class="badge">${req.days}天</span></div>
        </div>
        <div class="field" style="margin-top:10px;"><label>审批备注</label><input id="hqApvNote" value="通过" /></div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnHqApprove" type="button">通过</button>
        <button class="btn btnDanger" id="btnHqReject" type="button">拒绝</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;
  openPlatformModal({ title: '高质量数据集 · 审批', desc: '通过后生成下载链接或API Token，并记录审计', bodyHTML: body, actionsHTML: actions });
  const ok = $('#btnHqApprove');
  const no = $('#btnHqReject');
  if (ok) ok.onclick = () => {
    const note = String($('#hqApvNote')?.value || '').trim();
    hqSetRequestStatus(req.id, 'approved', note);
    $('#platformMask').style.display = 'none';
    toast('success', '已通过', req.mode === 'api' ? '已生成API Token' : '已生成下载链接');
    renderCenterFlow();
    renderRightFlow();
  };
  if (no) no.onclick = () => {
    const note = String($('#hqApvNote')?.value || '').trim();
    hqSetRequestStatus(req.id, 'rejected', note);
    $('#platformMask').style.display = 'none';
    toast('success', '已拒绝', '申请已拒绝');
    renderCenterFlow();
    renderRightFlow();
  };
}

