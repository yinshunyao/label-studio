function buildSamplesHTML() {
  const t = activeTask();
  if (!t) return '<div class="emptyState">未找到任务信息</div>';

  const q = (state.samplesView.q || '').trim().toLowerCase();
  const st = state.samplesView.status || 'all';
  const viewMode = state.samplesView.viewMode || 'thumbnail';

  const total = t.stats.total || 100;
  const list = [];
  // Show first 60 for prototype demo
  const displayLimit = Math.min(total, 60);
  for (let i = 1; i <= displayLimit; i++) {
    const it = queueItemAt(i);

    // Status matching
    let matchStatus = false;
    if (st === 'all') matchStatus = true;
    else if (st === 'todo') matchStatus = (it.status === 'todo' || it.status === 'low' || it.status === 'review');
    else if (st === 'done') matchStatus = (it.status === 'done' || it.status === 'submitted' || it.status === 'passed');
    else if (st === 'rejected') matchStatus = (it.status === 'rejected');

    // Search matching
    const matchSearch = !q || it.id.toLowerCase().includes(q) || (it.title || '').toLowerCase().includes(q);

    if (matchStatus && matchSearch) {
      list.push(it);
    }
  }

  const itemsHTML = viewMode === 'thumbnail'
    ? buildSamplesGrid(list)
    : buildSamplesTable(list);

  return `
    <div class="samplesContainer">
      <div class="samplesTopHeader">
        <div class="breadcrumb">
          <span class="backBtn" id="btnBackToTasks">任务中心</span>
          <span class="sep">/</span>
          <span class="cur">${escapeHTML(t.name)}</span>
        </div>
        <div class="taskMetaInfo">
           <span class="label">关联数据集：</span>
           <span class="value">${escapeHTML(t.draft.dataset || '—')}</span>
        </div>
      </div>

      <div class="samplesFilterBar">
        <div class="filterGroup">
          <label>状态筛选</label>
          <div class="radioGroup">
            <label class="radioLabel">
              <input type="radio" name="sampleStatus" value="all" ${st === 'all' ? 'checked' : ''} />
              <span>全部</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="sampleStatus" value="todo" ${st === 'todo' ? 'checked' : ''} />
              <span>未标注</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="sampleStatus" value="done" ${st === 'done' ? 'checked' : ''} />
              <span>已标注</span>
            </label>
            <label class="radioLabel">
              <input type="radio" name="sampleStatus" value="rejected" ${st === 'rejected' ? 'checked' : ''} />
              <span>打回/草稿</span>
            </label>
          </div>
        </div>
        
        <div class="filterGroup searchGroup">
          <label>搜索样本</label>
          <input id="samplesSearch" class="searchInput" placeholder="搜索样本ID或名称" value="${escapeHTML(state.samplesView.q)}" />
        </div>

        <div class="filterGroup viewToggleGroup">
          <label>视图切换</label>
          <div class="viewToggle">
            <button class="viewBtn ${viewMode === 'thumbnail' ? 'active' : ''}" data-view="thumbnail" title="缩略图视图">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            </button>
            <button class="viewBtn ${viewMode === 'table' ? 'active' : ''}" data-view="table" title="表格视图">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
            </button>
          </div>
        </div>
      </div>

      <div class="samplesContent">
        ${itemsHTML}
      </div>
    </div>
  `;
}

function buildSamplesGrid(list) {
  if (list.length === 0) return '<div class="emptyState">无匹配样本</div>';

  return `
    <div class="samplesGrid">
      ${list.map(it => {
    const isAnnotated = ['done', 'submitted', 'passed'].includes(it.status);
    const isRejected = it.status === 'rejected';

    const statusText = isAnnotated ? '已标注' : isRejected ? '草稿/打回' : '未标注';
    const btnText = isAnnotated ? '编辑' : isRejected ? '继续标注' : '开始标注';
    const statusClass = isAnnotated ? 'success' : isRejected ? 'warn' : '';

    // Mock image based on type
    const t = activeTask();
    const type = normalizeInputType(t?.inputType || state.taskDraft.inputType);
    let previewHTML = '';
    if (type === 'cad') {
      previewHTML = `<div class="cad-preview-mock" style="background: #1e1e1e; color: #00ff00; font-family: monospace; display: flex; align-items: center; justify-content: center; height: 100%;">
            <svg viewBox="0 0 100 60" style="width: 80%; height: 80%; overflow: visible;">
              <rect x="10" y="10" width="80" height="40" stroke="currentColor" fill="none" stroke-width="0.5"/>
              <line x1="10" y1="10" x2="90" y2="50" stroke="currentColor" stroke-width="0.2" stroke-dasharray="2,2"/>
              <circle cx="50" cy="30" r="15" stroke="currentColor" fill="none" stroke-width="0.5"/>
            </svg>
          </div>`;
    } else if (type === 'bim') {
      previewHTML = `<div class="cad-preview-mock" style="background: #2c3e50; color: #ecf0f1; display: flex; align-items: center; justify-content: center; height: 100%;">
            <svg viewBox="0 0 100 100" style="width: 60%; height: 60%;">
               <path d="M50 10 L90 30 L90 70 L50 90 L10 70 L10 30 Z" fill="none" stroke="currentColor" stroke-width="2"/>
               <path d="M50 10 L50 90 M90 30 L10 30 M90 70 L10 70" stroke="currentColor" stroke-width="1" opacity="0.5"/>
            </svg>
          </div>`;
    } else if (type === 'text') {
      previewHTML = `<div class="cad-preview-mock" style="background: #f8f9fa; color: #333; padding: 10px; font-size: 10px; text-align: left; overflow: hidden; height: 100%;">
             <div style="font-weight: bold; margin-bottom: 4px;">工程合同摘要...</div>
             <div style="line-height: 1.4; opacity: 0.7;">${it.id}: 条条款款文字内容预览，用于演示工程文本实体识别任务中的样本列表展示效。</div>
           </div>`;
    } else {
      previewHTML = `<div class="cad-preview-mock" style="background: #f0f2f5; color: #999; display: flex; align-items: center; justify-content: center; height: 100%;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width: 32px; height: 32px; opacity: 0.5;">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21 15 16 10 5 21"/>
            </svg>
          </div>`;
    }

    return `
          <div class="sampleItem" data-sid="${it.id}">
            <div class="sampleThumb">
              ${previewHTML}
              <div class="sampleOverlay">
                <button class="btn btnPrimary miniBtn" data-act="annotate" data-sid="${it.id}">${btnText}</button>
              </div>
            </div>
            <div class="sampleInfo">
              <div class="sampleId mono">${it.id}</div>
              <div class="sampleStatus">
                <span class="statusDot ${it.status}"></span>
                <span class="statusLabel ${statusClass}">${statusText}</span>
              </div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
}

function buildSamplesTable(list) {
  if (list.length === 0) return '<div class="emptyState">无匹配样本</div>';

  return `
    <table class="samplesTable">
      <thead>
        <tr>
          <th>预览</th>
          <th>样本ID</th>
          <th>名称/描述</th>
          <th>标注状态</th>
          <th style="text-align:right;">操作</th>
        </tr>
      </thead>
      <tbody>
        ${list.map(it => {
    const isAnnotated = ['done', 'submitted', 'passed'].includes(it.status);
    const isRejected = it.status === 'rejected';

    const statusText = isAnnotated ? '已标注' : isRejected ? '草稿/打回' : '未标注';
    const btnText = isAnnotated ? '编辑' : isRejected ? '继续标注' : '开始标注';
    const statusClass = isAnnotated ? 'success' : isRejected ? 'warn' : '';

    return `
            <tr data-sid="${it.id}">
              <td style="width:80px;">
                <div class="tableThumbMock" style="background: #f0f0f0; height: 40px; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #999;">
                  Preview
                </div>
              </td>
              <td class="mono">${it.id}</td>
              <td>${escapeHTML(it.title || '样本内容预览...')}</td>
              <td>
                 <span class="statusDot ${it.status}"></span>
                 <span class="statusLabel ${statusClass}">${statusText}</span>
              </td>
              <td style="text-align:right;">
                <button class="btn btnPrimary ghost miniBtn" data-act="annotate" data-sid="${it.id}">${btnText}</button>
              </td>
            </tr>
          `;
  }).join('')}
      </tbody>
    </table>
  `;
}

function wireSamplesPage() {
  const container = $('.samplesContainer');
  if (!container) return;

  // Back button
  const back = $('#btnBackToTasks');
  if (back) back.onclick = () => setFlow('tasks');

  // Status Filter
  const radios = $$('input[name="sampleStatus"]');
  radios.forEach(r => {
    r.onchange = () => {
      state.samplesView.status = r.value;
      renderCenterFlow();
    };
  });

  // Search
  const search = $('#samplesSearch');
  if (search) {
    search.oninput = () => {
      state.samplesView.q = search.value;
      // debounce would be better but for prototype just delay or direct
      clearTimeout(window._sampleSearchTimer);
      window._sampleSearchTimer = setTimeout(() => {
        renderCenterFlow();
      }, 300);
    };
  }

  // View Toggle
  const viewBtns = $$('.viewToggle .viewBtn');
  viewBtns.forEach(b => {
    b.onclick = () => {
      state.samplesView.viewMode = b.getAttribute('data-view');
      renderCenterFlow();
    };
  });

  // Annotate buttons
  const annoBtns = $$('[data-act="annotate"]');
  annoBtns.forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const sid = btn.getAttribute('data-sid');
      enterAnnotation(sid);
    };
  });

  // Click on item to enter
  const items = $$('.sampleItem, .samplesTable tbody tr');
  items.forEach(item => {
    item.onclick = () => {
      const sid = item.getAttribute('data-sid');
      enterAnnotation(sid);
    }
  });
}

function enterAnnotation(sampleId) {
  const t = activeTask();
  if (!t) return;

  state.activeTaskId = t.id;
  state.queue.focusId = sampleId;

  // Set view to workspace directly when entering from list
  state.annotateView = 'workspace';

  setFlow('annotate');

  // Extra logic for annotator dispatch
  const mine = String(state.currentUser?.name || '');
  if (state.currentUser?.role === 'annotator' && mine) {
    const disp = dispatchStore();
    if (!disp[sampleId]) disp[sampleId] = { assignee: mine, time: Date.now() };
  }
}
