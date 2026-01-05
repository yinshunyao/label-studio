window.openPlatformModal = function (opts) {
  const defaults = {
    title: '提示',
    desc: '',
    bodyHTML: '',
    actionsHTML: '<button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>',
    width: '600px'
  };
  const o = { ...defaults, ...opts };

  const mask = document.getElementById('platformMask');
  if (!mask) return;

  const modal = mask.querySelector('.modal');
  if (modal) {
    modal.style.width = `min(${o.width}, 94vw)`;
  }

  const t = document.getElementById('platformTitle');
  if (t) t.innerText = o.title;

  const d = document.getElementById('platformDesc');
  if (d) {
    d.innerText = o.desc;
    d.style.display = o.desc ? 'block' : 'none';
  }

  const b = document.getElementById('platformBody');
  if (b) b.innerHTML = o.bodyHTML;

  const a = document.getElementById('platformActions');
  if (a) {
    a.innerHTML = o.actionsHTML || defaults.actionsHTML;
  }

  mask.style.display = 'flex';

  // Re-bind close buttons
  const topClose = document.getElementById('btnClosePlatformTop');
  if (topClose) topClose.onclick = () => mask.style.display = 'none';

  setTimeout(() => {
    const btnClose = document.getElementById('btnClosePlatform');
    if (btnClose) btnClose.onclick = () => mask.style.display = 'none';
  }, 0);
};

function openRoleUserPickerModal(opts) {
  const o = opts || {};
  const title = String(o.title || '选择成员');
  const role = String(o.role || 'annotator');
  const picked = new Set(Array.isArray(o.selected) ? o.selected : []);
  const all = Array.from(new Set([...(usersByRole(role) || []), ...Array.from(picked)]));

  const renderList = (q) => {
    const qq = String(q || '').trim().toLowerCase();
    const list = all.filter(n => !qq || String(n).toLowerCase().includes(qq));
    const html = list.map(n => {
      const on = picked.has(n);
      return `
            <label style="display:flex; gap:10px; align-items:center; padding:8px 0; border-bottom:1px solid var(--line);">
              <input type="checkbox" data-n="${escapeHTML(n)}" ${on ? 'checked' : ''} />
              <span>${escapeHTML(n)}</span>
              <span class="muted" style="margin-left:auto; font-size:12px;">${roleLabel(role)}</span>
            </label>
          `;
    }).join('') || `<div class="muted" style="padding:8px 0;">无可选用户</div>`;
    const wrap = $('#rupList');
    if (wrap) wrap.innerHTML = html;
    $$('#rupList input[type=checkbox]').forEach(cb => {
      cb.onchange = () => {
        const n = cb.getAttribute('data-n');
        if (!n) return;
        if (cb.checked) picked.add(n); else picked.delete(n);
      };
    });
  };

  const body = `
        <div class="kv">
          <div class="k">角色</div><div class="v"><span class="badge">${roleLabel(role)}</span></div>
          <div class="k">已选</div><div class="v"><span class="badge primary">${formatNum(picked.size)}</span></div>
        </div>
        <div class="row" style="margin-top:12px;">
          <div class="field" style="margin:0; flex:1;">
            <label>搜索</label>
            <input id="rupSearch" placeholder="输入姓名关键字" />
          </div>
        </div>
        <div id="rupList" style="margin-top:8px; max-height:320px; overflow:auto;"></div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnRupOk" type="button">确定</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
      `;
  openPlatformModal({ title, desc: '按角色过滤，支持搜索与多选（原型演示）', bodyHTML: body, actionsHTML: actions });
  renderList('');
  const s = $('#rupSearch');
  if (s) s.oninput = () => renderList(s.value);
  const ok = $('#btnRupOk');
  if (ok) ok.onclick = () => {
    const out = Array.from(picked);
    $('#platformMask').style.display = 'none';
    try { (o.onSave || (() => { }))(out); } catch { }
  };
}

function openAssignmentProgressModal(idx) {
  const t = activeTask();
  if (!t) { toast('error', '无法打开', '未找到任务'); return; }
  const plan = (state.taskDraft.production?.queueAssignments || [])[Number(idx)];
  if (!plan) { toast('error', '无法打开', '未找到拆分记录'); return; }
  const p = computeRangeProgress(plan.start, plan.end);
  const body = `
        <div class="kv">
          <div class="k">成员</div><div class="v"><span class="badge">${escapeHTML(plan.assignee || '')}</span></div>
          <div class="k">范围</div><div class="v"><span class="badge">${escapeHTML(`${plan.start}-${plan.end}`)}</span></div>
          <div class="k">截止</div><div class="v"><span class="badge">${escapeHTML(plan.deadline || '—')}</span></div>
          <div class="k">进度</div><div class="v"><span class="badge primary">${p.pct}%</span> <span class="badge">${formatNum(p.done)}/${formatNum(p.total)}</span></div>
        </div>
        <div class="cardDesc" style="display:block; margin-top:10px;">说明：进度按任务全局完成量在队列中的序号推进进行估算（原型演示）。</div>
      `;
  openPlatformModal({ title: '进度详情', desc: `${t.id} ${t.name || ''}`, bodyHTML: body });
}

function openAdjustAssignmentModal(idx) {
  const t = activeTask();
  if (!t) { toast('error', '无法打开', '未找到任务'); return; }
  if (!state.taskDraft.production) state.taskDraft.production = {};
  if (!Array.isArray(state.taskDraft.production.queueAssignments)) state.taskDraft.production.queueAssignments = [];
  const plan = state.taskDraft.production.queueAssignments[Number(idx)];
  if (!plan) { toast('error', '无法打开', '未找到拆分记录'); return; }

  const body = `
        <div class="kv">
          <div class="k">成员</div><div class="v"><span class="badge">${escapeHTML(plan.assignee || '')}</span></div>
          <div class="k">当前范围</div><div class="v"><span class="badge">${escapeHTML(`${plan.start}-${plan.end}`)}</span></div>
        </div>
        <div class="row" style="margin-top:12px;">
          <div class="field" style="margin:0; width:160px;">
            <label>起始</label>
            <input id="adjStart" value="${escapeHTML(String(plan.start || '1'))}" />
          </div>
          <div class="field" style="margin:0; width:160px;">
            <label>结束</label>
            <input id="adjEnd" value="${escapeHTML(String(plan.end || '1'))}" />
          </div>
          <div class="field" style="margin:0; width:160px;">
            <label>截止（MM-DD）</label>
            <input id="adjDeadline" value="${escapeHTML(String(plan.deadline || ''))}" />
          </div>
        </div>
        <div class="cardDesc" style="display:block; margin-top:8px;">提示：范围过大时原型不会重算队列派单，仅更新拆分计划。</div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnAdjSave" type="button">保存</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
      `;
  openPlatformModal({ title: '调整分配', desc: '微调已分配的任务范围（原型演示）', bodyHTML: body, actionsHTML: actions });

  const save = $('#btnAdjSave');
  if (save) save.onclick = () => {
    const s0 = Number($('#adjStart')?.value || plan.start || 1);
    const e0 = Number($('#adjEnd')?.value || plan.end || s0);
    const start = Math.max(1, Math.floor(s0));
    const end = Math.max(start, Math.floor(e0));
    const deadline = String($('#adjDeadline')?.value || '').trim();
    const old = { start: Number(plan.start) || 1, end: Number(plan.end) || 1 };
    plan.start = start;
    plan.end = end;
    plan.deadline = deadline;

    const sizeOld = Math.max(0, old.end - old.start + 1);
    const sizeNew = Math.max(0, end - start + 1);
    const cap = 5000;
    if (sizeOld <= cap && sizeNew <= cap) {
      const store = dispatchStore();
      const input = normalizeInputType(t?.inputType || t?.draft?.inputType || state.taskDraft.inputType);
      const mod = moduleFromInputType(input);
      const prefix = (mod === 'cad') ? 'CAD' : (mod === 'bim') ? 'BIM' : (mod === 'text') ? 'TXT' : 'IMG';
      for (let i = old.start; i <= old.end; i++) {
        const id = `${prefix}-${String(i).padStart(6, '0')}`;
        const cur = store[id];
        if (cur && cur.assignee === plan.assignee) delete store[id];
      }
      for (let i = start; i <= end; i++) {
        const id = `${prefix}-${String(i).padStart(6, '0')}`;
        store[id] = { assignee: plan.assignee, time: Date.now() };
      }
    }

    $('#platformMask').style.display = 'none';
    setDirty(true);
    renderCenterFlow();
    renderRightFlow();
    toast('success', '已保存', `已更新：${plan.assignee} ${start}-${end}`);
  };
}

function renderDispatchModal() {
  const t = activeTask();
  const total = queueTotal();
  const done = queueDone();
  const est = queueEstimatePending(total, done);
  const store = dispatchStore();
  const ids = Object.keys(store);
  const byAssignee = ids.reduce((acc, id) => {
    const a = store[id]?.assignee || '未分配';
    acc[a] = (acc[a] || 0) + 1;
    return acc;
  }, {});

  const assignees = (() => {
    const prod = state.taskDraft.production || {};
    const a = parseUsers(prod.annotators);
    const q = parseUsers(prod.qcs);
    const r1 = parseUsers(prod.reviewers1);
    const r2 = parseUsers(prod.reviewers2);
    const all = Array.from(new Set([...a, ...q, ...r1, ...r2]));
    return all.length ? all : ['张三', '李四', '审核员A'];
  })();
  const body = `
        <div class="kv">
          <div class="k">任务</div><div class="v"><span class="mono">${t?.id || '-'}</span> ${t?.name || ''}</div>
          <div class="k">总量</div><div class="v">${formatNum(total)}</div>
          <div class="k">已完成</div><div class="v">${formatNum(done)}</div>
          <div class="k">未标注</div><div class="v">${formatNum(est.todo)}</div>
          <div class="k">待审</div><div class="v">${formatNum(est.review)}</div>
          <div class="k">低置信度</div><div class="v">${formatNum(est.low)}</div>
        </div>

        <div style="margin-top:12px;" class="kv">
          <div class="k">已派单</div>
          <div class="v">
            ${Object.keys(byAssignee).length ? Object.entries(byAssignee).map(([k, v]) => `<span class=\"badge\">${k}：${formatNum(v)}</span>`).join(' ') : '<span class="badge">0</span>'}
          </div>
        </div>

        <div style="margin-top:14px; display:grid; gap:10px;">
          <div class="row" style="margin:0;">
            <div class="field" style="margin:0; flex:1;">
              <label>派单到</label>
              <select id="dispatchAssignee">${assignees.map(a => `<option>${a}</option>`).join('')}</select>
            </div>
            <div class="field" style="margin:0; flex:1;">
              <label>范围</label>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; height:34px;">
                <button class="btn btnSecondary" id="btnDispatchSelected" type="button">派发已选（${state.queue.selectedIds.length}）</button>
                <button class="btn btnPrimary" id="btnDispatchView" type="button">派发当前筛选结果（${(state.queue.viewIds || []).length}）</button>
              </div>
            </div>
          </div>
          <div class="cardDesc" style="display:block;">提示：该派单为原型演示，会在队列条目中展示“已派单：xxx”。</div>
        </div>
      `;

  const wrap = $('#dispatchBody');
  if (wrap) wrap.innerHTML = body;

  const btnSel = $('#btnDispatchSelected');
  const btnView = $('#btnDispatchView');
  if (btnSel) btnSel.addEventListener('click', () => {
    const a = $('#dispatchAssignee')?.value;
    const ids2 = state.queue.selectedIds.slice();
    if (!ids2.length) { toast('error', '未选择样本', '请先在队列中勾选'); return; }
    ids2.forEach(id => applyDispatch(id, a));
    pushNotification({ type: 'dispatch', title: '派单通知', desc: `已派发 ${formatNum(ids2.length)} 条到：${a}`, taskId: t?.id || state.activeTaskId, users: [String(a || '')].filter(Boolean) });
    toast('success', '已派单', `已派发${ids2.length}条到：${a}（原型演示）`);
    renderAnnotateQueue();
    renderDispatchModal();
  });
  if (btnView) btnView.addEventListener('click', () => {
    const a = $('#dispatchAssignee')?.value;
    const ids2 = (state.queue.viewIds || []).slice();
    if (!ids2.length) { toast('error', '无可派发条目', '当前筛选结果为空'); return; }
    ids2.forEach(id => applyDispatch(id, a));
    pushNotification({ type: 'dispatch', title: '派单通知', desc: `已派发 ${formatNum(ids2.length)} 条到：${a}`, taskId: t?.id || state.activeTaskId, users: [String(a || '')].filter(Boolean) });
    toast('success', '已派单', `已派发${ids2.length}条到：${a}（原型演示）`);
    renderAnnotateQueue();
    renderDispatchModal();
  });
}

function openDispatchModal() {
  $('#dispatchMask').style.display = 'flex';
  renderDispatchModal();
  const close = $('#btnCloseDispatch');
  const onClose = () => {
    $('#dispatchMask').style.display = 'none';
    close.removeEventListener('click', onClose);
  };
  close.addEventListener('click', onClose);
}

function pushNotification(payload) {
  const p = payload || {};
  if (!Array.isArray(state.notifications)) state.notifications = [];
  const item = {
    id: `NTF-${Date.now()}-${String(Math.abs(hashCode(String(p.title || '')))) % 1000}`,
    time: Date.now(),
    type: String(p.type || 'info'),
    title: String(p.title || ''),
    desc: String(p.desc || ''),
    taskId: p.taskId || (activeTask()?.id || ''),
    users: Array.isArray(p.users) ? p.users.slice() : [],
    readBy: []
  };
  state.notifications.unshift(item);
  return item.id;
}

function openNotificationsModal() {
  const u = String(state.currentUser?.name || '');
  const list = (state.notifications || []).filter(n => {
    if (!n) return false;
    if (!n.users || !n.users.length) return true;
    return n.users.includes(u);
  });

  const rows = list.slice(0, 20).map(n => {
    const read = (n.readBy || []).includes(u);
    const tag = read ? '' : 'primary';
    return `
          <tr>
            <td class="mono">${new Date(n.time || Date.now()).toLocaleString()}</td>
            <td><span class="badge ${tag}">${escapeHTML(n.type)}</span></td>
            <td><div><strong>${escapeHTML(n.title || '')}</strong></div><div class="muted" style="font-size:12px; margin-top:4px;">${escapeHTML(n.desc || '')}</div></td>
            <td class="mono">${escapeHTML(n.taskId || '-')}</td>
          </tr>
        `;
  }).join('') || `<tr><td colspan="4" class="muted">暂无通知</td></tr>`;

  const body = `
        <div class="kv">
          <div class="k">当前用户</div><div class="v"><span class="badge">${escapeHTML(u || '-')}</span></div>
          <div class="k">未读</div><div class="v"><span class="badge warn">${formatNum(list.filter(n => !((n.readBy || []).includes(u))).length)}</span></div>
        </div>
        <div style="margin-top:12px;">
          <table class="table">
            <thead><tr><th style="width:180px;">时间</th><th style="width:90px;">类型</th><th>内容</th><th style="width:140px;">任务</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;

  const actions = `
        <button class="btn btnSecondary" id="btnNtfReadAll" type="button">全部标为已读</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;

  openPlatformModal({ title: '通知中心', desc: '发布触达/派单提醒/异常回流（原型演示）', bodyHTML: body, actionsHTML: actions, width: '800px' });

  const readAll = $('#btnNtfReadAll');
  if (readAll) readAll.onclick = () => {
    (state.notifications || []).forEach(n => {
      if (!n.readBy) n.readBy = [];
      if (u && !n.readBy.includes(u)) n.readBy.push(u);
    });
    $('#platformMask').style.display = 'none';
    toast('success', '已标记', '已将可见通知标为已读（原型演示）');
  };
}

function openQueueAssignModal() {
  const t = activeTask();
  if (!t) { toast('error', '无法打开', '未找到任务'); return; }
  const total = Math.max(1, Number(t?.stats?.total || state.taskDraft.ingest?.items || 0) || 1);
  const store = dispatchStore();

  if (!state.taskDraft.production) state.taskDraft.production = {};
  if (!Array.isArray(state.taskDraft.production.queueAssignments)) state.taskDraft.production.queueAssignments = [];

  const assignees = (() => {
    const a = parseUsers(state.taskDraft.production?.annotators);
    return a.length ? a : ['张三', '李四'];
  })();

  const dfltDeadline = (() => {
    const d = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const body = `
        <div class="kv">
          <div class="k">任务</div><div class="v"><span class="mono">${escapeHTML(t.id || '-')}</span> ${escapeHTML(t.name || '')}</div>
          <div class="k">总量</div><div class="v"><span class="badge">${formatNum(total)}</span></div>
        </div>
        <div style="margin-top:12px;" class="row">
          <div class="field" style="margin:0; flex:1;">
            <label>分配给</label>
            <select id="qaAssignee">${assignees.map(a => `<option value="${escapeHTML(a)}">${escapeHTML(a)}</option>`).join('')}</select>
          </div>
          <div class="field" style="margin:0; width:160px;">
            <label>起始序号</label>
            <input id="qaStart" value="1" />
          </div>
          <div class="field" style="margin:0; width:160px;">
            <label>数量</label>
            <input id="qaCount" value="100" />
          </div>
          <div class="field" style="margin:0; width:160px;">
            <label>截止（MM-DD）</label>
            <input id="qaDeadline" value="${dfltDeadline}" />
          </div>
        </div>
        <div class="cardDesc" style="display:block; margin-top:8px;">说明：按数据队列区间派单（示例：前100条给张三）。结果会在标注队列条目中显示“已派单：成员”。</div>
      `;

  const actions = `
        <button class="btn btnSecondary" id="btnQaClearRange" type="button">清除该范围派单</button>
        <button class="btn btnPrimary" id="btnQaApplyRange" type="button">批量分配</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;

  openPlatformModal({ title: '任务分工 · 按数据队列分配', desc: '批量分配工具（原型演示）', bodyHTML: body, actionsHTML: actions });

  const apply = $('#btnQaApplyRange');
  const clear = $('#btnQaClearRange');

  const getPrefix = () => {
    const input = normalizeInputType(t?.inputType || t?.draft?.inputType || state.taskDraft.inputType);
    const mod = moduleFromInputType(input);
    return (mod === 'cad') ? 'CAD' : (mod === 'bim') ? 'BIM' : (mod === 'text') ? 'TXT' : 'IMG';
  };

  const idsInRange = () => {
    const a = $('#qaAssignee')?.value || '';
    const start = Math.max(1, Number($('#qaStart')?.value || 1));
    const count = Math.max(1, Number($('#qaCount')?.value || 100));
    const deadline = String($('#qaDeadline')?.value || '').trim();
    const end = Math.min(total, start + count - 1);
    const prefix = getPrefix();
    const ids = [];
    for (let i = start; i <= end; i++) ids.push(`${prefix}-${String(i).padStart(6, '0')}`);
    return { assignee: a, ids, start, end, deadline };
  };

  if (apply) apply.onclick = () => {
    const { assignee, ids, start, end, deadline } = idsInRange();
    ids.forEach(id => applyDispatch(id, assignee));

    const plan = state.taskDraft.production.queueAssignments;
    plan.push({ assignee, start, end, deadline, status: '进行中', time: Date.now() });

    pushNotification({ type: 'dispatch', title: '派单通知', desc: `范围 ${start}-${end}（${formatNum(ids.length)}条），截止 ${deadline || '—'}`, taskId: t?.id || state.activeTaskId, users: [String(assignee || '')].filter(Boolean) });

    $('#platformMask').style.display = 'none';
    toast('success', '已分配', `已将 ${formatNum(ids.length)} 条（${start}-${end}）分配给：${assignee}`);
    renderCenterFlow();
    renderRightFlow();
    if (state.flow === 'annotate') {
      try { renderAnnotateQueue(); } catch { }
    }
  };

  if (clear) clear.onclick = () => {
    const { assignee, ids, start, end, deadline } = idsInRange();
    ids.forEach(id => {
      const cur = store[id];
      if (cur && cur.assignee === assignee) delete store[id];
    });

    state.taskDraft.production.queueAssignments = (state.taskDraft.production.queueAssignments || []).filter(p => !(p.assignee === assignee && Number(p.start) === Number(start) && Number(p.end) === Number(end) && String(p.deadline || '') === String(deadline || '')));

    $('#platformMask').style.display = 'none';
    toast('success', '已清除', `已清除 ${formatNum(ids.length)} 条（${start}-${end}）派单：${assignee}`);
    renderCenterFlow();
    renderRightFlow();
    if (state.flow === 'annotate') {
      try { renderAnnotateQueue(); } catch { }
    }
  };
}

function openQueueWide() {
  $('#queueWideMask').style.display = 'flex';
  renderAnnotateQueue();
  const t = activeTask();
  const total = queueTotal();
  const done = queueDone();
  const est = queueEstimatePending(total, done);

  const assignees = (() => {
    const a = parseUsers(state.taskDraft.production.annotators);
    const r1 = parseUsers(state.taskDraft.production.reviewers1);
    const r2 = parseUsers(state.taskDraft.production.reviewers2);
    const all = a.concat(r1).concat(r2).map(x => String(x || '').trim()).filter(Boolean);
    return Array.from(new Set(all));
  })();
  const assigneeOpts = assignees.map(u => `<option value="${escapeHTML(u)}">${escapeHTML(u)}</option>`).join('');

  $('#queueWideBody').innerHTML = `
        <div class="qwSection">
          <div class="qwSectionTitle">筛选条件</div>
          <div class="qwRow">
            <select class="qwSelect" id="qwStatus">
              <option value="todo">未标注</option>
              <option value="done">已标注</option>
              <option value="review">待审核</option>
              <option value="low">低置信度</option>
              <option value="all">全部</option>
            </select>
            <input class="qwGrow" id="qwSearch" placeholder="输入样本ID/关键字" />
          </div>
          <div class="qwRow" style="margin-top:10px;">
            <div class="qwCheckRow">
              <label style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--text2);">
                <input type="checkbox" id="qwSelectedOnly" /> 只看已选
              </label>
              <label style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--text2);">
                <input type="checkbox" id="qwBelowThr" /> 低于阈值
              </label>
            </div>
            <div class="qwCheckRow" style="margin-left:auto;">
              <input class="qwSmallInput" id="qwConfMin" placeholder="min" />
              <span class="muted">~</span>
              <input class="qwSmallInput" id="qwConfMax" placeholder="max" />
              <button class="miniBtn" id="qwConfReset" type="button">重置</button>
            </div>
          </div>
        </div>

        <div class="qwSection" style="margin-top:10px;">
          <div class="qwSectionTitle">分页与选择</div>
          <div class="qwRow">
            <select class="qwSelect" id="qwPageSize">
              <option value="50">50</option>
              <option value="200">200</option>
              <option value="1000">1000</option>
            </select>
            <div class="qwGrow" style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
              <label style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--text2);">
                <input type="checkbox" id="qwKeep" /> 跨页保留
              </label>
              <label style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--text2);">
                <input type="checkbox" id="qwSelectAllPage" /> 全选本页
              </label>
              <button class="miniBtn" id="qwClearSel" type="button">清空</button>
            </div>
          </div>
        </div>

        <div class="qwSection" style="margin-top:10px;">
          <div class="qwSectionTitle">数据统计</div>
          <div class="qwStats" id="qwStats">
            <span class="badge statBadge" id="qwTotal"><span class="n">-</span><span class="l">总量</span></span>
            <span class="badge statBadge" id="qwDone"><span class="n">-</span><span class="l">已完成</span></span>
            <span class="badge statBadge" id="qwTodo"><span class="n">-</span><span class="l">未标注</span></span>
            <span class="badge statBadge" id="qwReview"><span class="n">-</span><span class="l">待审</span></span>
            <span class="badge statBadge" id="qwLow"><span class="n">-</span><span class="l">低置信度</span></span>
            <span class="badge statBadge" id="qwSelected"><span class="n">0</span><span class="l">已选</span></span>
          </div>
        </div>

        <div class="queueWideBar">
          <div class="leftOps">
            <button class="btn btnGhost" id="qwClear" type="button">清空选择</button>
            <span class="muted" style="font-size:12px;">已选 <span id="qwSelCnt">${(state.queue.selectedIds || []).length}</span></span>
          </div>
          <div class="rightOps">
            <select id="qwAssignee">
              <option value="">选择派单成员</option>
              ${assigneeOpts}
            </select>
            <button class="btn btnPrimary" id="qwDispatch" type="button">派单所选</button>
          </div>
        </div>

        <div style="margin-top:12px;">
          <div class="queueList" style="height:min(64vh, 640px);"><div class="queueWideList" id="queueWideList"></div></div>
        </div>
      `;

  const setStat = (id, label, value) => {
    const el = $(id);
    if (!el) return;
    el.innerHTML = `<span class="n">${formatNum(value)}</span><span class="l">${label}</span>`;
  };

  const syncWideControls = () => {
    const qwStatus = $('#qwStatus');
    const qwSearch = $('#qwSearch');
    const qwPageSize = $('#qwPageSize');
    const qwKeep = $('#qwKeep');
    const qwSelectedOnly = $('#qwSelectedOnly');
    const qwBelowThr = $('#qwBelowThr');
    const qwConfMin = $('#qwConfMin');
    const qwConfMax = $('#qwConfMax');
    if (qwStatus) qwStatus.value = state.queue.status;
    if (qwSearch) qwSearch.value = state.queue.q;
    if (qwPageSize) qwPageSize.value = String(state.queue.pageSize);
    if (qwKeep) qwKeep.checked = !!state.queue.keepSelection;
    if (qwSelectedOnly) qwSelectedOnly.checked = !!state.queue.selectedOnly;
    if (qwBelowThr) qwBelowThr.checked = !!state.queue.belowThrOnly;
    if (qwConfMin) qwConfMin.value = String(state.queue.confMin ?? '');
    if (qwConfMax) qwConfMax.value = String(state.queue.confMax ?? '');

    setStat('#qwTotal', '总量', total);
    setStat('#qwDone', '已完成', done);
    setStat('#qwTodo', '未标注', est.todo);
    setStat('#qwReview', '待审', est.review);
    setStat('#qwLow', '低置信度', est.low);
    setStat('#qwSelected', '已选', (state.queue.selectedIds || []).length);

    const cnt = $('#qwSelCnt');
    if (cnt) cnt.textContent = String((state.queue.selectedIds || []).length);
  };

  const renderWideList = () => {
    const inner = $('#queueWideList');
    if (!inner) return;
    const ids = (state.queue.viewIds && state.queue.viewIds.length)
      ? state.queue.viewIds.slice(0, 120)
      : (state.queue._virtualItems || []).slice(0, 120).map(x => x.id);

    const rows = ids.map((id, idx) => {
      const it = (state.queue._virtualItems || []).find(x => x.id === id) || queueItemAt(idx + 1);
      return `
            <div class="queueItem" style="grid-template-columns: 18px 1fr;">
              <input type="checkbox" ${state.queue.selectedIds.includes(it.id) ? 'checked' : ''} data-qwid="${it.id}" />
              <div>
                <div style="display:flex; justify-content:space-between; gap:10px;">
                  <div style="min-width:0;"><div class="mono">${it.id}</div><div class="muted" style="font-size:12px; margin-top:2px;">${escapeHTML(it.title)}</div></div>
                  <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
                    <span class="badge">${it.status}</span>
                    ${it.assignee ? `<span class=\"badge\">${escapeHTML(it.assignee)}</span>` : ''}
                    ${typeof it.confidence === 'number' ? `<span class=\"badge\">${Math.round(it.confidence * 100)}%</span>` : ''}
                  </div>
                </div>
                <div class="muted" style="font-size:12px; margin-top:6px;">${escapeHTML(it.sub || '')}</div>
              </div>
            </div>
          `;
    }).join('');
    inner.innerHTML = rows || `<div class="muted" style="font-size:12px;">暂无可展示条目</div>`;

    $$('input[data-qwid]', inner).forEach(chk => {
      chk.onchange = () => {
        const id = chk.getAttribute('data-qwid');
        if (!id) return;
        const cur = state.queue.selectedIds || [];
        if (chk.checked) {
          if (!cur.includes(id)) cur.push(id);
        } else {
          const i = cur.indexOf(id);
          if (i >= 0) cur.splice(i, 1);
        }
        state.queue.selectedIds = cur;
        renderAnnotateQueue();
        syncWideControls();
        const selAll = $('#qwSelectAllPage');
        if (selAll) {
          const ids3 = $$('input[data-qwid]', inner).map(x => x.getAttribute('data-qwid')).filter(Boolean);
          selAll.checked = ids3.length > 0 && ids3.every(x => (state.queue.selectedIds || []).includes(x));
        }
      };
    });

    const selAll = $('#qwSelectAllPage');
    if (selAll) {
      selAll.checked = ids.length > 0 && ids.every(x => (state.queue.selectedIds || []).includes(x));
    }
  };

  const refreshWide = () => {
    renderAnnotateQueue();
    syncWideControls();
    renderWideList();
  };

  syncWideControls();
  renderWideList();

  const qwStatus = $('#qwStatus');
  const qwSearch = $('#qwSearch');
  const qwPageSize = $('#qwPageSize');
  const qwKeep = $('#qwKeep');
  const qwSelectedOnly = $('#qwSelectedOnly');
  const qwBelowThr = $('#qwBelowThr');
  const qwConfMin = $('#qwConfMin');
  const qwConfMax = $('#qwConfMax');
  const qwConfReset = $('#qwConfReset');
  const qwClearSel = $('#qwClearSel');
  const qwSelectAllPage = $('#qwSelectAllPage');

  if (qwStatus) qwStatus.onchange = () => { state.queue.status = qwStatus.value; state.queue.page = 1; state.queue.scrollTop = 0; refreshWide(); };
  if (qwSearch) qwSearch.oninput = () => { state.queue.q = qwSearch.value; state.queue.scrollTop = 0; refreshWide(); };
  if (qwPageSize) qwPageSize.onchange = () => { state.queue.pageSize = Number(qwPageSize.value) || state.queue.pageSize; state.queue.page = 1; state.queue.scrollTop = 0; refreshWide(); };
  if (qwKeep) qwKeep.onchange = () => { state.queue.keepSelection = !!qwKeep.checked; enforceStrictSelection(); refreshWide(); };
  if (qwSelectedOnly) qwSelectedOnly.onchange = () => { state.queue.selectedOnly = !!qwSelectedOnly.checked; state.queue.page = 1; state.queue.scrollTop = 0; refreshWide(); };
  if (qwBelowThr) qwBelowThr.onchange = () => { state.queue.belowThrOnly = !!qwBelowThr.checked; state.queue.scrollTop = 0; refreshWide(); };
  if (qwConfMin) qwConfMin.oninput = () => { state.queue.confMin = qwConfMin.value; state.queue.scrollTop = 0; refreshWide(); };
  if (qwConfMax) qwConfMax.oninput = () => { state.queue.confMax = qwConfMax.value; state.queue.scrollTop = 0; refreshWide(); };
  if (qwConfReset) qwConfReset.onclick = () => { state.queue.confMin = ''; state.queue.confMax = ''; state.queue.scrollTop = 0; refreshWide(); };
  if (qwClearSel) qwClearSel.onclick = () => { state.queue.selectedIds = []; refreshWide(); };

  if (qwSelectAllPage) qwSelectAllPage.onchange = () => {
    const inner2 = $('#queueWideList');
    if (!inner2) return;
    const ids2 = $$('input[data-qwid]', inner2).map(x => x.getAttribute('data-qwid')).filter(Boolean);
    const cur = state.queue.selectedIds || [];
    if (qwSelectAllPage.checked) {
      ids2.forEach(id => { if (!cur.includes(id)) cur.push(id); });
    } else {
      ids2.forEach(id => {
        const i = cur.indexOf(id);
        if (i >= 0) cur.splice(i, 1);
      });
    }
    state.queue.selectedIds = cur;
    refreshWide();
  };

  const btnClear = $('#qwClear');
  if (btnClear) btnClear.onclick = () => { state.queue.selectedIds = []; refreshWide(); };

  const btnDispatch = $('#qwDispatch');
  if (btnDispatch) btnDispatch.onclick = () => {
    const a = $('#qwAssignee')?.value;
    const ids2 = (state.queue.selectedIds || []).slice();
    if (!a) { toast('error', '未选择成员', '请先选择派单成员'); return; }
    if (!ids2.length) { toast('error', '未选择样本', '请先在队列中勾选'); return; }
    ids2.forEach(id => applyDispatch(id, a));
    toast('success', '已派单', `已派发${ids2.length}条到：${a}（原型演示）`);
    refreshWide();
  };

  const close = $('#btnCloseQueueWide');
  const closeTop = $('#btnCloseQueueWideTop');
  const onClose = () => {
    $('#queueWideMask').style.display = 'none';
    $('#queueWideMask').classList.remove('compact');
  };
  if (close) close.onclick = onClose;
  if (closeTop) closeTop.onclick = onClose;
}

function openPublishValidationModal() {
  const errs = validateTaskDraftForPublish();
  const ok = !errs.length;
  const rows = errs.map(e => `<tr><td>${escapeHTML(e.k || '')}</td><td>${escapeHTML(e.v || '')}</td><td><span class="badge danger">未通过</span></td></tr>`).join('') || `<tr><td colspan="3" class="muted">全部通过</td></tr>`;
  const body = `
        <div class="kv">
          <div class="k">结论</div><div class="v">${ok ? '<span class="badge success">可发布</span>' : '<span class="badge danger">不可发布</span>'}</div>
          <div class="k">问题数</div><div class="v"><span class="badge">${formatNum(errs.length)}</span></div>
        </div>
        <div style="margin-top:12px;">
          <table class="table">
            <thead><tr><th style="width:160px;">项</th><th>说明</th><th style="width:90px;">状态</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnValPublish" type="button" ${ok ? '' : 'disabled'}>通过并发布</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;
  openPlatformModal({ title: '发布前校验', desc: '发布前需校验数据集接入、工具适配与角色绑定', bodyHTML: body, actionsHTML: actions });
  const pub = $('#btnValPublish');
  if (pub) pub.onclick = () => { $('#platformMask').style.display = 'none'; publishTaskDraft(); };
}


// Open Project Creation Wizard Modal
function openProjectWizardModal() {
  // Create a large modal for project creation wizard
  const modalHTML = `
    <div class="modalMask" id="projectWizardMask" style="display:flex; z-index:10000;">
      <div class="modal" style="width:95vw; max-width:1400px; height:90vh; max-height:900px; display:flex; flex-direction:column;">
        <div class="mHead" style="border-bottom:1px solid #E2E8F0; padding:20px 24px;">
          <div class="tt">
            <div class="t" style="font-size:18px; font-weight:700;">创建/配置任务</div>
            <div class="d">6步向导流程：基本信息 → 数据集选择 → 模板选择 → 标注配置 → 质检配置 → 审核配置</div>
          </div>
          <button class="btn btnGhost iconBtn xBtn" id="btnCloseProjectWizard" type="button" title="关闭">
            <svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 6L6 18" />
              <path d="M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="mBody" style="flex:1; overflow:hidden; padding:0;">
          <iframe id="projectWizardFrame" src="project-create.html" style="width:100%; height:100%; border:none;"></iframe>
        </div>
      </div>
    </div>
  `;

  // Remove existing modal if any
  const existing = $('#projectWizardMask');
  if (existing) existing.remove();

  // Append to body
  document.body.insertAdjacentHTML('beforeend', modalHTML);

  // Wire close button
  const closeBtn = $('#btnCloseProjectWizard');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      const mask = $('#projectWizardMask');
      if (mask) mask.remove();
    });
  }

  // Close on mask click (optional)
  const mask = $('#projectWizardMask');
  if (mask) {
    mask.addEventListener('click', (e) => {
      if (e.target === mask) {
        mask.remove();
      }
    });
  }
}
