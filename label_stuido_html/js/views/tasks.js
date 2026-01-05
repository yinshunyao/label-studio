function createTask() {
  const base = state.tasks[0];
  const id = `T-NEW-${String(Date.now()).slice(-6)}`;
  const next = JSON.parse(JSON.stringify(base));
  next.id = id;
  next.name = '新任务草稿';
  next.status = '草稿';
  next.stats = { total: 100000, done: 0, passed: 0, rejected: 0 };
  next.draft.step = 'scene_data';
  state.tasks.unshift(next);
  loadTask(id);
}

function cloneActiveTask() {
  const cur = activeTask();
  if (!cur) return;
  const id = `T-CLONE-${String(Date.now()).slice(-6)}`;
  const next = JSON.parse(JSON.stringify(cur));
  next.id = id;
  next.name = `${cur.name}-复制`;
  next.status = '草稿';
  state.tasks.unshift(next);
  state.activeTaskId = id;
  state.taskDraft = JSON.parse(JSON.stringify(next.draft));
  state.module = next.module;
  syncTaskHeader();
}

function buildTasksHTML() {
  const q = (state.tasksView.q || '').trim().toLowerCase();
  const st = state.tasksView.status;
  const role = String(state.currentUser?.role || 'annotator');
  const acts = allowedTaskActionsByRole(role);
  const list = state.tasks.filter(x => {
    const okStatus = (st === 'all') ? true : x.status === st;
    if (!okStatus) return false;
    if (!q) return true;
    const hay = `${x.id} ${x.name} ${x.draft.dataset} ${x.draft.section} ${x.draft.scene}`.toLowerCase();
    return hay.includes(q);
  });

  // Card-based layout for annotators (LabelStudio style)
  if (role === 'annotator') {
    const cards = list.map(x => {
      const pct = x.stats.total ? Math.round((x.stats.done / x.stats.total) * 100) : 0;
      const statusClass = x.status === '进行中' ? 'warn' : x.status === '草稿' ? '' : 'success';

      // Border color based on status
      let borderColor = '#e0e0e0'; // default gray
      if (x.status === '进行中') borderColor = '#ff9800'; // orange
      if (x.status === '草稿') borderColor = '#9e9e9e'; // gray
      if (x.status === '已完成') borderColor = '#4caf50'; // green

      return `
        <div class="taskCard" data-task="${x.id}" style="border-left: 4px solid ${borderColor};">
          <div class="taskCardBody">
            <div class="taskCardMeta">
              <span class="mono" style="font-size: 12px; color: var(--muted);">任务ID: ${x.id}</span>
            </div>
            <div class="taskCardTitle">${escapeHTML(x.name)}</div>
            <div class="taskCardInfo">
              <div class="infoRow">
                <span class="label">任务类型</span>
                <span class="value">${taskTypeText(x)}</span>
              </div>
              <div class="infoRow">
                <span class="label">关联数据集</span>
                <span class="value">${escapeHTML(x.draft.dataset || '—')}</span>
              </div>
              <div class="infoRow">
                <span class="label">进度</span>
                <span class="value">${formatNum(x.stats.done)}/${formatNum(x.stats.total)} <span class="muted">(${pct}%)</span></span>
              </div>
              <div class="infoRow">
                <span class="label">状态</span>
                <span class="value"><span class="badge ${statusClass}">${x.status}</span></span>
              </div>
            </div>
          </div>
          <div class="taskCardActions">
            <button class="btn btnPrimary taskCardBtn" data-act="annotate" data-task="${x.id}" type="button">
              <svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </svg>
              执行
            </button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="tasksContainer">
        <div class="tasksFilter">
          <div class="filterGroup">
            <label>状态筛选</label>
            <div class="radioGroup">
              <label class="radioLabel">
                <input type="radio" name="taskStatus" value="all" ${st === 'all' ? 'checked' : ''} />
                <span>全部</span>
              </label>
              <label class="radioLabel">
                <input type="radio" name="taskStatus" value="进行中" ${st === '进行中' ? 'checked' : ''} />
                <span>进行中</span>
              </label>
              <label class="radioLabel">
                <input type="radio" name="taskStatus" value="草稿" ${st === '草稿' ? 'checked' : ''} />
                <span>草稿</span>
              </label>
            </div>
          </div>
          <div class="filterGroup searchGroup">
            <label>搜索</label>
            <input id="tasksSearch" class="searchInput" placeholder="按任务名称或ID搜索" value="${escapeHTML(state.tasksView.q)}" />
          </div>
        </div>

        <div class="taskCardsGrid">
          ${cards || '<div class="emptyState">暂无任务</div>'}
        </div>
      </div>
    `;
  }

  // Card-based layout for inspectors (Quality Inspector Task Center)
  if (role === 'inspector' || role === 'qc') {
    const st = state.tasksView.status;
    const list = state.tasks_inspector.filter(x => {
      if (st === 'all') return true;
      return x.status === st;
    });

    const cards = list.map(x => {
      const btnLabel = x.status === '待质检' ? '进入质检' : (x.status === '复检中' ? '进入复检' : '查看报告');
      const btnAct = x.status === '已完成' ? 'report' : 'inspect';
      const statusClass = x.status === '复检中' ? 'warn' : x.status === '待质检' ? 'primary' : 'success';
      const borderColor = x.status === '复检中' ? '#faad14' : x.status === '待质检' ? '#1890ff' : '#52c41a';

      return `
        <div class="taskCard" data-task="${x.id}" style="border-left: 4px solid ${borderColor};">
          <div class="taskCardBody">
            <div class="taskCardMeta">
              <span class="mono" style="font-size: 12px; color: var(--muted);">任务ID: ${x.id}</span>
            </div>
            <div class="taskCardTitle">${escapeHTML(x.name)}</div>
            <div class="taskCardInfo">
              <div class="infoRow">
                <span class="label">关联任务</span>
                <span class="value" title="${escapeHTML(x.relatedTaskName)}">${escapeHTML(x.relatedTaskName)}</span>
              </div>
              <div class="infoRow">
                <span class="label">关联数据集</span>
                <span class="value">${escapeHTML(x.dataset)}</span>
              </div>
              <div class="infoRow">
                <span class="label">抽检比例</span>
                <span class="value">${x.samplingRate}</span>
              </div>
              <div class="infoRow">
                <span class="label">状态</span>
                <span class="value"><span class="badge ${statusClass}">${x.status}</span></span>
              </div>
            </div>
          </div>
          <div class="taskCardActions">
            <button class="btn btnPrimary taskCardBtn" data-act="${btnAct}" data-task="${x.id}" type="button">
              ${(btnAct === 'inspect') ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;margin-right:6px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>` :
          `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;margin-right:6px;"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`}
              ${btnLabel}
            </button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="tasksContainer">
        <div class="tasksFilter">
          <div class="filterGroup">
            <label>状态筛选</label>
            <div class="radioGroup">
              <label class="radioLabel">
                <input type="radio" name="taskStatus" value="all" ${st === 'all' ? 'checked' : ''} />
                <span>全部</span>
              </label>
              <label class="radioLabel">
                <input type="radio" name="taskStatus" value="待质检" ${st === '待质检' ? 'checked' : ''} />
                <span>待质检</span>
              </label>
              <label class="radioLabel">
                <input type="radio" name="taskStatus" value="复检中" ${st === '复检中' ? 'checked' : ''} />
                <span>复检中</span>
              </label>
              <label class="radioLabel">
                <input type="radio" name="taskStatus" value="已完成" ${st === '已完成' ? 'checked' : ''} />
                <span>已完成</span>
              </label>
            </div>
          </div>
          <div class="filterGroup searchGroup">
            <label>搜索</label>
            <input id="tasksSearch" class="searchInput" placeholder="搜索任务名称/ID" value="${escapeHTML(state.tasksView.q)}" />
          </div>
        </div>

        <div class="taskCardsGrid">
          ${cards || '<div class="emptyState">暂无质检任务</div>'}
        </div>
      </div>
    `;
  }

  // Reviewer View
  if (role === 'reviewer') {
    return buildReviewerTasksHTML();
  }

  // Admin view with reviewer-style card layout
  const cards = list.map(x => {
    const pct = x.stats.total ? Math.round((x.stats.done / x.stats.total) * 100) : 0;

    // Border color based on status (matching reviewer style)
    let borderColor = '#9e9e9e'; // 草稿 - gray
    if (x.status === '进行中') borderColor = '#52c41a'; // green
    else if (x.status === '验收中') borderColor = '#1890ff'; // blue
    else if (x.status === '已归档') borderColor = '#8c8c8c'; // dark gray

    // Status badge class
    let statusClass = '';
    if (x.status === '进行中') statusClass = 'success';
    else if (x.status === '验收中') statusClass = 'primary';
    else if (x.status === '已归档') statusClass = 'muted';

    // Action button
    let btnLabel = '详情';
    let btnAct = 'view';
    let btnIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;margin-right:6px;"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;

    if (x.status === '草稿') {
      btnLabel = '配置任务';
      btnAct = 'config';
      btnIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;margin-right:6px;"><circle cx="12" cy="12" r="3"></circle><path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24"></path></svg>`;
    } else if (x.status === '验收中') {
      btnLabel = '审核验收';
      btnAct = 'approve';
      btnIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;margin-right:6px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
    } else if (x.status === '已归档') {
      btnLabel = '查看归档';
      btnAct = 'archive';
      btnIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px;margin-right:6px;"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`;
    }

    return `
      <div class="taskCard" data-task="${x.id}" style="border-left: 4px solid ${borderColor};">
        <div class="taskCardBody">
          <div class="taskCardMeta">
            <span class="mono" style="font-size: 12px; color: var(--muted);">任务ID: ${x.id}</span>
          </div>
          <div class="taskCardTitle">${escapeHTML(x.name)}</div>
          <div class="taskCardInfo">
            <div class="infoRow">
              <span class="label">数据集</span>
              <span class="value" title="${escapeHTML(x.draft.dataset)}">${escapeHTML(x.draft.dataset)}</span>
            </div>
            <div class="infoRow">
              <span class="label">任务类型</span>
              <span class="value">${taskTypeText(x)}</span>
            </div>
            <div class="infoRow">
              <span class="label">进度</span>
              <span class="value">${pct}% (${formatNum(x.stats.done)}/${formatNum(x.stats.total)})</span>
            </div>
            <div class="infoRow">
              <span class="label">状态</span>
              <span class="value"><span class="badge ${statusClass}">${x.status}</span></span>
            </div>
          </div>
        </div>
        <div class="taskCardActions">
          <button class="btn btnPrimary taskCardBtn" data-act="${btnAct}" data-task="${x.id}" type="button">
            ${btnIcon}
            ${btnLabel}
          </button>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="tasksContainer">
      <div class="tasksFilter">
        <div class="filterGroup">
          <label>状态筛选</label>
          <div class="radioGroup">
            <label class="radioLabel">
              <input type="radio" name="taskStatus" value="all" ${st === 'all' ? 'checked' : ''} />
              <span>全部</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="taskStatus" value="进行中" ${st === '进行中' ? 'checked' : ''} />
              <span>进行中</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="taskStatus" value="草稿" ${st === '草稿' ? 'checked' : ''} />
              <span>草稿</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="taskStatus" value="验收中" ${st === '验收中' ? 'checked' : ''} />
              <span>验收中</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="taskStatus" value="已归档" ${st === '已归档' ? 'checked' : ''} />
              <span>已归档</span>
            </label>
          </div>
        </div>
        <div class="filterGroup searchGroup">
          <label>搜索</label>
          <input id="tasksSearch" class="searchInput" placeholder="搜索任务名称/ID" value="${escapeHTML(state.tasksView.q)}" />
        </div>
        <div class="filterGroup actionsGroup" style="margin-left: auto;">
          ${(isPreviewMode() || role === 'admin') ? '<button class="btn btnSecondary" id="tasksNew" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;margin-right:4px;"><path d="M12 5v14M5 12h14"/></svg>新建</button>' : ''}
          ${(isPreviewMode() || role === 'admin') ? '<button class="btn btnPrimary" id="tasksBatchAdjust" type="button">批量调整</button>' : ''}
          ${(isPreviewMode() || role === 'admin') ? '<button class="btn btnGhost" id="tasksExportStats" type="button">导出</button>' : ''}
          <button class="btn btnPrimary" id="tasksBoard" type="button">任务看板</button>
        </div>
      </div>

      <div class="taskCardsGrid">
        ${cards || '<div class="emptyState">暂无任务</div>'}
      </div>
    </div>
    
    <style>
    /* Admin uses existing taskCard styles from global CSS */
    .filterGroup.actionsGroup {
      display: flex;
      flex-direction: row;
      gap: 8px;
      align-items: flex-end;
    }
    
    /* Center tasks container when left sidebar is hidden */
    #center .tasksContainer {
      max-width: 1600px;
      margin: 0 auto;
      padding: 24px;
    }
    </style>
    `;
}

function buildReviewerTasksHTML() {
  const q = (state.reviewerView.q || '').trim().toLowerCase();
  const st = state.reviewerView.status || 'all';

  const list = (state.tasks_reviewer || []).filter(x => {
    // Status Filter
    let matchStatus = true;
    if (st !== 'all') {
      if (st === 'todo') matchStatus = x.status === 'todo';
      else if (st === 'recheck') matchStatus = x.status === 'recheck';
      else if (st === 'done') matchStatus = x.status === 'done';
    }
    if (!matchStatus) return false;

    // Search Filter
    if (q) {
      const hay = `${x.id} ${x.name} ${x.relatedQcTask} ${x.dataset} `.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  const cards = list.length > 0 ? list.map(t => buildReviewerCard(t)).join('') : '<div class="emptyState">暂无审核任务</div>';

  return `
    <div class="tasksContainer" >
      <div class="tasksFilter">
        <div class="filterGroup">
          <label>状态筛选</label>
          <div class="radioGroup">
            <label class="radioLabel">
              <input type="radio" name="reviewerStatus" value="all" ${st === 'all' ? 'checked' : ''} />
              <span>全部</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="reviewerStatus" value="todo" ${st === 'todo' ? 'checked' : ''} />
              <span>待审核</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="reviewerStatus" value="recheck" ${st === 'recheck' ? 'checked' : ''} />
              <span>复核中</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="reviewerStatus" value="done" ${st === 'done' ? 'checked' : ''} />
              <span>已完成</span>
            </label>
          </div>
        </div>
        <div class="filterGroup searchGroup">
          <label>搜索</label>
          <input id="reviewerSearch" class="searchInput" placeholder="搜索任务名称/ID" value="${escapeHTML(state.reviewerView.q)}" />
        </div>
      </div>

      <div class="taskCardsGrid">
        ${cards}
      </div>
    </div >
    `;
}

function buildReviewerCard(t) {
  // Determine border color/style based on dataset type
  let borderColor = '#3498DB'; // general (blue)
  let badgeClass = 'badge-blue';
  let expertBadge = '';
  let reviewStageBadge = ''; // NEW: Review stage badge

  if (t.datasetType === 'general') {
    borderColor = '#2F80ED'; // Blue
    badgeClass = 'badge-blue';
    reviewStageBadge = `<span class="badge" style="background:#2F80ED; color:#fff; font-size:11px; padding:2px 6px; border-radius:3px; margin-left:6px;">一审</span>`;
  } else if (t.datasetType === 'industry_general') {
    borderColor = '#9B59B6'; // purple
    badgeClass = 'badge-purple';
    reviewStageBadge = `<span class="badge" style="background:#9B59B6; color:#fff; font-size:11px; padding:2px 6px; border-radius:3px; margin-left:6px;">二审</span>`;
  } else if (t.datasetType === 'industry_special') {
    borderColor = '#E67E22'; // orange
    badgeClass = 'badge-orange';
    expertBadge = `<span class="badge" style="background:#fff7ed; color:#E67E22; border:1px solid #ffedd5; font-size:11px; padding:2px 6px; border-radius:3px;">专家复核</span>`;
    reviewStageBadge = `<span class="badge" style="background:#E67E22; color:#fff; font-size:11px; padding:2px 6px; border-radius:3px; margin-left:6px;">二审</span>`;
  }

  // Determine button style and text based on status
  let btnHTML = '';
  let statusText = '';
  let statusColor = '';

  if (t.status === 'todo') {
    statusText = '待审核';
    statusColor = '#2F80ED'; // Blue
    btnHTML = `<button class="btn btnPrimary taskCardBtn" data-act="audit" data-task="${t.id}" style="background-color:#2F80ED; border-color:#2F80ED;">进入审核</button>`;
  } else if (t.status === 'recheck') {
    statusText = '复核中';
    statusColor = '#F59E0B'; // Orange
    btnHTML = `<button class="btn btnPrimary taskCardBtn" data-act="recheck" data-task="${t.id}" style="background-color:#F59E0B; border-color:#F59E0B;">进入复核</button>`;
  } else if (t.status === 'done') {
    statusText = '已完成';
    statusColor = '#27AE60'; // Green
    btnHTML = `<button class="btn btnPrimary taskCardBtn" data-act="view_report" data-task="${t.id}" style="background-color:#27AE60; border-color:#27AE60;">查看报告</button>`;
  }

  // Dataset type label style
  const dsTypeLabelStyle = `color:${borderColor}; background:rgba(0,0,0,0.02); border:1px solid ${borderColor}20; padding:2px 6px; border-radius:4px; font-size:12px;`;

  return `
    <div class="taskCard reviewerCard" data-task="${t.id}" style="border-left: 4px solid ${borderColor};">
      <div class="taskCardBody">
        <div class="taskCardMeta" style="display:flex; justify-content:space-between; align-items:center;">
          <span class="mono" style="font-size: 12px; color: var(--muted);">任务ID: ${t.id}</span>
          ${expertBadge}
        </div>
        <div class="taskCardTitle" style="margin-top:8px; display:flex; align-items:center;">
          ${escapeHTML(t.name)}
          ${reviewStageBadge}
        </div>
        <div class="taskCardInfo" style="margin-top:12px;">
          <div class="infoRow">
            <span class="label">关联质检任务</span>
            <span class="value">${escapeHTML(t.relatedQcTask)}</span>
          </div>
          <div class="infoRow">
            <span class="label">关联数据集</span>
            <span class="value">${escapeHTML(t.dataset)}</span>
          </div>
          <div class="infoRow">
            <span class="label">数据集类型</span>
            <span class="value"><span style="${dsTypeLabelStyle}">${datasetTypeText(t.datasetType)}</span></span>
          </div>
          <div class="infoRow">
            <span class="label">审核状态</span>
            <span class="value" style="color:${statusColor}; font-weight:600;">${statusText}</span>
          </div>
        </div>
      </div>
      <div class="taskCardActions" style="border-top:1px solid #f0f0f0; padding-top:12px; margin-top:12px;">
        ${btnHTML}
      </div>
    </div>
    `;
}

function datasetTypeText(type) {
  if (type === 'general') return '通识数据集';
  if (type === 'industry_general') return '行业通识数据集';
  if (type === 'industry_special') return '行业专识数据集';
  return '未知类型';
}


function wireTasksPage() {
  const role = String(state.currentUser?.role || 'annotator');

  // Reviewer View Logic
  if (role === 'reviewer') {
    // Status Filter
    $$('input[name="reviewerStatus"]').forEach(radio => {
      radio.addEventListener('change', () => {
        state.reviewerView.status = radio.value;
        renderCenterFlow();
      });
    });

    // Search
    const search = $('#reviewerSearch');
    if (search) {
      search.addEventListener('input', () => {
        state.reviewerView.q = search.value;
        renderCenterFlow();
      });
    }

    // Card Actions
    $$('.reviewerCard .taskCardBtn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.getAttribute('data-act');
        const taskId = btn.getAttribute('data-task');

        // Find task data
        const t = (state.tasks_reviewer || []).find(x => x.id === taskId);
        if (t) {
          state.activeReviewTaskId = t.id;
          // Mapping mock reviewer tasks to system tasks for demo redirection
          if (t.relatedQcTask) {
            const sysTask = state.tasks_inspector.find(x => x.name === t.relatedQcTask);
            if (sysTask && sysTask.relatedTask) state.activeTaskId = sysTask.relatedTask;
          }
        }

        if (act === 'audit') {
          // Go to QC Audit Page (Report Review)
          toast('success', '进入审核', '正在进入质检报告审核页...');
          setFlow('collab');
        } else if (act === 'recheck') {
          // Go to Recheck Page
          toast('success', '进入复核', '正在加载整改复核列表...');
          if (state.inspectorView) state.inspectorView.filterStatus = 'recheck';
          setFlow('collab');
        } else if (act === 'view_report') {
          // View Report (Archive)
          toast('success', '查看报告', '正在打开已归档报告...');
          setFlow('reports');
        }

      });
    });

    // Reviewer doesn't need the rest of the generic binding
    return;
  }

  // Handle radio button filter for card layout (Annotator/Inspector/Admin)
  $$('input[name="taskStatus"]').forEach(radio => {
    radio.addEventListener('change', () => {
      if (radio.checked) {
        state.tasksView.status = radio.value;
        renderCenterFlow();
      }
    });
  });

  // Handle task cards (Annotator/Inspector/Admin)
  $$('.taskCard').forEach(card => {
    if (card.classList.contains('reviewerCard')) return; // Skip reviewer cards handled above

    const taskId = card.getAttribute('data-task');
    const btns = card.querySelectorAll('.taskCardBtn');
    btns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = btn.getAttribute('data-act');
        const taskId = btn.getAttribute('data-task'); // ensure we get it from btn if needed

        // Check if it's an inspector task
        const inspTask = state.tasks_inspector ? state.tasks_inspector.find(t => t.id === taskId) : null;
        if (inspTask) {
          if (inspTask.relatedTask) state.activeTaskId = inspTask.relatedTask;
        } else {
          loadTask(taskId);
        }

        if (act === 'inspect' || act === 'recheck') {
          // Inspector Flow
          if (act === 'recheck') state.inspectorView.filterStatus = 'recheck';
          else state.inspectorView.filterStatus = 'todo';
          setFlow('collab');
        } else if (act === 'report') {
          setFlow('reports');
        } else if (act === 'config') {
          // Jump to project configuration page
          state.flow = 'project-config';
          if (state.projectConfigStore) {
            state.projectConfigStore.currentProject = 'project_a';
          }
          setDirty(true);
          renderAll();
          toast('success', '已跳转', '已进入项目配置页面');
        } else {
          // Annotator Flow
          setFlow('samples');
        }
      });
    });
  });


  const tasksStatus = $('#tasksStatus');
  if (tasksStatus) tasksStatus.value = state.tasksView.status;

  const tasksNew = $('#tasksNew');
  const tasksNewEmpty = $('#tasksNewEmpty');
  const tasksBatchAdjust = $('#tasksBatchAdjust');
  const tasksExportStats = $('#tasksExportStats');

  if (tasksNew) tasksNew.addEventListener('click', () => { openProjectWizardModal(); });
  if (tasksNewEmpty) tasksNewEmpty.addEventListener('click', () => { openProjectWizardModal(); });

  if (tasksBatchAdjust) tasksBatchAdjust.addEventListener('click', () => {
    const body = `
    <div class="kv" >
            <div class="k">范围</div><div class="v"><span class="badge">全任务</span></div>
            <div class="k">说明</div><div class="v"><span class="badge">批量调整状态/人员/优先级（原型演示）</span></div>
          </div >
    <div class="field" style="margin-top:10px;">
      <label>目标状态</label>
      <select id="adminBatchTaskStatus2"><option>进行中</option><option>验收中</option><option>已归档</option></select>
    </div>
  `;
    const actions = `
    <button class="btn btnPrimary" id = "adminBatchTaskOk2" type = "button" > 确认调整</button >
      <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
  `;
    openPlatformModal({ title: '批量调整任务', desc: '管理员批量管理（原型演示）', bodyHTML: body, actionsHTML: actions });
    const ok = $('#adminBatchTaskOk2');
    if (ok) ok.addEventListener('click', () => {
      const v = $('#adminBatchTaskStatus2') ? $('#adminBatchTaskStatus2').value : '进行中';
      state.tasks.forEach(t => { if (t && t.status === '草稿') t.status = v; });
      closePlatformModal();
      toast('success', '已调整', `已批量调整任务状态为：${v}（原型演示）`);
      renderCenterFlow();
      renderRightFlow();
    });
  });
  if (tasksExportStats) tasksExportStats.addEventListener('click', () => toast('success', '已导出', '已导出全角色任务统计（原型演示）'));

  const tasksBoard = $('#tasksBoard');
  if (tasksBoard) tasksBoard.addEventListener('click', () => openTaskBoardModal());

  const tasksSearch = $('#tasksSearch');
  if (tasksSearch) tasksSearch.addEventListener('input', () => {
    state.tasksView.q = tasksSearch.value;
    renderCenterFlow();
    renderRightFlow();
  });
  if (tasksStatus) tasksStatus.addEventListener('change', () => {
    state.tasksView.status = tasksStatus.value;
    renderCenterFlow();
    renderRightFlow();
  });

  $$('#tasksTable tbody tr').forEach(tr => {
    tr.addEventListener('click', (e) => {
      const actBtn = e.target.closest('button');
      const id = tr.getAttribute('data-task');
      loadTask(id);
      if (actBtn) {
        const act = actBtn.getAttribute('data-act');
        if (act === 'config') {
          state.flow = 'project-config';
          if (state.projectConfigStore) {
            state.projectConfigStore.currentProject = 'project_a';
          }
          setDirty(true);
          renderAll();
        }
        if (act === 'annotate') { setFlow('samples'); }
        if (act === 'qc') { state.taskDraft.step = 'review'; setFlow('collab'); }
        if (act === 'review') { state.taskDraft.step = 'arbit'; setFlow('collab'); }
      }
    });
  });
}

function openTaskBoardModal() {
  const t = activeTask();
  if (!t) { toast('error', '无法打开', '未找到任务'); return; }
  const total = Number(t?.stats?.total || 0) || 0;
  const done = Number(t?.stats?.done || 0) || 0;
  const passed = Number(t?.stats?.passed || 0) || 0;
  const rejected = Number(t?.stats?.rejected || 0) || 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const passRate = done ? Math.round((passed / done) * 100) : 0;

  const disp = dispatchStore();
  const ids = Object.keys(disp);
  const by = ids.reduce((acc, id) => {
    const a = disp[id]?.assignee || '未分配';
    acc[a] = (acc[a] || 0) + 1;
    return acc;
  }, {});
  const loadRows = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([a, c]) => {
    return `<tr ><td>${escapeHTML(a)}</td><td>${formatNum(c)}</td><td><span class="badge">${escapeHTML(c > 500 ? '高负载' : '正常')}</span></td></tr > `;
  }).join('') || `<tr > <td colspan="3" class="muted">暂无派单数据</td></tr > `;

  const plans = (t?.draft?.production?.queueAssignments || state.taskDraft.production?.queueAssignments || []).slice();
  const today = (() => {
    const d = new Date();
    return `${String(d.getMonth() + 1).padStart(2, '0')} -${String(d.getDate()).padStart(2, '0')} `;
  })();
  const overdue = plans.filter(p => p && p.deadline && String(p.deadline) < today);
  const overdueRows = overdue.slice(0, 10).map(p => `<tr ><td>${escapeHTML(p.assignee || '')}</td><td>${escapeHTML(`${p.start}-${p.end}`)}</td><td><span class="badge danger">逾期</span> <span class="badge">${escapeHTML(p.deadline || '')}</span></td></tr > `).join('') || ` <tr > <td colspan="3" class="muted">暂无逾期</td></tr > `;

  const body = `
    <div class="kv" >
          <div class="k">任务</div><div class="v"><span class="mono">${escapeHTML(t.id)}</span> ${escapeHTML(t.name || '')}</div>
          <div class="k">完成率</div><div class="v"><span class="badge primary">${pct}%</span> <span class="badge">${formatNum(done)}/${formatNum(total)}</span></div>
          <div class="k">质检通过率</div><div class="v"><span class="badge ${passRate >= 90 ? 'success' : 'warn'}">${passRate}%</span></div>
          <div class="k">打回</div><div class="v"><span class="badge danger">${formatNum(rejected)}</span></div>
        </div >
    <div class="split" style="margin-top:12px;">
      <div>
        <div class="cardTitle" style="font-size:14px;">人员负载（按派单量）</div>
        <div style="margin-top:10px;">
          <table class="table">
            <thead><tr><th>成员</th><th>已派单</th><th>负载</th></tr></thead>
            <tbody>${loadRows}</tbody>
          </table>
        </div>
      </div>
      <div>
        <div class="cardTitle" style="font-size:14px;">异常任务（逾期/打回回流）</div>
        <div style="margin-top:10px;">
          <table class="table">
            <thead><tr><th>成员</th><th>范围</th><th>状态</th></tr></thead>
            <tbody>${overdueRows}</tbody>
          </table>
        </div>
        <div class="cardDesc" style="display:block; margin-top:8px;">说明：打回样本会进入“返工队列”；逾期将建议触发提醒（原型演示）。</div>
      </div>
    </div>
  `;

  openPlatformModal({ title: '任务调度看板', desc: '进度动态监控 / 人员负载 / 异常闭环（原型演示）', bodyHTML: body });
}

function validateTaskDraftForPublish() {
  const t = activeTask();
  const errs = [];

  const ds = state.taskDraft.dataset;
  const anno = state.taskDraft.anno?.annotationType;
  const stdName = state.taskDraft.spec?.name;
  const stdVer = state.taskDraft.spec?.version;
  if (!ds) errs.push({ k: '核心参数', v: '未选择数据集' });
  if (!anno) errs.push({ k: '核心参数', v: '未选择标注类型' });
  if (!(stdName && stdVer)) errs.push({ k: '核心参数', v: '未绑定数据标准（名称/版本）' });

  const dsRef = state.taskDraft.dataSource?.id;
  if (!dsRef) errs.push({ k: '数据集接入', v: '未选择数据源（地址引用）' });
  if (dsRef) {
    const meta = getDataSourceById(dsRef);
    const st = meta?.conn?.status || 'unknown';
    if (st !== 'ok') errs.push({ k: '发布前验证', v: '数据源连接未通过（请先测试连接）' });
  }

  const input = normalizeInputType(t?.inputType || t?.draft?.inputType || state.taskDraft.inputType);
  const mod = moduleFromInputType(input);
  const at = String(anno || '');
  if (at.includes('分割') && mod === 'text') errs.push({ k: '工具适配', v: '文本模块不支持分割标注' });

  const prod = state.taskDraft.production || {};
  const annotators = parseUsers(prod.annotators);
  const reviewers1 = parseUsers(prod.reviewers1);
  const qcs = parseUsers(prod.qcs);
  const reviewLevel = String(prod.reviewLevel || '').trim();
  const needR2 = reviewLevel === '一审+二审';
  const reviewers2 = parseUsers(prod.reviewers2);
  if (!annotators.length) errs.push({ k: '角色绑定', v: '未绑定标注员' });
  if (!reviewers1.length) errs.push({ k: '角色绑定', v: '未绑定一审审核员' });
  if (needR2 && !reviewers2.length) errs.push({ k: '角色绑定', v: '未绑定二审审核员' });
  if (!qcs.length) errs.push({ k: '角色绑定', v: '未绑定质检员' });

  return errs;
}

function publishTaskDraft() {
  const errs = validateTaskDraftForPublish();
  if (errs.length) {
    openPublishValidationModal();
    return;
  }
  toast('success', '发布成功', '任务已下发，可进入标注执行（原型演示）');
  try { syncPrelabelAuto(); } catch { }
  const t = activeTask();
  if (t) {
    t.inputType = normalizeInputType(state.taskDraft.inputType);
    t.module = moduleFromInputType(t.inputType);
    t.annotationType = state.taskDraft.anno?.annotationType || t.annotationType;
    t.workMode = (state.taskDraft.anno && state.taskDraft.anno.prelabelEnabled) ? 'review_prelabel' : 'execute';
    state.module = t.module;
    t.draft = JSON.parse(JSON.stringify(state.taskDraft));
    t.draft.step = 'scene_data';
    if (t.status === '草稿') t.status = '进行中';
  }

  const prod = state.taskDraft.production || {};
  const users = Array.from(new Set([
    ...parseUsers(prod.annotators),
    ...parseUsers(prod.qcs),
    ...parseUsers(prod.reviewers1),
    ...parseUsers(prod.reviewers2)
  ]));
  pushNotification({
    type: 'publish',
    title: '任务已发布',
    desc: `任务：${state.taskDraft.dataset} · ${state.taskDraft.anno?.annotationType || ''}（${state.taskDraft.spec?.name || ''} ${state.taskDraft.spec?.version || ''}）`,
    taskId: t?.id || state.activeTaskId,
    users
  });

  setDirty(false);
  setFlow('annotate');
}


// ==================== TASK CARD MORE MENU ====================
window.openTaskMoreMenu = function (taskId, event) {
  event.stopPropagation();

  // Remove existing menu if any
  const existing = document.getElementById('taskMoreMenu');
  if (existing) existing.remove();

  const role = state.currentUser?.role || 'annotator';
  const isProjectLead = role === 'admin' || role === 'qc' || role === 'project_lead';

  const menuHTML = `
    <div id="taskMoreMenu" style="position:fixed;z-index:10000;background:#fff;border:1px solid #E2E8F0;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.15);min-width:180px;">
      ${isProjectLead ? `
        <div class="menuItem" onclick="jumpToProjectConfig('${taskId}')" style="padding:10px 16px;cursor:pointer;font-size:13px;color:#1E293B;border-bottom:1px solid #F1F5F9;">
          <span style="margin-right:8px;">⚙️</span> 跳转项目配置
        </div>
      ` : `
        <div class="menuItem" onclick="showNoPermissionTip()" style="padding:10px 16px;cursor:pointer;font-size:13px;color:#94A3B8;border-bottom:1px solid #F1F5F9;">
          <span style="margin-right:8px;">🔒</span> 跳转项目配置（无权限）
        </div>
      `}
      <div class="menuItem" onclick="viewTaskLog('${taskId}')" style="padding:10px 16px;cursor:pointer;font-size:13px;color:#1E293B;border-bottom:1px solid #F1F5F9;">
        <span style="margin-right:8px;">��</span> 查看任务日志
      </div>
      <div class="menuItem" onclick="refreshTaskStatus('${taskId}')" style="padding:10px 16px;cursor:pointer;font-size:13px;color:#1E293B;">
        <span style="margin-right:8px;">🔄</span> 刷新任务状态
      </div>
    </div>
    <style>
      .menuItem:hover {
        background: #F8FAFC;
      }
    </style>
  `;

  const menu = document.createElement('div');
  menu.innerHTML = menuHTML;
  document.body.appendChild(menu.firstElementChild);

  // Position menu near click
  const menuEl = document.getElementById('taskMoreMenu');
  const rect = event.target.getBoundingClientRect();
  menuEl.style.top = `${rect.bottom + 5}px`;
  menuEl.style.left = `${rect.left - 150}px`;

  // Close menu when clicking outside
  setTimeout(() => {
    document.addEventListener('click', function closeMenu(e) {
      if (!menuEl.contains(e.target)) {
        menuEl.remove();
        document.removeEventListener('click', closeMenu);
      }
    });
  }, 100);
};

window.jumpToProjectConfig = function (taskId) {
  // Close menu
  const menu = document.getElementById('taskMoreMenu');
  if (menu) menu.remove();

  // Navigate to project config
  state.flow = 'project-config';
  // Assume task belongs to project_a for demo
  if (state.projectConfigStore) {
    state.projectConfigStore.currentProject = 'project_a';
  }
  setDirty(true);
  renderAll();

  toast('success', '已跳转', '已进入项目配置页面');
};

window.showNoPermissionTip = function () {
  const menu = document.getElementById('taskMoreMenu');
  if (menu) menu.remove();

  alert('⚠️ 无项目配置权限\n\n仅项目负责人可访问项目配置页面\n\n请联系项目负责人进行配置');
};

window.viewTaskLog = function (taskId) {
  const menu = document.getElementById('taskMoreMenu');
  if (menu) menu.remove();

  alert(`📋 任务日志\n\n任务ID：${taskId}\n\n日志记录功能开发中...`);
};

window.refreshTaskStatus = function (taskId) {
  const menu = document.getElementById('taskMoreMenu');
  if (menu) menu.remove();

  toast('success', '已刷新', `任务 ${taskId} 状态已更新`);
  renderCenterFlow();
};
