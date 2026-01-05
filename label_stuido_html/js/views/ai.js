function buildAIHTML() {
  const step = state.taskDraft.step;
  const role = String(state.currentUser?.role || 'annotator');
  const head = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">AI辅助提效 · ${({ pre: '工程化预标注', batch: '批量与联想', hotkey: '快捷键与角色模板', synth: '自动数据合成' }[step] || 'AI提效')}</div>
              <div class="cardDesc">多模型预标注（置信度阈值/队列/资源/并发）+ 批量算子 + 自动合成数据（QA/JSONL）。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <span class="badge">阈值≥${Math.round(state.taskDraft.label.confidenceThreshold * 100)}%</span>
              <span class="badge">队列：${state.taskDraft.schedule.queue}</span>
              <span class="badge">资源池：${state.taskDraft.schedule.pool}</span>
            </div>
          </div>
        </div>
      `;

  const pre = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">工程化预标注控制台</div>
              <div class="cardDesc">选择模型组合→配置阈值→提交队列→资源分配→产出候选。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <button class="btn btnSecondary" id="btnAiDryRun" type="button">干跑评估</button>
              ${role === 'admin' ? `<button class=\"btn btnGhost\" id=\"btnAiLinkCfg\" type=\"button\">${state.adminSyncing?.aiLink ? '关联中...' : '关联任务配置'}</button>` : ''}
              ${role === 'admin' ? `<button class=\"btn btnGhost\" id=\"btnAiBatchManage\" type=\"button\">${state.adminSyncing?.aiBatch ? '处理中...' : '批量管理预标注任务'}</button>` : ''}
              <button class="btn btnPrimary" id="btnAiSubmit" type="button">提交预标注任务</button>
            </div>
          </div>
          <div class="split">
            <div>
              <div style="display:grid; gap:10px;">
                <div class="field" style="margin:0;">
                  <label>模型组合</label>
                  <select id="aiModels"><option>构件检测+OCR+安全隐患</option><option>BIM碰撞点检测+关键帧</option><option>大模型SFT/RLHF辅助标注</option></select>
                </div>
                <div class="row">
                  <div class="field" style="margin:0;"><label>置信度阈值（%）</label><input id="aiThr" value="${Math.round(state.taskDraft.label.confidenceThreshold * 100)}" /></div>
                  <div class="field" style="margin:0;"><label>并发</label><input id="aiConc" value="${state.taskDraft.schedule.maxConcurrency}" /></div>
                </div>
                <div class="row">
                  <div class="field" style="margin:0;"><label>队列策略</label><select id="aiQueue"><option>${state.taskDraft.schedule.queue}</option><option>FIFO</option></select></div>
                  <div class="field" style="margin:0;"><label>资源池</label><select id="aiPool"><option>${state.taskDraft.schedule.pool}</option><option>GPU专项池</option></select></div>
                </div>
                <div class="field" style="margin:0;"><label>资源配额</label><input id="aiRes" value="${state.taskDraft.schedule.resource}" /></div>
              </div>
              <div style="margin-top:12px;" class="kv">
                <div class="k">输出</div><div class="v"><span class="badge">候选标注</span> <span class="badge">置信度排序</span> <span class="badge">一键确认</span></div>
                <div class="k">风控</div><div class="v"><span class="badge">低置信度进入人工队列</span> <span class="badge">抽检/埋雷联动</span></div>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">队列状态（示例）</div>
              <div style="margin-top:12px;">
                <table class="table">
                  <thead><tr><th>任务</th><th>模型</th><th>资源</th><th>状态</th></tr></thead>
                  <tbody>
                    <tr><td class="mono">AIQ-0610-01</td><td>构件检测+OCR</td><td>${state.taskDraft.schedule.resource}</td><td><span class="badge warn">运行中</span></td></tr>
                    <tr><td class="mono">AIQ-0610-00</td><td>关键帧</td><td>CPU×8</td><td><span class="badge success">完成</span></td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;

  const batch = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">批量与联想（算子一键调用）</div>
              <div class="cardDesc">对已导入清单执行 OCR/去噪/关键帧/格式校验/实体抽取等算子（原型演示）。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <button class="btn btnSecondary" id="btnOpRun" type="button">一键运行算子链</button>
              <button class="btn btnGhost" id="btnOpSave" type="button">保存为模板</button>
            </div>
          </div>
          <div class="split">
            <div>
              <div class="cardTitle" style="font-size:14px;">算子面板（示例）</div>
              <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
                <span class="badge">OCR字段抽取</span>
                <span class="badge">视频关键帧</span>
                <span class="badge">目标跟踪</span>
                <span class="badge">BIM构件映射</span>
                <span class="badge">文本实体识别</span>
                <span class="badge">一致性校验</span>
              </div>
              <div style="margin-top:12px;" class="kv">
                <div class="k">联想</div><div class="v"><span class="badge">复制标注</span> <span class="badge">相似构件联想</span> <span class="badge">跨帧联动</span></div>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">执行日志（示例）</div>
              <div style="margin-top:12px;">
                <table class="table">
                  <thead><tr><th>算子</th><th>输入</th><th>输出</th><th>状态</th></tr></thead>
                  <tbody>
                    <tr><td>OCR字段抽取</td><td>12页</td><td>46实体</td><td><span class="badge success">完成</span></td></tr>
                    <tr><td>关键帧</td><td>150帧</td><td>30关键帧</td><td><span class="badge success">完成</span></td></tr>
                    <tr><td>一致性校验</td><td>标签库</td><td>2告警</td><td><span class="badge warn">待处理</span></td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;

  const hotkey = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">快捷键与角色模板</div>
              <div class="cardDesc">按角色加载快捷键与工具集，降低学习成本（原型演示）。</div>
            </div>
            <button class="btn btnPrimary" id="btnHotkeyApply" type="button">应用到当前角色</button>
          </div>
          <div class="split">
            <div>
              <div class="field" style="margin:0;"><label>角色</label><select id="hkRole"><option>标注员</option><option>审核员</option><option>专家组</option></select></div>
              <div style="margin-top:12px;">
                <table class="table">
                  <thead><tr><th>动作</th><th>快捷键</th><th>说明</th></tr></thead>
                  <tbody>
                    <tr><td>一键确认候选</td><td class="mono">Shift+Enter</td><td>置信度≥阈值</td></tr>
                    <tr><td>打回整改</td><td class="mono">Ctrl+Backspace</td><td>生成整改单</td></tr>
                    <tr><td>提交仲裁</td><td class="mono">Ctrl+Alt+A</td><td>冲突入队</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">工具集</div>
              <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
                <span class="badge primary">矩形框</span>
                <span class="badge primary">多边形</span>
                <span class="badge">点标注</span>
                <span class="badge">文本实体</span>
                <span class="badge">轨迹回放</span>
              </div>
            </div>
          </div>
        </div>
      `;

  const synth = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">自动数据合成（QA/JSONL导出）</div>
              <div class="cardDesc">将工程文本/标注结果自动生成 SFT/RLHF 数据，支持 JSONL 导出与版本管理（原型演示）。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <button class="btn btnSecondary" id="btnSynthGen" type="button">生成</button>
              <button class="btn btnPrimary" id="btnSynthExport" type="button">导出JSONL</button>
            </div>
          </div>
          <div class="split">
            <div>
              <div class="row">
                <div class="field" style="margin:0;"><label>数据源</label><select id="synSrc"><option>验收报告（文本）</option><option>图纸构件标注</option><option>隐患标注记录</option></select></div>
                <div class="field" style="margin:0;"><label>任务类型</label><select id="synType"><option>SFT（指令-回复）</option><option>RLHF（偏好/评分）</option></select></div>
              </div>
              <div class="field" style="margin:0;"><label>输出版本</label><input id="synVer" value="jsonl-v0.1" /></div>
              <div style="margin-top:12px;" class="kv">
                <div class="k">格式</div><div class="v"><span class="badge">instruction</span> <span class="badge">input</span> <span class="badge">output</span> <span class="badge">score</span></div>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">预览（示例）</div>
              <div style="margin-top:12px;">
                <table class="table">
                  <thead><tr><th>instruction</th><th>output</th><th>score</th></tr></thead>
                  <tbody>
                    <tr><td>从验收报告中抽取构件与结论</td><td class="mono">{"comp":"梁L500×250","result":"合格"}</td><td>0.92</td></tr>
                    <tr><td>给出隐患整改建议</td><td class="mono">{"hazard":"未戴安全帽","action":"佩戴后复工"}</td><td>0.88</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;

  const body = (step === 'pre') ? pre
    : (step === 'batch') ? batch
      : (step === 'hotkey') ? hotkey
        : synth;

  return `<div class="pageGrid">${head}${body}</div>`;
}

function wireAIPage() {
  const role = String(state.currentUser?.role || 'annotator');
  const dry = $('#btnAiDryRun');
  if (dry) dry.addEventListener('click', () => toast('success', '已完成', '干跑评估完成（原型演示）'));
  const sub = $('#btnAiSubmit');
  if (sub) sub.addEventListener('click', () => toast('success', '已提交', '预标注任务已进入队列（原型演示）'));

  const link = $('#btnAiLinkCfg');
  if (link && role === 'admin') link.addEventListener('click', () => {
    if (state.adminSyncing?.aiLink) return;
    const list = (state.tasks || []).slice(0, 12);
    const opts = list.map(t => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.id)} · ${escapeHTML(t.name)}</option>`).join('') || '<option value="">—</option>';
    const body = `
          <div class="field" style="margin:0;">
            <label>选择任务</label>
            <select id="aiLinkTask">${opts}</select>
          </div>
          <div class="muted" style="margin-top:10px;">将把当前预标注参数同步到该任务配置（原型演示）。</div>
        `;
    const actions = `
          <button class="btn btnPrimary" id="aiLinkOk" type="button">确认关联</button>
          <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
        `;
    openPlatformModal({ title: '关联任务配置', desc: '预标注参数联动任务配置', bodyHTML: body, actionsHTML: actions });

    const ok = $('#aiLinkOk');
    if (ok) ok.addEventListener('click', () => {
      const tid = $('#aiLinkTask') ? $('#aiLinkTask').value : '';
      if (!tid) { toast('error', '未选择任务', '请选择一个任务'); return; }
      state.adminSyncing.aiLink = true;
      closePlatformModal();
      try { loadTask(tid); } catch { }
      const thr = Math.max(50, Math.min(99, Number($('#aiThr') ? $('#aiThr').value : Math.round(state.taskDraft.label.confidenceThreshold * 100)) || 95));
      state.taskDraft.label.confidenceThreshold = thr / 100;
      state.taskDraft.schedule.maxConcurrency = Number($('#aiConc') ? $('#aiConc').value : state.taskDraft.schedule.maxConcurrency) || state.taskDraft.schedule.maxConcurrency;
      state.taskDraft.schedule.queue = String($('#aiQueue') ? $('#aiQueue').value : state.taskDraft.schedule.queue);
      state.taskDraft.schedule.pool = String($('#aiPool') ? $('#aiPool').value : state.taskDraft.schedule.pool);
      state.taskDraft.schedule.resource = String($('#aiRes') ? $('#aiRes').value : state.taskDraft.schedule.resource);
      setDirty(true);
      setTimeout(() => {
        state.adminSyncing.aiLink = false;
        toast('success', '已关联', `已同步预标注参数到任务：${tid}（原型演示）`);
        setFlow('config');
        renderCenterFlow();
        renderRightFlow();
      }, 600);
    });
  });

  const batch = $('#btnAiBatchManage');
  if (batch && role === 'admin') batch.addEventListener('click', () => {
    if (state.adminSyncing?.aiBatch) return;
    const rows = (state.tasks || []).slice(0, 8).map(t => {
      const st = (t.status === '进行中') ? 'running' : 'idle';
      return `<tr><td class="mono">${escapeHTML(t.id)}</td><td>${escapeHTML(t.name)}</td><td><span class="badge ${st === 'running' ? 'success' : ''}">${st === 'running' ? '运行中' : '待提交'}</span></td><td style="text-align:right;"><button class="miniBtn" data-aiq="pause" data-id="${escapeHTML(t.id)}" type="button">暂停</button> <button class="miniBtn" data-aiq="resume" data-id="${escapeHTML(t.id)}" type="button">恢复</button></td></tr>`;
    }).join('') || `<tr><td colspan="4" class="muted">暂无预标注队列</td></tr>`;
    const body = `
          <div class="cardTitle" style="font-size:14px;">预标注队列（示例）</div>
          <div class="cardDesc" style="display:block;">支持批量查看/暂停/恢复多个预标注任务（原型演示）。</div>
          <div style="margin-top:12px;"><table class="table"><thead><tr><th style="width:110px;">任务</th><th>名称</th><th style="width:100px;">状态</th><th style="width:160px;"></th></tr></thead><tbody id="aiQueueTable">${rows}</tbody></table></div>
        `;
    const actions = `<button class="btn btnPrimary" id="btnClosePlatform" type="button">关闭</button>`;
    openPlatformModal({ title: '批量管理预标注任务', desc: '队列查看/暂停/恢复（原型演示）', bodyHTML: body, actionsHTML: actions });
    const tb = $('#aiQueueTable');
    if (tb) tb.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-aiq]');
      if (!btn) return;
      const act = btn.getAttribute('data-aiq');
      const id = btn.getAttribute('data-id');
      toast('success', '已操作', `${act === 'pause' ? '已暂停' : '已恢复'}：${id}（原型演示）`);
    });
  });
  const op = $('#btnOpRun');
  if (op) op.addEventListener('click', () => toast('success', '已运行', '算子链已运行并产出候选（原型演示）'));
  const opS = $('#btnOpSave');
  if (opS) opS.addEventListener('click', () => toast('success', '已保存', '算子模板已保存（原型演示）'));
  const hk = $('#btnHotkeyApply');
  if (hk) hk.addEventListener('click', () => toast('success', '已应用', '快捷键已应用到当前角色（原型演示）'));
  const g = $('#btnSynthGen');
  if (g) g.addEventListener('click', () => toast('success', '已生成', '已生成合成数据（原型演示）'));
  const e = $('#btnSynthExport');
  if (e) e.addEventListener('click', () => toast('success', '已导出', 'JSONL已导出（原型演示）'));
}

function syncPrelabelAuto() {
  if (!state.taskDraft.anno) state.taskDraft.anno = { annotationType: '分类', prelabelEnabled: false, prelabelModel: '' };
  if (typeof state.taskDraft.anno.prelabelEnabled !== 'boolean') state.taskDraft.anno.prelabelEnabled = false;
  if (!state.taskDraft.label) state.taskDraft.label = { confidenceThreshold: 0.95 };

  const enabled = !!state.taskDraft.anno.prelabelEnabled;
  if (!enabled) {
    state.taskDraft.anno.prelabelModel = '';
    state.taskDraft.prelabel = {};
    return;
  }

  const anno = String(state.taskDraft.anno?.annotationType || '分类');
  const input = normalizeInputType(state.taskDraft.inputType);
  const list = PLATFORM_PRELABEL_MODELS.filter(m => (m.modalities || []).includes(input));

  const wantText = (input === 'text') || anno.includes('OCR') || anno.includes('文本') || anno.includes('抽取');

  let pick = null;
  if (wantText) {
    pick = list.find(m => m.id === 'pm_003') || null;
  }
  if (!pick && (input === 'img' || input === 'video') && anno === '分类') {
    pick = list.find(m => m.id === 'pm_002') || null;
  }
  if (!pick) pick = list.find(m => m.id === 'pm_001') || list[0] || null;

  if (!pick) {
    state.taskDraft.anno.prelabelModel = '';
    state.taskDraft.prelabel = {};
    return;
  }

  const latest = (pick.versions || [])[pick.versions.length - 1] || (pick.versions || [])[0] || 'v1';
  const prev = state.taskDraft.prelabel || {};
  const keepName = String(prev.strategy || '');
  const st = (pick.strategies || []).find(x => x.name === keepName)
    || (pick.strategies || [])[0]
    || { name: '默认策略', threshold: state.taskDraft.label?.confidenceThreshold || 0.95 };

  state.taskDraft.prelabel = { modelId: pick.id, modelName: pick.name, modelVersion: latest, strategy: st.name, threshold: st.threshold };
  state.taskDraft.anno.prelabelModel = `${pick.name}-${latest}（${st.name}）`;
}

function autoPickPrelabelModel(enableOnPick = true) {
  if (!state.taskDraft.anno) state.taskDraft.anno = { annotationType: '分类', prelabelEnabled: false, prelabelModel: '' };
  if (enableOnPick) state.taskDraft.anno.prelabelEnabled = true;
  syncPrelabelAuto();
}

function generateKeywords() {
  toast('success', '关键词提取中', 'AI正在识别候选标注（原型演示）');
  setTimeout(() => {
    toast('success', '已生成候选', '候选：梁L500×250、柱C40、合格、待整改（点击文本可确认）');
    setDirty(true);
  }, 650);
}

