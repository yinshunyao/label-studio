function lifecycleHTML(activeFlow) {
  const af = String(activeFlow || state.flow);
  const role = String(state.currentUser?.role || '');
  return `
        <div class="lifecycle" id="lifecycleBar">
          ${LIFECYCLE_STAGES.map(s => {
    const on = s.flow === af;
    const text = (s.flow === 'collab' && role === 'reviewer') ? '审核发布' : s.t;
    return `<div class="stage ${on ? 'active' : ''}" data-flow="${s.flow}" role="button" tabindex="0"><span class="dot"></span><span>${text}</span></div>`;
  }).join('')}
        </div>
      `;
}

function wireLifecycleBar() {
  $$('#lifecycleBar .stage').forEach(el => {
    el.addEventListener('click', async () => {
      const f = el.getAttribute('data-flow');
      if (!f || f === state.flow) return;
      if (isMultiPage()) {
        const id = state.activeTaskId;
        const role = String(state.currentUser?.role || 'annotator');
        if (f === 'tasks') return navTo('index.html', { taskId: id, flow: 'tasks', role });
        if (f === 'data') return navTo('index.html', { taskId: id, flow: 'data', role });
        if (f === 'config') return navTo('task-config.html', { taskId: id, flow: 'config', role: 'admin', step: 'scene_data' });
        if (f === 'annotate') return navTo('task-annotate.html', { taskId: id, flow: 'annotate', role: 'annotator' });
        if (f === 'collab') {
          const isRev = role === 'reviewer';
          return navTo(isRev ? 'task-review.html' : 'task-qc.html', { taskId: id, flow: 'collab', role: (isRev ? 'reviewer' : 'qc'), step: (isRev ? 'review_todo' : 'queue') });
        }
        if (f === 'ai') return navTo('index.html', { taskId: id, flow: 'ai', role });
      }
      await guardedSwitch(() => setFlow(f), `跳转流程：${el.textContent.trim()}`);
    });
  });
}

function renderToolbox() {
  const moduleKey = (state.module && typeof TOOLBOX !== 'undefined' && TOOLBOX[state.module]) ? state.module : 'cad';
  if (state.module !== moduleKey) state.module = moduleKey;
  let groups = (typeof TOOLBOX !== 'undefined' ? TOOLBOX[moduleKey] : []) || [];

  if (groups.length === 0 && moduleKey === 'cad') {
    // Fallback
    groups = [{ group: 'Basic', items: [{ id: 'cad_rect', icon: 'rect', name: 'Rect' }] }];
  }

  if (state.flow === 'annotate' && moduleKey === 'cad' && typeof TOOLBOX !== 'undefined') {
    const coreIds = ['cad_rect', 'cad_poly', 'cad_component', 'cad_dim'];
    const allItems = (TOOLBOX.cad || []).flatMap(g => g.items || []);
    const coreItems = coreIds.map(id => allItems.find(x => x.id === id)).filter(Boolean);
    const moreBtn = { id: 'cad_more', name: (state.cadMoreOpen ? '收起' : '更多'), hint: '低频工具', kbd: '', icon: 'more' };
    const moreItems = allItems.filter(it => !coreIds.includes(it.id) && it.id !== 'cad_layers');
    const moreGroups = state.cadMoreOpen ? [
      { group: '更多', items: moreItems }
    ] : [];
    // Flatten for vertical toolbar
    groups = [{ group: 'Basic', items: [...coreItems, moreBtn] }, ...moreGroups, ...((state.cadMoreOpen) ? [{ group: 'Layers', items: [allItems.find(x => x.id === 'cad_layers')].filter(Boolean) }] : [])];
  }

  // Flatten logic for floating toolbar
  const flatItems = [];
  groups.forEach(g => {
    if (g.items) flatItems.push(...g.items);
  });

  // Filter for classification
  if (state.flow === 'annotate' && taskTypeKey(activeTask()) === 'classification') {
    const allowIds = (moduleKey === 'video') ? ['vid_play'] : (moduleKey === 'text') ? ['txt_class', 'txt_kw'] : null;
    if (allowIds) {
      const filtered = flatItems.filter(it => allowIds.includes(it.id));
      flatItems.length = 0;
      flatItems.push(...filtered);
    }
  }

  let wrap = $('#canvasToolbar');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.id = 'canvasToolbar';
    wrap.className = 'canvasToolbar';
    // Try to append to viewport
    const vp = $('#viewport');
    if (vp) vp.appendChild(wrap);
    else console.error('Viewport not found for toolbar');
  }
  if (!wrap) return;

  // Force styles to ensure visibility and valid sizing
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center'; // Prevent stretch
  wrap.style.zIndex = '999';
  wrap.style.position = 'absolute';
  wrap.style.left = 'auto'; // Move to right
  wrap.style.top = '50%';
  wrap.style.right = '20px'; // Move to right
  wrap.style.width = 'auto'; // Force auto
  wrap.style.transform = 'translateY(-50%)';

  if (!wrap.innerHTML) {
    wrap.style.minHeight = '60px'; // Reduced min height
    wrap.style.minWidth = '44px';
    wrap.style.background = 'var(--panel)';
    wrap.style.border = '1px solid var(--border)';
    wrap.style.borderRadius = '12px';
    wrap.style.boxShadow = 'var(--shadow)';
  }

  // Remove fallback valid check for now, just render
  const html = flatItems.map(it => {
    const active = state.activeTool === it.id;
    const danger = it.danger ? 'danger' : '';
    const expanded = it.expandable && isToolExpanded(it.id);
    const icon = (ICONS[it.icon] || ICONS.rect);

    return `
        <div class="toolItem ${active ? 'selected' : ''} ${expanded ? 'expanded' : ''}" data-tool="${it.id}" title="${it.name} ${it.kbd ? '(' + it.kbd + ')' : ''}">
           <div class="toolIcon" style="width:36px; height:36px; display:flex; align-items:center; justify-content:center; border-radius:6px; color:${danger ? 'var(--danger)' : 'var(--text1)'};">
             ${icon.replace('width="24"', 'width="20"').replace('height="24"', 'height="20"')}
           </div>
        </div>
      `;
  }).join('');

  // Add layers logic if needed
  // Layers logic was inline in previous implementation. 
  // Verified.cal toolbar usually doesn't show inline layers. Maybe a popup?
  // Previous logic:
  // const layersBlock = state.module === 'cad' && g.group === '工程专属' ? ...
  // For now, I will skip layers inline block or implement it as a popover if clicked.
  // The 'cad_layers' tool item is in the list.

  wrap.innerHTML = html;
  if (!html) {
    // Fallback visual for debugging
    wrap.innerHTML = '<div style="color:red; font-size:10px;">Empty Toolset</div>';
  }
  wireToolEvents(); // Wire needs update to target #canvasToolbar
}

function isToolExpanded(toolId) {
  return toolId === 'cad_layers' && state.module === 'cad' && state.activeTool === 'cad_layers';
}

function setActiveTool(toolId, toolName) {
  if (state.activeTool === toolId) {
    state.activeTool = null;
    state.activeToolName = '未选择';
    // Removed #activeToolName update
    renderToolbox();
    return;
  }
  state.activeTool = toolId;
  state.activeToolName = toolName;
  // Removed #activeToolName update
  renderToolbox();
  updateWorkspaceHint();
}

function setAnnotateMode(on) {
  const app = $('#app');
  if (!app) return;
  app.classList.toggle('mode-annotate', !!on);
  if (on) {
    // Sync UI with state
    setPropFloatOpen(state.propFloatOpen);
    renderToolbox(); // Ensure left toolbox is rendered

    // Auto-select component annotation tool (following LabelStudio pattern)
    if (!state.activeTool) {
      setActiveTool('component', '构件标注');
    }
  }
}

function setLeftCollapsed(v) {
  state.leftCollapsed = !!v;
  const left = $('#left');
  if (!left) return;
  left.classList.toggle('collapsed', state.leftCollapsed);
}

function applyPropFloatPos() {
  // Logic deprecated: CSS handles flex layout now
}

function setPropFloatOpen(v) {
  state.propFloatOpen = !!v;
  const right = $('#rightWrap'); // Use rightWrap instead of propPanel for collapsing

  if (right) {
    right.classList.toggle('collapsed', !state.propFloatOpen); // Collapsed if NOT open
  }

  // Toggle Float Dock visibility (visible when panel is collapsed)
  const dock = $('#floatDock');
  if (dock) {
    dock.classList.toggle('visible', !state.propFloatOpen);
  }

  // Ensure toolbar doesn't need shift
  const tb = $('#canvasToolbar');
  if (tb) tb.classList.remove('withPropPanel');

  if (state.propFloatOpen) {
    // Also toggle floatOpen on panel for compatibility if needed (CSS uses rightWrap.collapsed mostly)
    const p = $('#propPanel');
    if (p) p.classList.add('floatOpen');
    renderPanel();
  } else {
    const p = $('#propPanel');
    if (p) p.classList.remove('floatOpen');
  }
}

function wireToolEvents() {
  $$('.toolItem', $('#canvasToolbar')).forEach(el => {
    el.addEventListener('click', async () => {
      const toolId = el.getAttribute('data-tool');
      // Tool name in title now
      const toolName = el.getAttribute('title').split(' ')[0];

      if (state.flow === 'annotate' && taskTypeKey(activeTask()) === 'classification') {
        const allow = (state.module === 'text')
          ? ['txt_class', 'txt_kw'].includes(String(toolId || ''))
          : ['vid_play', 'vid_prev', 'vid_next'].includes(String(toolId || ''));
        if (!allow) {
          toast('error', '无需选择工具', '该任务为分类任务，请在右侧选择分类');
          return;
        }
      }

      await guardedSwitch(() => {
        if (toolId === 'cad_more') {
          state.cadMoreOpen = !state.cadMoreOpen;
          renderToolbox();
          return;
        }
        setActiveTool(toolId, toolName);
        if (toolId === 'cad_delete') {
          if (state.activeAnnoId) {
            deleteActiveAnno();
          } else {
            toast('error', '未选中标注', '请先在工作区点击一个标注，再执行删除');
          }
        }
        if (toolId === 'vid_play') togglePlay();
        if (toolId === 'vid_prev') stepFrame(-1);
        if (toolId === 'vid_next') stepFrame(1);
        if (toolId === 'txt_kw') generateKeywords();
      }, `切换工具：${toolName}`);

      if (toolId === 'cad_layers') {
        // el.classList.toggle('expanded');
        // Handle layer toggle in a modal or popover for vertical toolbar?
        // For now just toggle a simple state or toast
        toast('info', '图层控制', '（垂直工具栏暂不支持内嵌图层面板，请使用右侧属性面板或快捷键）');
      }
    });
  });

  // Switch logic removed from toolbox, might need a popover. 
  // For now no .switch elements in #canvasToolbar
}

function setModule(moduleKey) {
  state.module = moduleKey;
  const meta = MODULE_META[moduleKey];
  const annotate = state.flow === 'annotate';
  if (annotate) {
    const t = (typeof activeTask === 'function') ? activeTask() : null;
    const ds = (t && t.draft && t.draft.dataset) ? t.draft.dataset : meta.dataset;
    state.taskDraft.dataset = ds;
    $('#brandDatasetName').textContent = ds;
    $('#brandDatasetName').setAttribute('title', ds);
    $('#dataType').textContent = meta.type;
    $('#progressLabel').textContent = '进度';
    $('#progressText').textContent = meta.progress;
  }

  $$('#dataTabs button').forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-module') === moduleKey ? 'true' : 'false'));

  if (!annotate) {
    const bv = $('#bimViewTabs'); if (bv) bv.style.display = 'none';
    const vb = $('#videoBar'); if (vb) vb.style.display = 'none';
    const zp = $('#zoomPill'); if (zp) zp.style.display = 'inline-flex';
    return;
  }

  const k = taskTypeKey(activeTask());
  const initialTool = (k === 'classification') ? ({
    cad: { id: 'cad_rect', name: '矩形框' },
    bim: { id: 'bim_box', name: '3D立方体框选' },
    video: { id: 'vid_play', name: '播放/暂停' },
    text: { id: 'txt_class', name: '分类标注' }
  }[moduleKey]) : (k === 'segmentation' ? ({
    cad: { id: 'cad_poly', name: '多边形' },
    bim: { id: 'bim_poly', name: '3D点集轮廓' },
    video: { id: 'vid_poly', name: '轮廓分割' },
    text: { id: 'txt_entity', name: '实体标注' }
  }[moduleKey]) : ({
    cad: { id: 'cad_rect', name: '矩形框' },
    bim: { id: 'bim_box', name: '3D立方体框选' },
    video: { id: 'vid_seq', name: '时序框选' },
    text: { id: 'txt_entity', name: '实体标注' }
  }[moduleKey]));

  state.activeAnnoId = null;
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;
  applyTransform();

  setActiveTool(initialTool.id, initialTool.name);

  const bv = $('#bimViewTabs'); if (bv) bv.style.display = (moduleKey === 'bim') ? 'flex' : 'none';
  const vb = $('#videoBar'); if (vb) vb.style.display = (moduleKey === 'video') ? 'flex' : 'none';
  const zp = $('#zoomPill'); if (zp) zp.style.display = (moduleKey === 'text') ? 'none' : 'inline-flex';

  renderWorkspace();
  renderPanel();
  updateWorkspaceHint();
}

function setFlow(flowKey) {
  if (state.flow === flowKey) return;
  if (flowKey === 'default') flowKey = 'annotate';
  if (flowKey === 'publish') {
    flowKey = 'collab';
    state.taskDraft.step = 'release';
  }
  const cur = (typeof activeTask === 'function') ? activeTask() : null;
  if (cur) {
    ensureTaskStores(cur.id);
    cur.draft = JSON.parse(JSON.stringify(state.taskDraft));
    cur.module = state.module;
  }
  state.flow = flowKey;
  $$('#flowTabs button').forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-flow') === flowKey ? 'true' : 'false'));

  try { syncTopBarVisibility(); } catch { }

  const annotate = flowKey === 'annotate';
  setAnnotateMode(annotate);
  if (annotate) {
    const t = activeTask();
    if (t) {
      const input = normalizeInputType(t?.inputType || t?.draft?.inputType || state.taskDraft.inputType);
      state.module = t.module || moduleFromInputType(input);
    }

    try { syncPrelabelAuto(); } catch { }

    setLeftCollapsed(false);
    setPropFloatOpen(false);

    const hasFocus = !!(state.queue && state.queue.focusId);
    state.annotateView = hasFocus ? 'workspace' : 'worklist';
  } else {
    setLeftCollapsed(false);
  }

  if (flowKey === 'config') {
    state.taskDraft.step = normalizeConfigStep(state.taskDraft.step);
  }

  if (flowKey === 'collab') {
    const role = String(state.currentUser?.role || 'annotator');
    const ok = (role === 'reviewer')
      ? ['review_todo', 'review_handle', 'review_publish'].includes(String(state.taskDraft.step || ''))
      : ['rules', 'queue', 'fix', 'release'].includes(state.taskDraft.step);
    if (!ok) state.taskDraft.step = (role === 'reviewer') ? 'review_todo' : 'queue';

    const m = collabMetrics();
    if (!state.taskDraft.collab) state.taskDraft.collab = {};
    state.taskDraft.collab.queuePending = m.pending;
    state.taskDraft.collab.queuePassed = m.passed;
    state.taskDraft.collab.queueRejected = m.rejected;
    state.taskDraft.collab.arbitrationPending = m.arbitrationPending;
  }

  if (flowKey === 'ai') {
    const ok = ['pre', 'batch', 'hotkey', 'synth'].includes(state.taskDraft.step);
    if (!ok) state.taskDraft.step = 'pre';
  }

  if (flowKey === 'data') {
    const ok = ['search', 'edit', 'clean', 'ver', 'reuse', 'vendor', 'security', 'settle'].includes(state.taskDraft.step);
    if (!ok) state.taskDraft.step = 'search';

    if (!state.dataAssetTab) state.dataAssetTab = 'source';
  }



  const meta = FLOW_META[flowKey] || FLOW_META.annotate;
  const role = String(state.currentUser?.role || '');
  const title = (flowKey === 'collab' && role === 'reviewer') ? '审核发布' : meta.title;
  $('#dataType').textContent = title;

  const crumb = $('#crumb');
  if (flowKey === 'tasks' || flowKey === 'hq_ext') {
    if (crumb) crumb.style.display = 'none';
  } else {
    if (crumb) crumb.style.display = 'flex';
    $('#progressLabel').textContent = meta.label || '';
    $('#progressText').textContent = meta.value || '';
  }

  $('#workspaceHeader').style.display = annotate ? 'flex' : 'none';
  $('#dataTabs').style.display = 'none'; // annotate ? 'inline-flex' : 'none';
  $('#videoBar').style.display = (annotate && state.module === 'video') ? 'flex' : 'none';

  if (annotate) {
    const t = activeTask();
    if (t && t.workMode === 'review_prelabel') {
      state.queue.status = 'review';
    }
  }

  if (flowKey === 'annotate') {
    try {
      const seen = localStorage.getItem('mm_anno_guide_seen') === '1';
      if (!seen) {
        $('#annoGuideMask').style.display = 'flex';
      }
    } catch { }
  }

  try { renderLeftFlow(); } catch (err) { console.error('[flow] renderLeftFlow failed', err); }

  if (state.flow === 'settings') {
    if (typeof buildSettingsHTML === 'function') {
      $('#center').innerHTML = buildSettingsHTML();
      if (typeof wireSettingsPage === 'function') wireSettingsPage();
    } else {
      $('#center').innerHTML = '<div class="main" style="padding:20px;">系统设置模块加载失败</div>';
    }
  } else {
    try { renderCenterFlow(); } catch (err) { console.error('[flow] renderCenterFlow failed', err); }
  }

  try { renderRightFlow(); } catch (err) { console.error('[flow] renderRightFlow failed', err); }

  if (flowKey === 'annotate' && state.annotateView !== 'worklist') {
    try {
      setPageMode(false);
      renderWorkspace();
      setTimeout(renderToolbox, 10); // Force render toolbox after DOM update
    } catch (err) {
      console.error('[flow] annotate fallback renderWorkspace failed', err);
    }
  }
}

function setPageMode(on) {
  const wrap = $('#canvasWrap');
  if (!wrap) return; // Exit early if canvasWrap doesn't exist

  const annoLayer = $('#annoLayer');
  const vAnno = $('#vectorAnnoLayer');
  const vDraft = $('#vectorDraftLayer');
  const ai = $('#aiLayer');
  const snap = $('#snapHint');
  if (on) {
    wrap.classList.add('pageMode');
    wrap.style.transform = 'none';

    if (annoLayer) { annoLayer.style.display = 'none'; annoLayer.style.pointerEvents = 'none'; }
    if (vAnno) { vAnno.style.display = 'none'; vAnno.style.pointerEvents = 'none'; }
    if (vDraft) { vDraft.style.display = 'none'; vDraft.style.pointerEvents = 'none'; }
    if (ai) { ai.style.display = 'none'; ai.style.pointerEvents = 'none'; }
    if (snap) snap.style.display = 'none';
    // Do NOT hide canvasToolbar
  } else {
    wrap.classList.remove('pageMode');
    wrap.style.transform = `scale(${state.zoom}) translate(${state.panX}px, ${state.panY}px)`;

    if (annoLayer) { annoLayer.style.display = 'block'; annoLayer.style.pointerEvents = 'auto'; }
    if (vAnno) { vAnno.style.display = 'block'; vAnno.style.pointerEvents = 'auto'; }
    if (vDraft) { vDraft.style.display = 'block'; vDraft.style.pointerEvents = 'none'; }
    if (ai) { ai.style.display = 'block'; ai.style.pointerEvents = 'auto'; }
  }
}

function renderLeftFlow() {
  const role = String(state.currentUser?.role || 'annotator');
  const left = $('#left');
  if (!left) return;

  // Hide left panel for annotators in task center or samples view
  // Also hide for inspector/reviewer/admin in task center or collab flow
  // Also hide for reports flow (full-width layout)
  if ((state.flow === 'tasks' || state.flow === 'samples') && role === 'annotator') {
    if (left) left.style.display = 'none';
    return;
  } else if ((state.flow === 'tasks' || state.flow === 'collab') && (role === 'inspector' || role === 'qc' || role === 'reviewer' || role === 'admin')) {
    if (left) left.style.display = 'none';
    return;
  } else if (state.flow === 'reports') {
    if (left) left.style.display = 'none';
    return;
  } else {
    if (left) left.style.display = '';
  }

  if (state.flow === 'annotate') {
    $('#toolbox').innerHTML = `
          <div class="queuePanel panel" style="box-shadow:none; border-radius:16px; height:100%; display:flex; flex-direction:column;">
            <div class="panelHeader">
              <div class="h">
                <div class="t">数据队列</div>
              </div>
            </div>
            <div class="panelBody" style="flex:1; display:flex; flex-direction:column; overflow:hidden;">
              <div style="margin-bottom:10px; display:flex; flex-direction:column; gap:8px;">
                <div class="field" style="margin:0;">
                  <label>状态</label>
                  <select id="qStatus">
                    <option value="todo">未标注</option>
                    <option value="done">已标注</option>
                    <option value="review">待审核</option>
                    <option value="low">低置信度</option>
                    <option value="all">全部</option>
                  </select>
                </div>
                <div class="field" style="margin:0;">
                   <input id="q// Search result placeholder="搜索样本ID" />
                </div>
              </div>

              <div class="queueList" id="queueList" style="flex:1; overflow-y:auto;"><div class="queueListInner" id="queueListInner"></div></div>

              <div class="queueFooter" style="margin-top:10px;">
                <div class="queuePager">
                  <button class="miniBtn" id="qPrev" type="button">Prev</button>
                  <span class="muted" id="qPageText" style="font-size:12px;">-</span>
                  <button class="miniBtn" id="qNext" type="button">Next</button>
                </div>
              </div>
            </div>
          </div>
        `;
    renderAnnotateQueue();
    wireAnnotateQueue();
    // renderToolbox(); // Moved to renderCenterFlow or called updates target there. 
    // Actually renderToolbox logic targets #canvasToolbar now, so calling it here is fine IF #canvasToolbar exists.
    // But renderLeftFlow runs BEFORE renderCenterFlow? No, usually center renders then right then left?
    // In setFlow: renderCenterFlow(), renderRightFlow(), renderLeftFlow().
    // So #center (and #canvasToolbar) should exist.
    renderToolbox();
    sanitizeDeliveryDOM($('#left'));
    return;
  }

  if (state.flow === 'tasks') {
    // role already declared at top of function
    $('#toolbox').innerHTML = `
          <div class="panel" style="box-shadow:none; border-radius:16px;">
            <div class="panelHeader">
              <div class="h">
                <div class="t">任务中心</div>
                <div class="d">多任务创建、筛选、进入生产</div>
              </div>
            </div>
            <div class="panelBody">
              <div class="kv">
                <div class="k">任务数</div><div class="v"><span class="badge">${state.tasks.length}</span></div>
                <div class="k">进行中</div><div class="v"><span class="badge warn">${state.tasks.filter(t => t.status === '进行中').length}</span></div>
                <div class="k">草稿</div><div class="v"><span class="badge">${state.tasks.filter(t => t.status === '草稿').length}</span></div>
              </div>
              <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
                ${(role === 'admin') ? `
                  <button class="btn btnSecondary" id="btnTaskNew" type="button">新建管理任务</button>
                  <button class="btn btnPrimary" id="btnTaskBatchAdjust" type="button">批量调整任务</button>
                  <button class="btn btnGhost" id="btnTaskExportStats" type="button">导出全角色任务统计</button>
                  <button class="btn btnGhost" id="btnTaskLoad" type="button">查看任务负载</button>
                  <div style="width:100%; height:1px; background:var(--border); margin:10px 0;"></div>
                  <button class="btn btnGhost" id="btnSettings" type="button" style="width:100%; justify-content:flex-start;">⚙️ 系统设置 (用户/权限)</button>
                ` : `
                  <button class="btn btnSecondary" id="btnTaskNew" type="button">新建任务</button>
                  <button class="btn btnGhost" id="btnTaskClone" type="button">复制当前</button>
                `}
              </div>
            </div>
          </div>
        `;

    const btnTaskNew = $('#btnTaskNew');
    const btnTaskClone = $('#btnTaskClone');
    const btnTaskBatchAdjust = $('#btnTaskBatchAdjust');
    const btnTaskExportStats = $('#btnTaskExportStats');
    const btnTaskLoad = $('#btnTaskLoad');
    if (btnTaskNew) btnTaskNew.addEventListener('click', () => {
      // Open project creation wizard in modal
      openProjectWizardModal();
    });
    if (btnTaskClone) btnTaskClone.addEventListener('click', () => { cloneActiveTask(); renderCenterFlow(); renderRightFlow(); toast('success', '已复制', '已复制当前任务（原型演示）'); });
    if (btnTaskBatchAdjust) btnTaskBatchAdjust.addEventListener('click', () => {
      const body = `
            <div class="kv">
              <div class="k">范围</div><div class="v"><span class="badge">全任务</span></div>
              <div class="k">操作</div><div class="v"><span class="badge">批量调整状态/负责人/优先级（原型演示）</span></div>
            </div>
            <div class="field" style="margin-top:10px;">
              <label>目标状态</label>
              <select id="adminBatchTaskStatus"><option>进行中</option><option>验收中</option><option>已归档</option></select>
            </div>
          `;
      const actions = `
            <button class="btn btnPrimary" id="adminBatchTaskOk" type="button">确认调整</button>
            <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
          `;
      openPlatformModal({ title: '批量调整任务', desc: '管理员批量管理（原型演示）', bodyHTML: body, actionsHTML: actions });
      const ok = $('#adminBatchTaskOk');
      if (ok) ok.addEventListener('click', () => {
        const v = $('#adminBatchTaskStatus') ? $('#adminBatchTaskStatus').value : '进行中';
        state.tasks.forEach(t => { if (t && t.status === '草稿') t.status = v; });
        closePlatformModal();
        toast('success', '已调整', `已批量调整任务状态为：${v}（原型演示）`);
        renderCenterFlow();
        renderRightFlow();
      });
    });
    if (btnTaskExportStats) btnTaskExportStats.addEventListener('click', () => {
      toast('success', '已导出', '已导出全角色任务统计（原型演示）');
    });
    if (btnTaskLoad) btnTaskLoad.addEventListener('click', () => openTaskBoardModal());

    const btnSettings = $('#btnSettings');
    if (btnSettings) {
      btnSettings.addEventListener('click', () => {
        setFlow('settings');
      });
    }

    return;
  }


  // role already declared at top of function
  if (state.flow === 'collab' && role === 'reviewer') {
    const ok = ['review_todo', 'review_handle', 'review_publish'].includes(String(state.taskDraft.step || ''));
    if (!ok) state.taskDraft.step = 'review_todo';
  }

  if (state.flow === 'collab' && role === 'qc') {
    const ok = ['queue', 'fix'].includes(String(state.taskDraft.step || ''));
    if (!ok) state.taskDraft.step = 'queue';
  }



  const steps = {
    config: [
      { id: 'scene_data', t: '核心配置', d: '必选：数据集 + 标注类型 + 数据标准' },
      { id: 'assignments', t: '任务分配', d: '选定项目成员 + 数据分发' },
      { id: 'qc_rules', t: '质检规则', d: '配置抽检比例与验收阈值' },
      { id: 'review_rules', t: '审核规则', d: '配置审核流程与通过标准' }
    ],
    collab: (role === 'reviewer') ? [
      { id: 'review_todo', t: '审核待办', d: '处理待审核→通过/打回质检→发布确认' },
      { id: 'review_handle', t: '审核处理', d: '对质检结果做最终审核并沉淀结论' },
      { id: 'review_publish', t: '发布确认', d: '确认发布并入库到高质量数据集' }
    ] : (role === 'qc') ? [
      { id: 'queue', t: '抽检队列', d: '查看样本→判断→通过/打回（必填原因）' },
      { id: 'fix', t: '整改复检', d: '对比整改前后→复检通过/再次打回' }
    ] : [
      { id: 'rules', t: '规则预设', d: '来自任务配置的验收规则与阈值' },
      { id: 'queue', t: '抽检队列', d: '按比例抽检，准确率阈值判定' },
      { id: 'fix', t: '整改复检', d: '打回整改/复检关闭' },
      { id: 'release', t: '冻结发布', d: '冻结版本/导出/入高质量数据集' }
    ],
    ai: [
      { id: 'pre', t: '场景化预标注', d: '构件/隐患/碰撞点候选' },
      { id: 'batch', t: '批量与联想', d: '复制标注/智能联想' },
      { id: 'hotkey', t: '快捷键', d: '按角色自定义' },
      { id: 'synth', t: '自动数据合成', d: 'QA/JSONL导出' }
    ],
    data: [
      { id: 'sources', t: '数据源管理', d: '分组关联/连接校验/权限隔离' },
      { id: 'standards', t: '数据标准管理', d: '版本管理/联动校验/关联展示' },
      { id: 'datasets', t: '数据集管理', d: '分组管理/质量评估/项目分配' }
    ],
    hq_dataset: [
      { id: 'library', t: '数据集库', d: '高质量成果数据集/授权/导出' },
      { id: 'requests', t: '数据使用申请管理', d: '审批外部/内部团队申请' }
    ],
    settings: [
      { id: 'users', t: '用户成员管理', d: '账号/组织角色' },
      { id: 'roles', t: '角色管理', d: '角色定义/分层' },
      { id: 'permissions', t: '权限管理', d: '组织/项目权限矩阵' },
      { id: 'org_config', t: '组织配置', d: '资源分组/全局规则' },
      { id: 'quality_benchmarks', t: '质量基准库', d: '全局评估基准' }
    ],
    'project-config': [
      { id: 'basic', t: '基础信息', d: '项目状态/描述/关联资源' },
      { id: 'members', t: '成员管理', d: '添加成员/角色分配' },
      { id: 'workflow', t: '审核流程配置', d: '审核模式/人员分配' },
      { id: 'quality', t: '质量管控', d: '质量分数/抽样比例' },
      { id: 'rules', t: '任务规则配置', d: '任务分配/优先级' }
    ]
  }[state.flow] || [];

  const active = (state.flow === 'config') ? normalizeConfigStep(state.taskDraft.step)
    : (state.flow === 'data') ? state.dataAssetTab
      : (state.flow === 'hq_dataset') ? state.hqDatasetTab
        : (state.flow === 'settings') ? (state.settingsTab || 'users')
          : (state.flow === 'project-config') ? (state.projectConfigStore?.activeTab || 'basic')
            : state.taskDraft.step;
  const isCollab = state.flow === 'collab';
  const collabOrder = (isCollab && role === 'reviewer') ? ['review_todo', 'review_handle', 'review_publish']
    : (isCollab && role === 'qc') ? ['queue', 'fix']
      : ['rules', 'queue', 'fix', 'release'];
  const activeIdx = isCollab ? Math.max(0, collabOrder.indexOf(active)) : -1;
  const qc = (isCollab && role === 'qc') ? qcState() : null;
  const qcFixPending = (qc && Array.isArray(qc.rfs)) ? qc.rfs.some(x => x && (x.status !== 'closed')) : false;
  const maxUnlockedIdx = (() => {
    if (!isCollab) return activeIdx;
    if (role !== 'reviewer') return activeIdx;
    const rm = reviewerMetrics();
    if (rm.pending <= 0 && rm.doing <= 0 && rm.passRate >= 0.9) return 2;
    if (rm.pending <= 0) return 1;
    return 0;
  })();

  $('#toolbox').innerHTML = `
        <div class="panel" style="box-shadow:none; border-radius:16px;">
          <div class="panelHeader">
            <div class="h">
              <div class="t">${state.flow === 'config' ? '任务配置向导'
      : state.flow === 'collab' ? (role === 'reviewer' ? '审核发布' : '质检审核')
        : state.flow === 'ai' ? 'AI提效'
          : state.flow === 'hq_dataset' ? '高质量数据集'
            : state.flow === 'settings' ? '系统设置'
              : state.flow === 'project-config' ? '项目配置'
                : '数据资产'
    }</div>
              <div class="d">${state.flow === 'config' ? ''
      : state.flow === 'collab' ? (role === 'reviewer' ? '审核待办/结果判定/发布确认' : (role === 'qc' ? '抽检队列/整改复检（执行质检闭环）' : '抽检队列/整改复检'))
        : state.flow === 'ai' ? '帮人省时间'
          : state.flow === 'hq_dataset' ? '成果数据集管理/授权/申请审批'
            : state.flow === 'settings' ? '用户管理/角色权限/系统配置'
              : state.flow === 'project-config' ? '基础信息/成员/审核流程/质量管控'
                : '数据源/数据集/标准'
    }</div>
            </div>
          </div>
          <div class="panelBody">
            <div class="stepper" id="flowStepper">
              ${steps.map((s, i) => `
                ${(() => {
        const idx = isCollab ? collabOrder.indexOf(s.id) : i;
        const isActive = active === s.id;
        const done = isCollab ? (idx > -1 && idx < activeIdx) : false;
        const locked = isCollab ? (idx > -1 && idx > (role === 'reviewer' ? maxUnlockedIdx : activeIdx)) : false;
        const canUse = !isCollab ? true : (
          (role === 'qc') ? (s.id === 'queue' || (s.id === 'fix' && qcFixPending))
            : (role === 'reviewer') ? (s.id === 'review_todo' || s.id === 'review_handle' || s.id === 'review_publish')
              : true
        );
        const disabled = isCollab && (locked || !canUse);
        return `
                    <div class="step ${isActive ? 'active' : ''}" data-step="${s.id}" role="button" tabindex="0" style="${disabled ? 'opacity:.55; pointer-events:none;' : ''}">
                      <div class="n">${i + 1}</div>
                      <div>
                        <div class="t">${s.t}</div>
                        <div class="d">${s.d}</div>
                      </div>
                    </div>
                  `;
      })()}
              `).join('')}
            </div>
          </div>
        </div>
      `;

  $$('#flowStepper .step').forEach(el => {
    el.addEventListener('click', () => {
      const next = el.getAttribute('data-step');
      if (state.flow === 'collab') {
        const role = String(state.currentUser?.role || 'annotator');
        if (role === 'qc' && !(next === 'queue' || next === 'fix')) {
          toast('error', '权限不足', '质检员仅可操作“抽检队列/整改复检”');
          return;
        }
        if (role === 'reviewer' && !(next === 'review_todo' || next === 'review_handle' || next === 'review_publish')) {
          toast('error', '权限不足', '审核员仅可操作“审核待办/审核处理/发布确认”');
          return;
        }
      }
      if (state.flow === 'data') {
        state.dataAssetTab = next;
        if (state.dataAssetTab === 'govern') {
          const ok = ['search', 'edit', 'clean', 'ver', 'reuse', 'vendor', 'security', 'settle'].includes(state.taskDraft.step);
          if (!ok) state.taskDraft.step = 'search';
        }
      } else if (state.flow === 'hq_dataset') {
        state.hqDatasetTab = next;
      } else if (state.flow === 'settings') {
        console.log('[Settings] Switching tab to:', next);
        state.settingsTab = next;
      } else if (state.flow === 'project-config') {
        if (state.projectConfigStore) {
          state.projectConfigStore.activeTab = next;
        }
      } else {
        state.taskDraft.step = (state.flow === 'config') ? normalizeConfigStep(next) : next;
      }
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });
  });

  sanitizeDeliveryDOM($('#left'));
}


function renderCenterFlow() {
  if (state.flow === 'annotate') {
    const wsHeader = $('#workspaceHeader');
    if (state.annotateView === 'worklist') {
      if (wsHeader) wsHeader.style.display = 'none';
      setPageMode(true);
      const content = $('#canvasContent');
      const annoLayer = $('#annoLayer');
      content.innerHTML = '';
      annoLayer.innerHTML = '';
      const page = document.createElement('div');
      page.className = 'page';
      page.innerHTML = buildAnnotateWorklistHTML();
      content.appendChild(page);
      wireAnnotateWorklist();
    } else {
      if (wsHeader) wsHeader.style.display = 'flex';
      setPageMode(false);
      applyTaskTypeTooling();
      renderWorkspace();
    }
    sanitizeDeliveryDOM($('#center'));
    return;
  }

  const h = $('#workspaceHeader');
  if (h) h.style.display = 'none';
  setPageMode(true);
  const content = $('#canvasContent');
  const annoLayer = $('#annoLayer');

  // Clear existing content if elements exist
  if (content) content.innerHTML = '';
  if (annoLayer) annoLayer.innerHTML = '';

  const page = document.createElement('div');
  page.className = 'page';
  page.innerHTML = (state.flow === 'tasks') ? buildTasksHTML()
    : (state.flow === 'samples') ? buildSamplesHTML()
      : (state.flow === 'config') ? buildConfigHTML()
        : (state.flow === 'collab') ? buildCollabHTML()
          : (state.flow === 'reports') ? (typeof buildReportsHTML === 'function' ? buildReportsHTML() : 'Reports module missing')
            : (state.flow === 'ai') ? buildAIHTML()
              : (state.flow === 'data') ? buildDataHTML()
                : (state.flow === 'project-config') ? (typeof buildProjectConfigHTML === 'function' ? buildProjectConfigHTML() : 'Project Config module missing')
                  : (state.flow === 'hq_dataset') ? (typeof buildHQDatasetHTML === 'function' ? buildHQDatasetHTML() : 'HQ Dataset module missing')
                    : (state.flow === 'hq_ext') ? buildHQExternalHTML()
                      : (state.flow === 'settings') ? (typeof buildSettingsHTML === 'function' ? buildSettingsHTML() : 'Settings module missing')
                        : buildPlaceholderHTML();

  // Append to content if it exists, otherwise append to center
  if (content) {
    content.appendChild(page);
  } else {
    const center = $('#center');
    if (center) {
      center.innerHTML = '';
      center.appendChild(page);
    }
  }

  if ($('#lifecycleBar')) {
    try { wireLifecycleBar(); } catch (err) { console.error('[lifecycle] wire failed', err); }
  }

  try { applyRoleVisibility(); } catch { }

  if (state.flow === 'tasks') {
    wireTasksPage();
  } else if (state.flow === 'samples') {
    wireSamplesPage();
  } else if (state.flow === 'config') {
    wireConfigPage();
  } else if (state.flow === 'collab') {
    wireCollabPage();
  } else if (state.flow === 'reports') {
    if (typeof wireReportsPage === 'function') wireReportsPage();
  } else if (state.flow === 'ai') {
    wireAIPage();
  } else if (state.flow === 'data') {
    wireDataPage();
  } else if (state.flow === 'project-config') {
    if (typeof wireProjectConfigPage === 'function') wireProjectConfigPage();
  } else if (state.flow === 'hq_dataset') {
    if (typeof wireHQDatasetPage === 'function') wireHQDatasetPage();
  } else if (state.flow === 'settings') {
    if (typeof wireSettingsPage === 'function') wireSettingsPage();
  } else if (state.flow === 'hq_ext') {
    wireHQExternalPage();
  }

  try { syncActionGuards(); } catch { }

  sanitizeDeliveryDOM($('#center'));
}

function syncUserUI() {
  const a = $('#userAvatar');
  const n = $('#userName');
  const s = $('#roleSelect');
  if (a) a.textContent = String(state.currentUser?.avatar || 'U').slice(0, 1);
  if (n) n.textContent = String(state.currentUser?.name || '用户');
  if (s) s.value = String(state.currentUser?.role || 'annotator');

  try {
    const role = String(state.currentUser?.role || '');
    const btn = $('#flowTabs button[data-flow="collab"]');
    if (btn) btn.textContent = (role === 'reviewer') ? '审核发布' : '质检审核';

    const brand = $('#brandDatasetName');
    if (brand) {
      if (state.flow === 'tasks') {
        if (role === 'reviewer') brand.textContent = '任务中心 ｜ 审核任务中心';
        else if (role === 'inspector' || role === 'qc') brand.textContent = '任务中心 ｜ 质检任务中心';
        else brand.textContent = '任务中心 ｜ 标注任务中心';
      } else {
        brand.textContent = state.activeTaskId ? activeTask()?.draft?.dataset || '结构图纸组数据集 v1' : '结构图纸组数据集 v1';
      }
    }
  } catch { }

  try { applyRoleVisibility(); } catch { }
  try { syncTopBarVisibility(); } catch { }
}

function openUserRoleModal() {
  const list = Array.isArray(state.users) ? state.users : [];
  const body = `
        <div class="cardTitle" style="font-size:14px;">用户与角色（原型配置）</div>
        <div class="cardDesc" style="display:block;">用于演示“用户-角色关联”；切换后会影响审批权限与工作列表视图。</div>
        <table class="table" style="margin-top:10px;" id="userRoleTable">
          <thead><tr><th>用户</th><th>角色</th></tr></thead>
          <tbody>
            ${list.map(u => `
              <tr data-uid="${escapeHTML(u.id)}">
                <td><strong>${escapeHTML(u.name)}</strong><div class="muted mono">${escapeHTML(u.id)}</div></td>
                <td>
                  <select data-role style="width:220px;">
                    <option value="annotator" ${u.role === 'annotator' ? 'selected' : ''}>标注员</option>
                    <option value="qc" ${u.role === 'qc' ? 'selected' : ''}>质检员</option>
                    <option value="reviewer" ${u.role === 'reviewer' ? 'selected' : ''}>审核员</option>
                    <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>管理员</option>
                  </select>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnUserRoleSave" type="button">保存</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;
  openPlatformModal({ title: '用户与角色', desc: '原型演示：配置用户角色关联', bodyHTML: body, actionsHTML: actions });
  const save = $('#btnUserRoleSave');
  if (save) save.onclick = () => {
    $$('#userRoleTable tbody tr').forEach(tr => {
      const uid = tr.getAttribute('data-uid');
      const sel = $('select[data-role]', tr);
      const u = (state.users || []).find(x => x.id === uid);
      if (u && sel) u.role = sel.value;
    });
    const cur = (state.users || []).find(x => x.id === state.currentUser?.id);
    if (cur) {
      state.currentUser.role = cur.role;
      state.currentUser.name = cur.name;
      state.currentUser.avatar = String(cur.name || 'U').slice(0, 1);
    }
    $('#platformMask').style.display = 'none';
    syncUserUI();
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
    toast('success', '已保存', '用户角色已更新');
  };
}

function syncTaskHeader() {
  const t = activeTask();
  if (!t) return;
  $('#brandDatasetName').textContent = t.draft.dataset;
  $('#brandDatasetName').setAttribute('title', t.draft.dataset);
  FLOW_META.tasks.value = `${state.tasks.length}个`;
  FLOW_META.samples.value = `${t.id}`;
  FLOW_META.annotate.value = `${formatNum(t.stats.done)}/${formatNum(t.stats.total)}条`;

  const flow = state.flow;
  if (flow === 'annotate' || flow === 'samples') {
    const meta = FLOW_META[flow];
    $('#progressLabel').textContent = meta.label;
    $('#progressText').textContent = meta.value;
  }
}

function setTopBtnLabel(btn, label) {
  if (!btn) return;
  const t = String(label || '');
  const batchLabel = $('#btnBatchLabel', btn);
  if (batchLabel) {
    batchLabel.textContent = t;
    return;
  }
  let hit = false;
  btn.childNodes.forEach(n => {
    if (n && n.nodeType === 3 && String(n.nodeValue || '').trim()) {
      n.nodeValue = ' ' + t;
      hit = true;
    }
  });
  if (!hit) btn.appendChild(document.createTextNode(' ' + t));
}

function getTopBarPreset() {
  const role = String(state.currentUser?.role || 'annotator');
  const f = String(state.flow || 'tasks');
  const preview = isPreviewMode();
  const hideAll = {
    btnSave: { show: false }, btnSaveDock: { show: false }, btnSubmit: { show: false }, btnUndo: { show: false }, btnRedo: { show: false }, btnReset: { show: false }, btnBatch: { show: false },
    btnAiPrelabel: { show: false }, btnAiAccept: { show: false }, btnAiAcceptAll: { show: false }, btnAiClear: { show: false }, btnPreview: { show: false }
  };

  if (f === 'hq_ext') return hideAll;

  if (f === 'annotate') {
    if (role === 'annotator' || role === 'admin') {
      if (preview) {
        return {
          ...hideAll,
          btnSave: { show: true, label: '查看标注详情', title: '仅查看（预览模式）', act: 'open_preview' }
        };
      }
      const sid = String(state.queue?.focusId || '');
      const st = sid ? sampleStatus(sid) : '';
      const submitLabel = (st === 'rejected') ? '提交复检' : '提交质检';
      const submitTitle = (st === 'rejected') ? '整改完成后提交复检' : '提交质检';
      return {
        ...hideAll,
        btnSave: { show: true, label: '保存标注', title: '保存标注 Ctrl+S', act: 'anno_save', guard: 'anno_save' },
        btnSaveDock: { show: true, act: 'anno_save', guard: 'anno_save' },
        btnUndo: { show: true, label: '撤销', title: '撤销 Ctrl+Z', act: 'anno_undo' },
        btnRedo: { show: true, label: '重做', title: '重做 Ctrl+Y', act: 'anno_redo' },
        btnReset: { show: true, label: '重置', title: '重置当前标注', act: 'anno_reset' },
        btnSubmit: { show: true, label: submitLabel, title: submitTitle, act: 'anno_submit', guard: 'anno_submit' }
      };
    }
    return {
      ...hideAll,
      btnSave: { show: true, label: '查看标注详情', title: '仅查看（预览模式）', act: 'open_preview' }
    };
  }

  if (f === 'collab') {
    if (role === 'qc') {
      return {
        ...hideAll,
        btnSave: { show: true, label: '查看标注详情', title: '查看标注详情（预览）', act: 'open_preview' },
        btnPreview: { show: true, label: '预览', title: '预览标注结果', act: 'anno_preview' },
        btnUndo: { show: true, label: '撤销', title: '撤销（质检操作）', act: 'qc_undo' },
        btnRedo: { show: true, label: '重做', title: '重做（质检操作）', act: 'qc_redo' },
        btnSubmit: { show: false }
      };
    }
    if (role === 'reviewer') {
      return {
        ...hideAll,
        btnSave: { show: true, label: '查看质检记录', title: '查看质检记录（摘要）', act: 'review_view_qc' },
        btnPreview: { show: true, label: '预览', title: '预览标注结果', act: 'anno_preview' }
      };
    }
    return hideAll;
  }

  if (f === 'config' && role === 'admin') {
    const syncing = !!state.adminSyncing?.cfgPublish;
    return {
      ...hideAll,
      btnSave: { show: true, label: '保存配置', title: '保存任务配置草稿', act: 'cfg_save' },
      btnAiPrelabel: { show: true, label: '测试连接', title: '测试数据源/权限连接', act: 'cfg_test' },
      btnPreview: { show: true, label: '预览任务配置', title: '发布前查看任务配置摘要', act: 'cfg_preview' },
      btnSubmit: { show: true, label: (syncing ? '同步中...' : '发布并同步至任务中心'), title: '发布任务并同步到任务中心', act: 'cfg_publish_sync' }
    };
  }

  return hideAll;
}

function syncTopBarVisibility() {
  const preset = getTopBarPreset();

  const setVis = (id, on) => {
    const el = $(id);
    if (!el) return;
    el.style.display = on ? '' : 'none';
  };

  const apply = (id, cfg) => {
    const el = $(id);
    if (!el) return false;
    const c = cfg || {};
    setVis(id, !!c.show);
    if (!c.show) return false;
    if (c.label !== undefined) setTopBtnLabel(el, c.label);
    if (c.title !== undefined) el.title = String(c.title || '');
    if (c.act !== undefined) el.dataset.topAct = String(c.act || '');
    if (c.guard !== undefined) el.dataset.topGuard = String(c.guard || '');
    return true;
  };

  const visible = [];
  visible.push(apply('#btnSave', preset.btnSave));
  visible.push(apply('#btnAiPrelabel', preset.btnAiPrelabel));
  visible.push(apply('#btnAiAccept', preset.btnAiAccept));
  visible.push(apply('#btnAiAcceptAll', preset.btnAiAcceptAll));
  visible.push(apply('#btnAiClear', preset.btnAiClear));
  visible.push(apply('#btnUndo', preset.btnUndo));
  visible.push(apply('#btnRedo', preset.btnRedo));
  visible.push(apply('#btnReset', preset.btnReset));
  visible.push(apply('#btnBatch', preset.btnBatch));
  visible.push(apply('#btnPreview', preset.btnPreview));
  visible.push(apply('#btnSubmit', preset.btnSubmit));
  apply('#btnSaveDock', preset.btnSaveDock);

  // Report Management button - only show for inspector/qc/reviewer role in tasks flow
  const role = String(state.currentUser?.role || 'annotator');
  const btnReportManagement = $('#btnReportManagement');
  if (btnReportManagement) {
    const shouldShow = (role === 'inspector' || role === 'qc' || role === 'reviewer') && state.flow === 'tasks';
    btnReportManagement.style.display = shouldShow ? '' : 'none';
  }

  const anyCore = visible.some(Boolean);
  const sep = $('.toolbar .actions .sep');
  if (sep) sep.style.display = anyCore ? '' : 'none';

  try { syncTopBarGuards(); } catch { }
}

function setTopBtnGuard(btn, res) {
  if (!btn) return;
  btn.disabled = !res.ok;
  if (!res.ok) btn.title = res.desc;
}

function guardCtxFor(key) {
  const k = String(key || '');
  if (k === 'anno_save' || k === 'anno_submit') return { sampleId: state.queue?.focusId };
  if (k === 'qc_pass' || k === 'qc_reject' || k === 'review_to_arbit') return { sampleIds: getCollabCheckedSampleIds() };
  if (k === 'anno_batch_pass' || k === 'anno_batch_reject' || k === 'anno_export') return { sampleIds: state.queue?.selectedIds || [] };
  return {};
}

function syncTopBarGuards() {
  const ids = [
    '#btnSave',
    '#btnSaveDock',
    '#btnAiPrelabel',
    '#btnAiAccept',
    '#btnAiAcceptAll',
    '#btnAiClear',
    '#btnUndo',
    '#btnRedo',
    '#btnBatch',
    '#btnPreview',
    '#btnSubmit'
  ];
  ids.forEach(id => {
    const el = $(id);
    if (!el) return;
    if (el.style && el.style.display === 'none') return;
    const guardKey = String(el.dataset.topGuard || '');
    if (!guardKey) {
      el.disabled = false;
      return;
    }
    const res = checkAction(guardKey, guardCtxFor(guardKey));
    setTopBtnGuard(el, res);
  });
}

function dispatchTopBarAction(btn) {
  const el = btn;
  if (!el) return;
  const act = String(el.dataset.topAct || '');
  const guardKey = String(el.dataset.topGuard || '');
  if (guardKey) {
    const res = checkAction(guardKey, guardCtxFor(guardKey));
    if (!res.ok) { toast('error', res.title, res.desc); return; }
  }

  if (act === 'anno_save') return doSave();
  if (act === 'anno_undo') {
    toast('success', '已撤销', 'Ctrl+Z（原型演示）');
    setDirty(true);
    return;
  }
  if (act === 'anno_redo') {
    toast('success', '已重做', 'Ctrl+Y（原型演示）');
    setDirty(true);
    return;
  }
  if (act === 'anno_reset') {
    const sid = String(state.queue?.focusId || '');
    if (!sid) {
      toast('error', '无当前样本', '请先选择一个样本');
      return;
    }
    // Clear current annotations
    clearAiCandidates();
    toast('success', '已重置', '当前样本的标注已清空（原型演示）');
    setDirty(true);
    return;
  }
  if (act === 'anno_batch') {
    const n = state.queue.selectedIds.length;
    if (state.flow !== 'annotate') {
      toast('success', '批量操作', '仅在标注工作台可用（原型演示）');
      return;
    }
    if (!n) {
      toast('error', '未选择样本', '请先在左侧队列勾选条目');
      return;
    }
    toast('success', '批量操作', `已选择${n}条：批量通过/批量改类/批量驳回（原型演示）`);
    return;
  }
  if (act === 'anno_preview') {
    toast('success', '预览结果', '已生成标注预览（原型演示）');
    return;
  }
  if (act === 'anno_submit') {
    const sid = String(state.queue?.focusId || '');
    const chk = checkAction('anno_submit', { sampleId: sid });
    if (!chk.ok) { toast('error', chk.title, chk.desc); return; }

    if (sid) {
      const t = activeTask();
      const store = decisions();
      const existed = store[sid];
      const d = existed ? existed : {};
      if (d.status === 'rejected') {
        try {
          ensureTaskStores(t.id);
          const qc = qcState();
          const rf = (qc.rfs || []).slice().reverse().find(x => x && x.sampleId === sid && x.status === 'waiting');
          if (rf) {
            rf.status = 'wait_recheck';
            rf.fixedAt = Date.now();
            rf.afterLabel = String(d.label || getPrelabelCandidate(sid + '_fix')?.label || getPrelabelCandidate(sid)?.label || '—');
            rf.updatedAt = Date.now();
          }
        } catch { }
        toast('success', '已提交复检', '整改已提交，等待质检复检（原型演示）');
        setDirty(false);
        syncActionGuards();
        if (state.flow === 'annotate') {
          renderAnnotateQueue();
          renderCenterFlow();
          renderRightFlow();
        }
        return;
      }

      if (d.status !== 'passed') {
        if (existed && t && existed.status === 'rejected') {
          t.stats.rejected = Math.max(0, (t.stats.rejected || 0) - 1);
        }
        d.status = 'submitted';
        d.time = Date.now();
        store[sid] = d;
      }
    }
    toast('success', '已提交质检', '样本已进入质检队列（原型演示）');
    setDirty(false);
    syncActionGuards();
    if (state.flow === 'annotate') {
      renderAnnotateQueue();
      renderCenterFlow();
      renderRightFlow();
    }
    return;
  }

  if (act === 'ai_gen') {
    if (state.flow !== 'annotate') {
      toast('success', 'AI预标注', '仅在标注执行可用（原型演示）');
      return;
    }
    genAiCandidates();
    toast('success', '已生成候选', '已生成AI预标注候选（可拖拽微调；原型演示）');
    return;
  }
  if (act === 'ai_accept') {
    if (state.flow !== 'annotate') return;
    if (!state.ai.candidates.length) { toast('error', '无候选', '请先生成AI预标注候选'); return; }
    acceptAiCandidate();
    toast('success', '已接受', '已接受当前候选并转为标注（原型演示）');
    return;
  }
  if (act === 'ai_accept_all') {
    if (state.flow !== 'annotate') return;
    if (!state.ai.candidates.length) { toast('error', '无候选', '请先生成AI预标注候选'); return; }
    const n = state.ai.candidates.length;
    acceptAllAiCandidates();
    toast('success', '已接受全部', `已接受 ${n} 个候选并转为标注（原型演示）`);
    return;
  }
  if (act === 'ai_clear') {
    if (state.flow !== 'annotate') return;
    clearAiCandidates();
    toast('success', '已清空', '已清空AI候选（原型演示）');
    return;
  }

  if (act === 'open_preview') {
    const ids = (state.flow === 'collab') ? getCollabCheckedSampleIds() : [];
    const sid = ids[0] || state.queue?.focusId;
    return openAnnotatePreviewForSampleId(sid);
  }
  if (act === 'qc_batch_sample') return qcBatchSample();
  if (act === 'qc_pass') {
    if (state.flow === 'collab' && String(state.taskDraft.step || '') !== 'queue') {
      state.taskDraft.step = 'queue';
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    }
    const b = $('#btnReviewPass');
    if (b) return b.click();
    toast('error', '无法通过', '当前页面缺少“批量通过”入口');
    return;
  }
  if (act === 'qc_reject') {
    if (state.flow === 'collab' && String(state.taskDraft.step || '') !== 'queue') {
      state.taskDraft.step = 'queue';
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    }
    const b = $('#btnReviewReject');
    if (b) return b.click();
    toast('error', '无法打回', '当前页面缺少“打回整改”入口');
    return;
  }
  if (act === 'qc_evaluate') {
    if (state.flow === 'collab' && String(state.taskDraft.step || '') !== 'queue') {
      state.taskDraft.step = 'queue';
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    }
    const b = $('#btnQaEvaluate');
    if (b) return b.click();
    toast('error', '无法提交', '当前页面缺少“判定是否通过”入口');
    return;
  }
  if (act === 'qc_undo') {
    toast('success', '已撤销', '撤销（质检操作原型演示）');
    return;
  }
  if (act === 'qc_redo') {
    toast('success', '已重做', '重做（质检操作原型演示）');
    return;
  }

  if (act === 'review_view_qc') return openQcRecordModal();
  if (act === 'review_batch_confirm') {
    const ids = getCollabCheckedSampleIds();
    if (!ids.length) {
      toast('error', '未选择样本', '请勾选待审项后再批量确认');
      return;
    }
    toast('success', '已批量确认', `已确认 ${ids.length} 条（原型演示）`);
    try { syncActionGuards(); } catch { }
    return;
  }
  if (act === 'review_freeze') {
    if (state.flow === 'collab' && String(state.taskDraft.step || '') !== 'release') {
      state.taskDraft.step = 'release';
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    }
    const b = $('#btnQaFreeze');
    if (b) return b.click();
    toast('error', '无法发布', '当前页面缺少“冻结并入库”入口');
    return;
  }
  if (act === 'review_pass') {
    if (state.flow === 'collab') {
      const role = String(state.currentUser?.role || '');
      if (role === 'reviewer') {
        state.taskDraft.step = 'review_handle';
        setDirty(true);
        renderLeftFlow();
        renderCenterFlow();
        renderRightFlow();
        toast('success', '已定位', '请在“审核操作区”中执行“确认审核”（原型演示）');
        return;
      }
      state.taskDraft.step = 'release';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
      toast('success', '审核通过', '已进入冻结发布阶段（原型演示）');
      return;
    }
    toast('error', '无法审核', '仅在审核发布工作台可操作');
    return;
  }
  if (act === 'review_reject') {
    if (state.flow === 'collab') {
      const role = String(state.currentUser?.role || '');
      if (role === 'reviewer') {
        state.taskDraft.step = 'review_handle';
        setDirty(true);
        renderLeftFlow();
        renderCenterFlow();
        renderRightFlow();
        toast('success', '已定位', '请在“审核操作区”选择“打回质检”并确认（原型演示）');
        return;
      }
      state.taskDraft.step = 'fix';
      setDirty(true);
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
      toast('error', '已打回', '已进入整改复检阶段（原型演示）');
      return;
    }
    toast('error', '无法打回', '仅在审核发布工作台可操作');
    return;
  }

  if (act === 'cfg_save') {
    const b = $('#cfg_save');
    if (b) return b.click();
    setDirty(false);
    toast('success', '已保存', '任务配置草稿已保存（原型演示）');
    return;
  }
  if (act === 'cfg_preview') {
    const std = getStandardByDraftSpec(state.taskDraft.spec);
    const body = `
          <div class="kv">
            <div class="k">数据集</div><div class="v"><span class="badge">${escapeHTML(state.taskDraft.dataset || '—')}</span></div>
            <div class="k">标注类型</div><div class="v"><span class="badge">${escapeHTML(state.taskDraft.anno?.annotationType || '—')}</span></div>
            <div class="k">数据标准</div><div class="v">${std ? `${escapeHTML(std.name)} <span class=\"badge\">${escapeHTML(state.taskDraft.spec?.version || '')}</span>` : `${escapeHTML(state.taskDraft.spec?.name || '—')} <span class=\"badge\">${escapeHTML(state.taskDraft.spec?.version || '')}</span>`}</div>
            <div class="k">预标注</div><div class="v">${state.taskDraft.anno?.prelabelEnabled ? '<span class="badge warn">开启</span>' : '<span class="badge">关闭</span>'}</div>
            <div class="k">派单/队列</div><div class="v"><span class="badge">${escapeHTML(state.taskDraft.schedule?.queue || '—')}</span> <span class="badge">并发${escapeHTML(String(state.taskDraft.schedule?.maxConcurrency || '—'))}</span></div>
          </div>
          <div class="muted" style="margin-top:10px;">提示：该预览仅展示关键参数摘要；发布前仍会做校验（原型演示）。</div>
        `;
    const actions = `<button class="btn btnPrimary" id="btnClosePlatform" type="button">关闭</button>`;
    openPlatformModal({ title: '预览任务配置', desc: '发布前查看任务参数是否匹配需求', bodyHTML: body, actionsHTML: actions });
    return;
  }
  if (act === 'cfg_validate') return openPublishValidationModal();
  if (act === 'cfg_publish_sync') {
    if (state.adminSyncing?.cfgPublish) return;
    state.adminSyncing.cfgPublish = true;
    try { syncTopBarVisibility(); } catch { }
    toast('success', '发布中', '正在发布并同步到任务中心...（原型演示）');
    setTimeout(() => {
      try { publishTaskDraft(); } catch { }
      try { setFlow('tasks'); } catch { }
      state.adminSyncing.cfgPublish = false;
      try { syncTopBarVisibility(); } catch { }
      toast('success', '已同步', '任务已发布并同步至任务中心（原型演示）');
      renderCenterFlow();
      renderRightFlow();
    }, 700);
    return;
  }
  if (act === 'cfg_publish') return publishTaskDraft();
  if (act === 'cfg_test') {
    toast('success', '测试连接', '连接测试通过（原型演示）');
    return;
  }
  if (act === 'cfg_import') {
    toast('success', '批量导入', '已提交导入任务（原型演示）');
    return;
  }
  if (act === 'cfg_export_tpl') {
    toast('success', '导出模板', '模板已导出（原型演示）');
    return;
  }
}

function applyRoleVisibility() {
  if (!isMultiPage()) return;

  const role = String(state.currentUser?.role || 'annotator');
  const allow = allowedFlowsByRole(role);

  if (!isPreviewMode()) {
    $$('#flowTabs button').forEach(btn => {
      const f = btn.getAttribute('data-flow');
      if (!f) return;
      btn.style.display = allow.has(f) ? '' : 'none';
    });

    $$('#lifecycleBar .stage').forEach(el => {
      const f = el.getAttribute('data-flow');
      if (!f) return;
      el.style.display = allow.has(f) ? '' : 'none';
    });
  }

  try { syncTopBarVisibility(); } catch { }
}

function enforceRolePage(options) {
  const opt = options || {};
  if (!isMultiPage()) return false;
  if (isPreviewMode()) return false;

  const role = String(state.currentUser?.role || 'annotator');
  const page = currentPageKey();
  const id = state.activeTaskId;

  const jump = (target) => {
    if (!target || !target.page) return false;
    const desiredKey = String(target.page || '').includes('hq-external') ? 'hq_ext'
      : String(target.page || '').includes('task-config') ? 'config'
        : String(target.page || '').includes('task-annotate') ? 'annotate'
          : String(target.page || '').includes('task-qc') ? 'qc'
            : String(target.page || '').includes('task-review') ? 'review'
              : 'index';
    if (desiredKey === page) return false;
    navTo(target.page, target.params || {});
    return true;
  };

  if (opt.forceByRole) return jump(rolePrimaryTarget(role));

  const f = String(state.flow || 'tasks');
  if (f === 'hq_ext') return jump({ page: 'hq-external.html', params: { taskId: id, flow: 'hq_ext', role: 'external' } });
  if (f === 'tasks' || f === 'data' || f === 'ai') return jump({ page: 'index.html', params: { taskId: id, flow: f, role } });

  if (f === 'config') {
    if (role !== 'admin') return jump({ page: 'index.html', params: { taskId: id, flow: 'tasks', role } });
    return jump({ page: 'task-config.html', params: { taskId: id, flow: 'config', role: 'admin', step: 'scene_data' } });
  }

  if (f === 'annotate') {
    if (role !== 'annotator') return jump({ page: 'index.html', params: { taskId: id, flow: 'tasks', role } });
    return jump({ page: 'task-annotate.html', params: { taskId: id, flow: 'annotate', role: 'annotator' } });
  }

  if (f === 'reports') {
    if (role === 'reviewer') return jump({ page: 'task-review.html', params: { taskId: id, flow: 'reports', role: 'reviewer', step: 'review_todo' } });
    // Fallback
    return jump({ page: 'index.html', params: { taskId: id, flow: 'tasks', role } });
  }

  if (f === 'collab') {
    if (role === 'reviewer') return jump({ page: 'task-review.html', params: { taskId: id, flow: 'collab', role: 'reviewer', step: 'arbit' } });
    if (role === 'qc') return jump({ page: 'task-qc.html', params: { taskId: id, flow: 'collab', role: 'qc', step: 'review' } });
    return jump({ page: 'index.html', params: { taskId: id, flow: 'tasks', role } });
  }

  return jump({ page: 'index.html', params: { taskId: id, flow: 'tasks', role } });
}

function wireLeftResizer() {
  const handle = $('#leftResizer');
  const left = $('#left');
  if (!handle || !left) return;

  const minP = 15;
  const maxP = 30;
  const onDown = (e) => {
    if ($('#app') && $('#app').classList.contains('mode-annotate')) return;
    e.preventDefault();
    document.body.classList.add('resizing');
    const startX = e.clientX;
    const startW = left.getBoundingClientRect().width;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const w = startW + dx;
      const pct = clamp((w / window.innerWidth) * 100, minP, maxP);
      document.documentElement.style.setProperty('--leftW', pct.toFixed(2) + 'vw');
    };
    const onUp = () => {
      document.body.classList.remove('resizing');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  handle.addEventListener('mousedown', onDown);
}

function wireRightResizer() {
  const handle = $('#rightResizer');
  const right = $('#rightWrap');
  if (!handle || !right) return;

  const minW = 280;
  const maxW = 500;
  const onDown = (e) => {
    e.preventDefault();
    document.body.classList.add('resizing');
    const startX = e.clientX;
    const startW = right.getBoundingClientRect().width;

    const onMove = (ev) => {
      const dx = startX - ev.clientX; // Reversed for right panel
      const w = Math.max(minW, Math.min(maxW, startW + dx));
      right.style.width = w + 'px';
      right.style.minWidth = w + 'px';
      right.style.maxWidth = w + 'px';
    };
    const onUp = () => {
      document.body.classList.remove('resizing');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  handle.addEventListener('mousedown', onDown);
}

function renderRightFlow() {
  const role = String(state.currentUser?.role || 'annotator');
  const rightWrap = $('#rightWrap');
  if (!rightWrap) return;

  // Hide right panel for annotators in task center or samples view
  // Also hide for inspector/reviewer/admin in task center or collab flow
  // Also hide for reports flow (full-width layout)
  // Also hide for data and hq_dataset flows (full-width layout)
  if ((state.flow === 'tasks' || state.flow === 'samples') && role === 'annotator') {
    if (rightWrap) rightWrap.style.display = 'none';
    return;
  } else if ((state.flow === 'tasks' || state.flow === 'collab') && (role === 'inspector' || role === 'qc' || role === 'reviewer' || role === 'admin')) {
    if (rightWrap) rightWrap.style.display = 'none';
    return;
  } else if (state.flow === 'reports' || state.flow === 'data' || state.flow === 'project-config' || state.flow === 'hq_dataset' || state.flow === 'settings') {
    if (rightWrap) rightWrap.style.display = 'none';
    return;
  } else {
    if (rightWrap) rightWrap.style.display = '';
  }

  if (state.flow === 'annotate') {
    renderPanel();
    return;
  }

  $('#panelTitle').textContent = (state.flow === 'tasks') ? '任务中心摘要'
    : (state.flow === 'config') ? '任务配置摘要'
      : (state.flow === 'collab') ? ((String(state.currentUser?.role || '') === 'reviewer') ? '审核发布摘要' : '协作与质检摘要')
        : (state.flow === 'ai') ? 'AI提效摘要'
          : (state.flow === 'data') ? '数据管理摘要'
            : (state.flow === 'hq_ext') ? '资源库摘要'
              : '流程摘要';
  const at = activeTask ? activeTask() : null;
  $('#panelDesc').textContent = (state.flow === 'tasks' && at) ? taskTypeText(at)
    : (state.flow === 'config' && at) ? taskTypeText(at)
      : (state.taskDraft.dataset);

  if (state.flow === 'tasks') {
    const t = at;
    const pct = t && t.stats.total ? Math.round((t.stats.done / t.stats.total) * 100) : 0;
    $('#panelBody').innerHTML = `
          <div class="kv">
            <div class="k">当前任务</div><div class="v"><span class="mono">${t ? t.id : '-'}</span></div>
            <div class="k">名称</div><div class="v">${t ? t.name : '-'}</div>
            <div class="k">任务类型</div><div class="v"><span class="badge">${t ? taskTypeText(t) : '-'}</span></div>
            <div class="k">数据集</div><div class="v">${t ? (t.draft.dataset || '-') : '-'}</div>
            <div class="k">进度</div><div class="v">${t ? (formatNum(t.stats.done) + '/' + formatNum(t.stats.total)) : '-'} <span class="muted">${t ? `(${pct}%)` : ''}</span></div>
            <div class="k">状态</div><div class="v"><span class="badge ${t && t.status === '进行中' ? 'warn' : t && t.status === '草稿' ? '' : 'success'}">${t ? t.status : '-'}</span></div>
          </div>
        `;

    $('#panelActions').innerHTML = `
          <button class="btn btnSecondary" id="tsk_cfg" type="button">进入配置</button>
          <button class="btn btnPrimary" id="tsk_anno" type="button">进入标注</button>
          <button class="btn btnSecondary" id="tsk_collab" type="button">进入审核</button>
          <button class="btn btnGhost" id="tsk_data" type="button">进入数据管理</button>
        `;

    $('#tsk_cfg').addEventListener('click', () => { setFlow('config'); toast('success', '进入配置', '已进入任务配置（原型演示）'); });
    $('#tsk_anno').addEventListener('click', () => { setFlow('annotate'); toast('success', '进入标注', '已进入标注执行（原型演示）'); });
    $('#tsk_collab').addEventListener('click', () => { setFlow('collab'); toast('success', '进入审核', '已进入协作与审核（原型演示）'); });
    $('#tsk_data').addEventListener('click', () => { setFlow('data'); toast('success', '进入数据管理', '已进入数据管理（原型演示）'); });
    return;
  }

  if (state.flow === 'hq_ext') {
    ensureHQStore();
    const all = (state.hqStore?.datasets || []).filter(d => String(d?.status || '') === '可用');
    const open = all.filter(d => d && d.externalOpen !== false);
    const meId = String(state.currentUser?.id || '');
    const myReqs = (state.hqStore?.requests || []).filter(r => String(r?.requesterId || '') === meId);
    const pending = myReqs.filter(r => r.status === 'pending').length;
    const approved = myReqs.filter(r => r.status === 'approved').length;
    const rejected = myReqs.filter(r => r.status === 'rejected').length;

    $('#panelDesc').textContent = '外部用户：申请与使用进度';
    $('#panelBody').innerHTML = `
          <div class="kv">
            <div class="k">可用HQ</div><div class="v"><span class="badge">${formatNum(all.length)}</span></div>
            <div class="k">对外开放</div><div class="v"><span class="badge primary">${formatNum(open.length)}</span></div>
            <div class="k">我的申请</div><div class="v"><span class="badge warn">待审批${formatNum(pending)}</span> <span class="badge success">通过${formatNum(approved)}</span> <span class="badge danger">驳回${formatNum(rejected)}</span></div>
          </div>
        `;
    $('#panelActions').innerHTML = `
          <button class="btn btnGhost" id="hqExtRefresh" type="button">刷新</button>
        `;
    const r = $('#hqExtRefresh');
    if (r) r.addEventListener('click', () => {
      renderCenterFlow();
      renderRightFlow();
      toast('success', '已刷新', '已刷新资源库与申请状态（原型演示）');
    });
    return;
  }

  if (state.flow === 'config') {
    const std = getStandardByDraftSpec(state.taskDraft.spec);
    const stdVer = getStandardVersion(std, state.taskDraft.spec?.version);
    const pre = state.taskDraft.prelabel;
    const ds = state.taskDraft.dataSource;
    const accThr = Math.round((state.taskDraft.production.qcPassRate || 0.98) * 100);
    const role = String(state.currentUser?.role || 'annotator');
    $('#panelBody').innerHTML = `
          <div class="kv">
            <div class="k">核心配置</div><div class="v"><span class="badge primary">数据集 + 标注类型 + 数据标准</span></div>
            <div class="k">数据集</div><div class="v"><span class="badge">${escapeHTML(state.taskDraft.dataset || '—')}</span></div>
            <div class="k">标注类型</div><div class="v"><span class="badge">${escapeHTML(state.taskDraft.anno?.annotationType || '—')}</span></div>
            <div class="k">数据标准</div><div class="v">${std ? `${escapeHTML(std.name)} · <span class=\"mono\">${escapeHTML(std.id)}</span> · <span class=\"badge primary\">${escapeHTML(state.taskDraft.spec.version)}</span>` : `${escapeHTML(state.taskDraft.spec.name)} · ${escapeHTML(state.taskDraft.spec.version)}`}</div>
            <div class="k">模板</div><div class="v">${escapeHTML(stdVer?.template || state.taskDraft.spec.template || '—')}</div>
            <div class="k">预标注</div><div class="v">${state.taskDraft.anno?.prelabelEnabled ? `<span class=\"badge warn\">开启</span> <span class=\"badge\">${escapeHTML(state.taskDraft.anno?.prelabelModel || '')}</span>` : '<span class="badge">关闭</span>'}</div>
            <div class="k">质检阈值</div><div class="v"><span class="badge">抽检${Math.round(state.taskDraft.production.sampleRate * 100)}%</span> <span class="badge">准确率≥${accThr}%</span></div>
            <div class="k">数据源（地址）</div><div class="v">${ds?.name ? `<span class=\"badge\">${escapeHTML(ds.name)}</span>` : '<span class="badge">未选择</span>'}</div>
            <div class="k">状态</div><div class="v"><span class="badge primary">草稿</span></div>
          </div>
        `;

    if (role === 'admin') {
      const syncing = !!state.adminSyncing?.cfgPublish;
      $('#panelActions').innerHTML = `
            <button class="btn btnSecondary" id="cfg_save" type="button">保存配置</button>
            <button class="btn btnGhost" id="cfg_preview" type="button">预览任务配置</button>
            <button class="btn btnPrimary" id="cfg_publish_sync" type="button" ${syncing ? 'disabled' : ''}>${syncing ? '同步中...' : '发布并同步至任务中心'}</button>
          `;

      $('#cfg_save').addEventListener('click', () => { setDirty(false); toast('success', '已保存', '任务配置草稿已保存（原型演示）'); });
      $('#cfg_preview').addEventListener('click', () => dispatchTopBarAction({ dataset: { topAct: 'cfg_preview' } }));
      $('#cfg_publish_sync').addEventListener('click', () => {
        dispatchTopBarAction({ dataset: { topAct: 'cfg_publish_sync' } });
        renderRightFlow();
      });
      return;
    }

    $('#panelActions').innerHTML = `
          <button class="btn btnSecondary" id="cfg_save" type="button">保存草稿</button>
          <button class="btn btnPrimary" id="cfg_publish" type="button">确认发布</button>
        `;

    $('#cfg_save').addEventListener('click', () => { setDirty(false); toast('success', '已保存', '任务配置草稿已保存（原型演示）'); });
    $('#cfg_publish').addEventListener('click', () => { publishTaskDraft(); });
    return;
  }

  if (state.flow === 'collab') {
    const role = String(state.currentUser?.role || 'annotator');
    if (role === 'reviewer') {
      const rm = reviewerMetrics();
      const rev = reviewState();
      const step = String(state.taskDraft.step || 'review_todo');

      const thr = 0.9;
      const canPublish = (rm.pending <= 0 && rm.doing <= 0 && rm.passRate >= thr);

      const nextStep = (() => {
        if (step === 'review_todo') return 'review_handle';
        if (step === 'review_handle') return 'review_publish';
        return 'review_publish';
      })();
      const nextText = ({ review_handle: '审核处理', review_publish: '发布确认' }[nextStep] || '下一步');

      $('#panelBody').innerHTML = `
            <div class="kv">
              <div class="k">待审核</div><div class="v"><span class="badge warn">${formatNum(rm.pending)}项</span> <span class="badge">处理中${formatNum(rm.doing)}项</span></div>
              <div class="k">已通过/打回质检</div><div class="v"><span class="badge success">${formatNum(rm.approved)}</span> / <span class="badge danger">${formatNum(rm.rejected)}</span></div>
              <div class="k">发布进度</div><div class="v"><span class="badge">${rm.publishProgress}%</span> <span class="badge ${rev.published ? 'success' : ''}">${rev.published ? '已发布' : '待确认'}</span></div>
              <div class="k">审核通过率</div><div class="v"><span class="badge ${rm.passRate >= 0.9 ? 'success' : 'warn'}">当前${Math.round(rm.passRate * 100)}%</span> <span class="badge">≥90%</span></div>
            </div>
          `;

      $('#panelActions').innerHTML = `
            <button class="btn btnSecondary" id="rev_export" type="button">导出审核报告</button>
            <button class="btn btnPrimary" id="rev_next" type="button" ${(nextStep === 'review_publish' && !canPublish) ? 'disabled' : ''} title="${(nextStep === 'review_publish' && !canPublish) ? '未达标：需清空待办/处理中并达阈值' : ''}">下一步：${escapeHTML(nextText)}</button>
          `;

      const exp = $('#rev_export');
      if (exp) exp.addEventListener('click', () => {
        const rev = reviewState();
        rev.exports.push({ id: `AR-${String(Date.now()).slice(-6)}`, type: '审核报告', format: 'PDF', time: Date.now() });
        toast('success', '已导出', '审核报告已导出（原型演示）');
      });

      const next = $('#rev_next');
      if (next) next.addEventListener('click', () => {
        if (nextStep === 'review_publish' && !canPublish) return;
        state.taskDraft.step = nextStep;
        setDirty(true);
        renderLeftFlow();
        renderCenterFlow();
        renderRightFlow();
      });
      return;
    }

    if (role === 'qc') {
      const qc = qcState();
      const m = collabMetrics();
      const focusSid = String(state.qcFocusId || '');
      const focusOwner = focusSid ? ((dispatchStore()[focusSid]?.assignee) || (parseUsers(state.taskDraft.production.annotators)[0] || '张三')) : '—';
      const fixPending = (qc.rfs || []).filter(x => x && (x.status !== 'closed'));
      const focusRfId = String(state.qcFixFocusId || (fixPending[0]?.id || ''));
      const canGoFix = fixPending.length > 0;
      const step = String(state.taskDraft.step || 'queue');

      $('#panelDesc').textContent = '质检员：抽检与复检闭环';
      $('#panelBody').innerHTML = `
            <div class="kv">
              <div class="k">当前步骤</div><div class="v"><span class="badge">${step === 'fix' ? '整改复检' : '抽检队列'}</span></div>
              <div class="k">当前样本</div><div class="v"><span class="mono">${escapeHTML(focusSid || '-')}</span> <span class="muted">${escapeHTML(focusOwner || '')}</span></div>
              <div class="k">待质检</div><div class="v"><span class="badge warn">${formatNum(m.pending)}项</span></div>
              <div class="k">待复检</div><div class="v"><span class="badge warn">${formatNum(fixPending.length)}单</span> <span class="mono">${escapeHTML(focusRfId || '')}</span></div>
            </div>
          `;

      $('#panelActions').innerHTML = `
            <button class="btn btnGhost" id="qc_side_record" type="button">质检记录</button>
            ${step === 'fix' ? '<button class="btn btnSecondary" id="qc_side_back" type="button">返回抽检</button>' : ''}
            <button class="btn btnPrimary" id="qc_side_fix" type="button" ${canGoFix ? '' : 'disabled'}>前往复检</button>
          `;
      const rec = $('#qc_side_record');
      if (rec) rec.addEventListener('click', () => openQcRecordModal());
      const back = $('#qc_side_back');
      if (back) back.addEventListener('click', () => {
        state.taskDraft.step = 'queue';
        setDirty(true);
        renderLeftFlow();
        renderCenterFlow();
        renderRightFlow();
      });
      const go = $('#qc_side_fix');
      if (go) go.addEventListener('click', () => {
        if (!canGoFix) return;
        state.taskDraft.step = 'fix';
        setDirty(true);
        renderLeftFlow();
        renderCenterFlow();
        renderRightFlow();
      });
      return;
    }

    const m = collabMetrics();
    const qc = qcState();

    const sampleRate = Math.round(state.taskDraft.production.sampleRate * 100);
    const thr = Number(state.taskDraft.production.qcPassRate || 0.98);
    const thrText = Math.round(thr * 100);

    const calcSampleAcc = () => {
      try {
        const t = activeTask();
        if (!t) return { acc: 0, n: 0, ok: 0, bad: 0 };
        const limit = Math.min(600, t.stats.total);
        let n = 0;
        let ok = 0;
        let bad = 0;
        for (let i = 1; i <= limit; i++) {
          const it = queueItemAt(i);
          if (!it) continue;
          const sampled = (Math.abs(hashCode(it.id + '_sample')) % 100) < Math.round(state.taskDraft.production.sampleRate * 100);
          if (!sampled) continue;
          n += 1;
          const st = sampleStatus(it.id);
          if (st === 'rejected') bad += 1;
          if (st === 'passed' || st === 'submitted') ok += 1;
        }
        return { acc: n ? (ok / n) : 0, n, ok, bad };
      } catch {
        return { acc: 0, n: 0, ok: 0, bad: 0 };
      }
    };

    const calcTopReason = () => {
      const map = {};
      (qc.rfs || []).forEach(r => {
        const k = String(r.reason || '').trim();
        if (!k) return;
        map[k] = (map[k] || 0) + 1;
      });
      const entries = Object.entries(map).sort((a, b) => (b[1] || 0) - (a[1] || 0));
      if (!entries.length) return { reason: '', pct: 0, count: 0 };
      const total = entries.reduce((s, x) => s + (x[1] || 0), 0);
      const top = entries[0];
      return { reason: String(top[0] || ''), pct: total ? Math.round((top[1] / total) * 100) : 0, count: Number(top[1] || 0) };
    };

    const acc = calcSampleAcc();
    const accPct = Math.round(acc.acc * 100);
    const topR = calcTopReason();

    const nextStep = (() => {
      const step = String(state.taskDraft.step || 'rules');
      if (step === 'rules') return 'queue';
      if (step === 'queue') return 'fix';
      if (step === 'fix') return 'release';
      return 'release';
    })();
    const nextText = ({ rules: '抽检队列', queue: '整改复检', fix: '冻结发布', release: '冻结发布' })[nextStep] || '下一步';

    $('#panelBody').innerHTML = `
          <div class="kv">
            <div class="k">待质检任务</div><div class="v"><span class="badge warn">${formatNum(m.pending)}项</span></div>
            <div class="k">已通过/打回</div><div class="v"><span class="badge success">${formatNum(m.passed)}</span> / <span class="badge danger">${formatNum(m.rejected)}</span></div>
            <div class="k">抽检准确率</div><div class="v"><span class="badge ${acc.acc >= thr ? 'success' : 'warn'}">当前${accPct}%</span> <span class="badge">≥${thrText}%</span> <span class="muted">（抽检${sampleRate}% / ${acc.n}条）</span></div>
            <div class="k">打回原因Top1</div><div class="v">${topR.reason ? `<button class=\"miniBtn\" id=\"collabTopReason\" type=\"button\">${escapeHTML(topR.reason)} (${topR.pct}%)</button>` : '<span class="muted">—</span>'}</div>
          </div>
        `;

    $('#panelActions').innerHTML = `
          <button class="btn btnSecondary" id="collab_export" type="button">导出报告</button>
          <button class="btn btnPrimary" id="collab_next" type="button">下一步：${escapeHTML(nextText)}</button>
        `;

    $('#collab_export').addEventListener('click', () => toast('success', '已导出', '质检报告已导出（原型演示）'));
    $('#collab_next').addEventListener('click', () => {
      state.taskDraft.step = nextStep;
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });

    const topBtn = $('#collabTopReason');
    if (topBtn) topBtn.addEventListener('click', () => {
      state.taskDraft.step = 'queue';
      state.qcViewTab = 'done';
      state.qcDoneFilter = 'rejected';
      state.qcReasonFilter = topR.reason;
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });
    return;
  }

  if (state.flow === 'ai') {
    $('#panelBody').innerHTML = `
          <div class="kv">
            <div class="k">子步骤</div><div class="v">${({ pre: '预标注', batch: '批量算子', hotkey: '快捷键', synth: '数据合成' }[state.taskDraft.step] || state.taskDraft.step)}</div>
            <div class="k">阈值</div><div class="v"><span class="badge">≥${Math.round(state.taskDraft.label.confidenceThreshold * 100)}%</span></div>
            <div class="k">队列/资源</div><div class="v">${state.taskDraft.schedule.queue} · ${state.taskDraft.schedule.pool}</div>
            <div class="k">并发/配额</div><div class="v">${state.taskDraft.schedule.maxConcurrency} · ${state.taskDraft.schedule.resource}</div>
            <div class="k">状态</div><div class="v"><span class="badge primary">可提交</span></div>
          </div>
        `;

    $('#panelActions').innerHTML = `
          <button class="btn btnSecondary" id="ai_save" type="button">保存草稿</button>
          <button class="btn btnPrimary" id="ai_next" type="button">下一步</button>
        `;

    $('#ai_save').addEventListener('click', () => { setDirty(false); toast('success', '已保存', 'AI提效草稿已保存（原型演示）'); });
    $('#ai_next').addEventListener('click', () => {
      const order = ['pre', 'batch', 'hotkey', 'synth'];
      const idx = Math.max(0, order.indexOf(state.taskDraft.step));
      state.taskDraft.step = order[Math.min(order.length - 1, idx + 1)];
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });
    return;
  }

  if (state.flow === 'data') {
    $('#panelBody').innerHTML = `
          <div class="kv">
            <div class="k">子步骤</div><div class="v">${({ search: '检索', edit: '回收站', clean: '清洗', ver: '版本', reuse: '复用', vendor: '成员', security: '安全', settle: '结算' }[state.taskDraft.step] || state.taskDraft.step)}</div>
            <div class="k">标注员</div><div class="v">${joinUsers(state.taskDraft.production.annotators)}</div>
            <div class="k">结算</div><div class="v">${state.taskDraft.production.settlement} · ${state.taskDraft.production.unitPrice}元/条</div>
            <div class="k">风控</div><div class="v"><span class="badge ${state.taskDraft.collab.pauseDispatch ? 'danger' : 'success'}">${state.taskDraft.collab.pauseDispatch ? '派单暂停' : '派单正常'}</span> <span class="badge">抽检${Math.round(state.taskDraft.production.sampleRate * 100)}%</span></div>
            <div class="k">状态</div><div class="v"><span class="badge primary">可追溯</span></div>
          </div>
        `;

    $('#panelActions').innerHTML = `
          <button class="btn btnSecondary" id="data_save" type="button">保存草稿</button>
          <button class="btn btnPrimary" id="data_next" type="button">下一步</button>
        `;

    $('#data_save').addEventListener('click', () => { setDirty(false); toast('success', '已保存', '数据管理草稿已保存（原型演示）'); });
    $('#data_next').addEventListener('click', () => {
      const order = ['search', 'edit', 'clean', 'ver', 'reuse', 'vendor', 'security', 'settle'];
      const idx = Math.max(0, order.indexOf(state.taskDraft.step));
      state.taskDraft.step = order[Math.min(order.length - 1, idx + 1)];
      renderLeftFlow();
      renderCenterFlow();
      renderRightFlow();
    });
    return;
  }

  $('#panelBody').innerHTML = `
        <div class="kv">
          <div class="k">流程</div><div class="v">${FLOW_META[state.flow].title}</div>
          <div class="k">子步骤</div><div class="v">${state.taskDraft.step}</div>
          <div class="k">状态</div><div class="v"><span class="badge primary">${FLOW_META[state.flow].label}：${FLOW_META[state.flow].value}</span></div>
        </div>
      `;

  $('#panelActions').innerHTML = `
        <button class="btn btnSecondary" id="flow_save" type="button">保存草稿</button>
        <button class="btn btnPrimary" id="flow_next" type="button">下一步</button>
      `;

  $('#flow_save').addEventListener('click', () => { setDirty(false); toast('success', '已保存', '流程草稿已保存（原型演示）'); });
  $('#flow_next').addEventListener('click', () => {
    const next = ({ config: 'annotate', annotate: 'collab', collab: 'ai', ai: 'data', data: 'config' })[state.flow] || 'annotate';
    setFlow(next);
  });
}

function applyTransform() {
  const el = $('#canvasWrap');
  if (el) el.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  const zt = $('#zoomText');
  if (zt) zt.textContent = Math.round(state.zoom * 100) + '%';
}

function wirePanZoom() {
  const center = $('#center');

  center.addEventListener('wheel', (e) => {
    if (state.flow !== 'annotate') return;
    if (state.module === 'text') return;
    e.preventDefault();
    const delta = -e.deltaY;
    const factor = delta > 0 ? 1.08 : 0.92;
    const next = clamp(state.zoom * factor, 0.5, 2.2);
    state.zoom = next;
    applyTransform();
  }, { passive: false });

  center.addEventListener('mousedown', (e) => {
    if (state.flow !== 'annotate') return;
    if (state.module === 'text') return;
    if (e.button !== 0 && e.button !== 2) return;
    if (e.button === 0 && isDrawingTool()) return;
    if (e.target.closest('.videoBar') || e.target.closest('.offlineEntry') || e.target.closest('.textDoc') || e.target.closest('.aiAnno') || e.target.closest('#aiLayer')) return;
    state.isPanning = true;
    state.panStart = { x: e.clientX, y: e.clientY, px: state.panX, py: state.panY };
  });

  window.addEventListener('mousemove', (e) => {
    if (!state.isPanning) return;
    const dx = e.clientX - state.panStart.x;
    const dy = e.clientY - state.panStart.y;
    state.panX = state.panStart.px + dx;
    state.panY = state.panStart.py + dy;
    applyTransform();
  });

  window.addEventListener('mouseup', () => {
    state.isPanning = false;
  });

  center.addEventListener('contextmenu', (e) => {
    if (state.flow !== 'annotate') return;
    if (state.module === 'text') return;
    e.preventDefault();
  });
}

function wireVideoControls() {
  const play = $('#btnPlay');
  const prev = $('#btnPrevFrame');
  const next = $('#btnNextFrame');
  const scrub = $('#scrub');
  if (!play || !prev || !next || !scrub) return;
  play.addEventListener('click', togglePlay);
  prev.addEventListener('click', () => stepFrame(-1));
  next.addEventListener('click', () => stepFrame(1));
  scrub.addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const pct = clamp(x / r.width, 0, 1);
    state.frame = Math.max(1, Math.round(pct * state.frameTotal));
    updateFrameUI();
    setDirty(true);
  });
}

function wireBimViews() {
  $$('#bimViewTabs .miniBtn').forEach(b => {
    b.addEventListener('click', () => {
      const view = b.getAttribute('data-view');
      state.bimView = view;
      $$('#bimViewTabs .miniBtn').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      toast('success', '视角已切换', `当前视角：${b.textContent}`);
    });
  });
}

function wireTopActions() {
  const bindTop = (id) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      const t = e.currentTarget;
      if (t && t.disabled) return;
      dispatchTopBarAction(t);
    });
  };

  bindTop('#btnSave');
  bindTop('#btnSaveDock');
  bindTop('#btnUndo');
  bindTop('#btnRedo');
  bindTop('#btnReset');
  bindTop('#btnBatch');
  bindTop('#btnPreview');
  bindTop('#btnSubmit');
  bindTop('#btnAiPrelabel');
  bindTop('#btnAiAccept');
  bindTop('#btnAiAcceptAll');
  bindTop('#btnAiClear');

  // Report Management button
  const btnReportManagement = $('#btnReportManagement');
  if (btnReportManagement) {
    btnReportManagement.addEventListener('click', () => {
      setFlow('reports');
    });
  }

  const bell = $('#titleBell');
  if (bell) bell.addEventListener('click', () => openNotificationsModal());

  const role = $('#roleSelect');
  if (role) role.addEventListener('change', () => {
    state.currentUser.role = role.value;
    const newRole = role.value;

    // Mock External User
    if (newRole === 'external') {
      state.currentUser.id = 'u_ext_a';
      state.currentUser.name = '外部用户A';
      state.currentUser.avatar = '外';
    } else if (String(state.currentUser?.id || '') === 'u_ext_a') {
      state.currentUser.id = 'u_zhang';
      state.currentUser.name = '张工程师';
      state.currentUser.avatar = '张';
    }
    const u = (state.users || []).find(x => x.id === state.currentUser?.id);
    if (u) u.role = newRole;

    // Robust page enforcement
    let jumped = false;
    try {
      if (typeof enforceRolePage === 'function') {
        jumped = enforceRolePage({ forceByRole: true });
      }
    } catch (e) {
      console.error('Role enforcement failed', e);
    }
    if (jumped) return;

    syncUserUI();

    if (!isMultiPage()) {
      const f = state.flow;

      if (newRole === 'external') {
        if (f !== 'hq_ext') setFlow('hq_ext');
      } else if (newRole === 'annotator') {
        // Force Annotator to Task Center always
        setFlow('tasks');
      } else {
        // If leaving external flow
        if (f === 'hq_ext') {
          setFlow('tasks');
        }
        // Admin-only flows
        else if (['settings', 'data', 'hq_dataset'].includes(f) && newRole !== 'admin') {
          setFlow('tasks');
        }
        // Reviewer/QC flows
        else if (f === 'collab' && newRole === 'annotator') {
          setFlow('tasks');
        }
      }
    }
    renderCenterFlow();
    renderRightFlow();
  });

  const help = $('#btnHelp');
  if (help) help.addEventListener('click', () => toast('success', '帮助文档', '已打开帮助文档入口（原型演示）'));

  const theme = $('#btnTheme');
  if (theme) theme.addEventListener('click', () => {
    state.theme = state.theme === 'light' ? 'dark' : 'light';
    $('#app').setAttribute('data-theme', state.theme);
    toast('success', '皮肤已切换', state.theme === 'dark' ? '已切换到暗色模式' : '已切换到亮色模式');
  });

  const fullscreen = $('#btnFullscreen');
  if (fullscreen) fullscreen.addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast('error', '全屏失败', '浏览器限制导致无法进入全屏');
    }
  });
}

function wireRightCollapse() {
  const right = $('#rightWrap');
  $('#btnCollapse').addEventListener('click', () => {
    if (state.flow === 'annotate') {
      setPropFloatOpen(false);
      return;
    }
    state.rightCollapsed = true;
    right.classList.add('collapsed');
    $('#collapseDock').style.display = 'flex';
  });

  $('#btnExpandDock').addEventListener('click', () => {
    state.rightCollapsed = false;
    right.classList.remove('collapsed');
    $('#collapseDock').style.display = 'none';
    renderPanel();
  });
}

function wireAnnotateDocks() {
  const btnTools = $('#btnToggleTools');
  if (btnTools) btnTools.addEventListener('click', async () => {
    if (state.flow !== 'annotate') return;
    await guardedSwitch(() => {
      setLeftCollapsed(!state.leftCollapsed);
    }, '展开/收起工具面板');
  });

  const btnProps = $('#btnToggleProps');
  if (btnProps) btnProps.addEventListener('click', async () => {
    if (state.flow !== 'annotate') return;
    await guardedSwitch(() => {
      setPropFloatOpen(!state.propFloatOpen);
    }, '展开/收起属性面板');
  });

  const back = $('#btnBackWorklist');
  if (back) back.addEventListener('click', async () => {
    if (state.flow !== 'annotate') return;
    await guardedSwitch(() => {
      releaseLock(state.queue.focusId);
      state.annotateView = 'worklist';
      renderCenterFlow();
      renderRightFlow();
    }, '返回工作列表');
  });

  const header = $('#propPanel .panelHeader');
  if (header) {
    header.style.cursor = 'move';
    header.addEventListener('mousedown', (e) => {
      if (state.flow !== 'annotate') return;
      if (!state.propFloatOpen) return;
      if (e.target.closest('button')) return;
      const main = $('.main');
      const p = $('#propPanel');
      if (!main || !p) return;
      const mr = main.getBoundingClientRect();
      const pr = p.getBoundingClientRect();
      state.propFloatDragging = true;
      state.propFloatDragStart = {
        x: e.clientX,
        y: e.clientY,
        ox: pr.left - mr.left,
        oy: pr.top - mr.top
      };
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!state.propFloatDragging) return;
      const main = $('.main');
      const p = $('#propPanel');
      if (!main || !p) return;
      const mr = main.getBoundingClientRect();
      const pr = p.getBoundingClientRect();
      const dx = e.clientX - state.propFloatDragStart.x;
      const dy = e.clientY - state.propFloatDragStart.y;
      let x = state.propFloatDragStart.ox + dx;
      let y = state.propFloatDragStart.oy + dy;
      x = clamp(x, 12, Math.max(12, mr.width - 12 - pr.width));
      y = clamp(y, 56, Math.max(56, mr.height - 56 - pr.height));
      state.propFloatPos = { x, y };
      p.style.left = `${x}px`;
      p.style.right = '';
      p.style.top = `${y}px`;
    });

    window.addEventListener('mouseup', () => {
      if (!state.propFloatDragging) return;
      state.propFloatDragging = false;
      const main = $('.main');
      const p = $('#propPanel');
      if (!main || !p) return;
      const mr = main.getBoundingClientRect();
      const pr = p.getBoundingClientRect();
      const cx = (pr.left - mr.left) + pr.width / 2;
      const dockRight = cx > mr.width / 2;
      const x = dockRight ? (mr.width - 12 - pr.width) : 12;
      const y = clamp((pr.top - mr.top), 56, Math.max(56, mr.height - 56 - pr.height));
      state.propFloatPos = { x, y };
      applyPropFloatPos();
    });
  }
}

function wireDataTabs() {
  $$('#dataTabs button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const next = btn.getAttribute('data-module');
      if (next === state.module) return;
      await guardedSwitch(() => setModule(next), `切换页面：${btn.textContent.trim()}`);
    });
  });
}

function wireFlowTabs() {
  $$('#flowTabs button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const next = btn.getAttribute('data-flow');
      if (next === state.flow) return;
      if (isMultiPage()) {
        const id = state.activeTaskId;
        const role = String(state.currentUser?.role || 'annotator');
        if (next === 'tasks') return navTo('index.html', { taskId: id, flow: 'tasks', role });
        if (next === 'data') return navTo('index.html', { taskId: id, flow: 'data', role });
        if (next === 'ai') return navTo('index.html', { taskId: id, flow: 'ai', role });
        if (next === 'hq_ext') return navTo('hq-external.html', { taskId: id, flow: 'hq_ext', role: 'external' });
        if (next === 'config') return navTo('task-config.html', { taskId: id, flow: 'config', role: 'admin', step: 'scene_data' });
        if (next === 'annotate') return navTo('task-annotate.html', { taskId: id, flow: 'annotate', role: 'annotator' });
        if (next === 'collab') {
          const isRev = role === 'reviewer';
          return navTo(isRev ? 'task-review.html' : 'task-qc.html', { taskId: id, flow: 'collab', role: (isRev ? 'reviewer' : 'qc'), step: (isRev ? 'arbit' : 'review') });
        }
      }
      await guardedSwitch(() => setFlow(next), `切换流程：${btn.textContent.trim()}`);
    });
  });
}

function wireShortcuts() {
  window.addEventListener('keydown', async (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    if (!ctrl) return;

    if (e.key.toLowerCase() === 'z') {
      e.preventDefault();
      const el = $('#btnUndo');
      if (el) el.click();
    }

    if (e.key.toLowerCase() === 'y') {
      e.preventDefault();
      const el = $('#btnRedo');
      if (el) el.click();
    }

    if (e.key.toLowerCase() === 'r') {
      e.preventDefault();
      if (state.flow !== 'annotate') return;
      if (state.module === 'cad') {
        await guardedSwitch(() => setActiveTool('cad_rect', '矩形框'), '快捷键 Ctrl+R');
      }
      if (state.module === 'video') {
        await guardedSwitch(() => setActiveTool('vid_rect', '矩形框'), '快捷键 Ctrl+R');
      }
    }

    if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      if (state.flow !== 'annotate') return;
      if (state.module === 'cad') {
        await guardedSwitch(() => setActiveTool('cad_text', '文本注释'), '快捷键 Ctrl+T');
      }
    }

    if (e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (state.flow !== 'annotate') return;
      if (state.module === 'cad') {
        await guardedSwitch(() => setActiveTool('cad_poly', '多边形'), '快捷键 Ctrl+P');
      }
    }
  });
}

function applyOffline(on) {
  state.offline = on;
  const center = $('#center');
  if (on) {
    center.classList.add('offline');
    toast('error', '已离线', '已进入离线标注模式：保存/提交将不可用');
  } else {
    center.classList.remove('offline');
    toast('success', '已在线', '网络已恢复，离线数据可自动同步（原型演示）');
  }
}

function wireOffline() {
  const off = $('#btnOffline');
  const on = $('#btnOnline');
  const help = $('#btnHelp');
  if (!off || !on || !help) return;

  off.addEventListener('click', () => toast('success', '下载完成', '离线标注数据包已下载（原型演示）'));
  on.addEventListener('click', () => applyOffline(false));

  help.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    applyOffline(!state.offline);
  });
}

