function getDataSourceById(id) {
  const key = String(id || '');
  return PLATFORM_DATA_SOURCES.find(x => x.id === key) || null;
}

function ensureDatasetStore() {
  if (state.datasetStore && Array.isArray(state.datasetStore.datasets)) return;
  const cur = String(state.taskDraft?.dataset || '未命名数据集');
  state.datasetStore = {
    datasets: [
      { id: 'dset_001', name: cur, category: '行业专识', versions: ['v1', 'v2'], status: '可用', tasks: [activeTask()?.id || ''], logs: [] },
      { id: 'dset_002', name: '住建通用-安全隐患库', category: '行业通识', versions: ['v1'], status: '可用', tasks: [], logs: [] }
    ]
  };
}

function openDatasetLogModal() {
  ensureDatasetStore();
  const opts = state.datasetStore.datasets.map(d => `<option value="${escapeHTML(d.name)}">${escapeHTML(d.name)}</option>`).join('');
  const body = `
        <div class="row" style="align-items:flex-end;">
          <div class="field" style="margin:0; flex:1;">
            <label>数据集</label>
            <select id="dlog_name">${opts}</select>
          </div>
          <div class="field" style="margin:0; width:220px;">
            <label>回滚到版本</label>
            <select id="dlog_rollback"></select>
          </div>
        </div>
        <div style="margin-top:12px;" id="dlog_list"></div>
      `;
  const actions = `
        <button class="btn btnDanger" id="btnDlogRollback" type="button">回滚</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;
  openPlatformModal({ title: '数据集版本 · 日志与回滚', desc: '原型演示：记录版本变更说明并支持回滚', bodyHTML: body, actionsHTML: actions });

  const nameSel = $('#dlog_name');
  const rbSel = $('#dlog_rollback');
  const wrap = $('#dlog_list');

  function render() {
    const name = String(nameSel?.value || '');
    const d = datasetByName(name);
    if (!d || !wrap || !rbSel) return;
    const logs = Array.isArray(d.logs) ? d.logs : [];
    rbSel.innerHTML = (d.versions || []).map(v => `<option value="${escapeHTML(v)}">${escapeHTML(v)}</option>`).join('');
    rbSel.value = datasetLatestVersion(d);
    wrap.innerHTML = `
          <table class="table">
            <thead><tr><th>时间</th><th>版本</th><th>说明</th></tr></thead>
            <tbody>
              ${(logs.slice().reverse().slice(0, 12)).map(l => `<tr><td class="mono">${new Date(l.time || Date.now()).toLocaleString()}</td><td><span class="badge">${escapeHTML(l.version || '')}</span></td><td>${escapeHTML(l.note || '')}</td></tr>`).join('') || `<tr><td colspan="3" class="muted">暂无日志</td></tr>`}
            </tbody>
          </table>
        `;
  }

  if (nameSel) nameSel.onchange = render;
  render();

  const rb = $('#btnDlogRollback');
  if (rb) rb.onclick = () => {
    const name = String(nameSel?.value || '');
    const d = datasetByName(name);
    if (!d) { toast('error', '无法回滚', '未找到数据集'); return; }
    const target = String(rbSel?.value || '');
    if (!target) { toast('error', '无法回滚', '未选择版本'); return; }
    const idx = (d.versions || []).indexOf(target);
    if (idx < 0) { toast('error', '无法回滚', '版本不存在'); return; }
    d.versions = (d.versions || []).slice(0, idx + 1);
    if (!Array.isArray(d.logs)) d.logs = [];
    d.logs.push({ time: Date.now(), version: target, note: `回滚到 ${target}` });
    toast('success', '已回滚', `已回滚到 ${target}`);
    $('#platformMask').style.display = 'none';
    state.dataAssetTab = 'dataset';
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  };
}

function datasetByName(name) {
  ensureDatasetStore();
  const n = String(name || '');
  return state.datasetStore.datasets.find(d => d.name === n) || null;
}

function datasetLatestVersion(d) {
  const vs = (d && Array.isArray(d.versions)) ? d.versions : [];
  return vs.length ? vs[vs.length - 1] : 'v1';
}

function bumpVersion(v) {
  const s = String(v || 'v1');
  const m = s.match(/v(\d+)/i);
  const n = m ? (Number(m[1]) + 1) : 2;
  return 'v' + n;
}

function openDataSourceUploadModal() {
  ensureDatasetStore();
  const dsOpts = state.datasetStore.datasets.map(d => `<option>${escapeHTML(d.name)}</option>`).join('');
  const body = `
        <div class="row" style="align-items:flex-end;">
          <div class="field" style="margin:0; flex:1;">
            <label>默认归属数据集（可选）</label>
            <select id="upl_dataset">${dsOpts}</select>
          </div>
          <div class="field" style="margin:0; flex:1;">
            <label>默认类型</label>
            <select id="upl_type"><option>CAD</option><option>BIM</option><option>图像</option><option>视频</option><option>文本</option></select>
          </div>
        </div>
        <div class="field" style="margin-top:10px;">
          <label>批量添加（每行一条：名称, 地址）</label>
          <textarea id="upl_batch" placeholder="示例：\n结构图纸-FTP, ftp://example.com/projectA/cad/\n安全帽-OSS, oss://bucket/path/img/">结构图纸-FTP, ftp://example.com/projectA/cad/
安全帽-OSS, oss://bucket/path/img/</textarea>
        </div>
        <div class="field" style="margin-top:10px;">
          <label>备注（可选）</label>
          <input id="upl_note" value="住建场景数据源（地址型配置）" />
        </div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnUplSubmit" type="button">批量添加</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
      `;
  openPlatformModal({ title: '数据源管理 · 批量添加', desc: '仅登记存储地址：用于任务引用；不在数据源侧做数据分组', bodyHTML: body, actionsHTML: actions });
  const btn = $('#btnUplSubmit');
  if (btn) btn.onclick = () => {
    const dataset = String($('#upl_dataset')?.value || state.taskDraft.dataset);
    const type = String($('#upl_type')?.value || 'CAD');
    const note = String($('#upl_note')?.value || '');
    const raw = String($('#upl_batch')?.value || '').trim();
    const lines = raw.split(/\n+/).map(x => x.trim()).filter(Boolean);
    if (!lines.length) { toast('error', '添加失败', '请至少输入一条数据源'); return; }
    lines.slice(0, 60).forEach(line => {
      const parts = line.split(',').map(x => x.trim()).filter(Boolean);
      const name = parts[0] || ('数据源-' + String(Date.now()).slice(-6));
      const endpoint = parts[1] || '';
      const id = 'ds_' + String(Date.now()) + '_' + String(Math.abs(hashCode(name + endpoint)) % 1000).padStart(3, '0');
      PLATFORM_DATA_SOURCES.unshift({
        id,
        name,
        dataset,
        endpoint,
        protocol: endpoint.startsWith('s3://') ? 'S3' : endpoint.startsWith('oss://') ? 'OSS' : endpoint.startsWith('http') ? 'HTTP' : endpoint.startsWith('ftp') ? 'FTP' : '',
        type,
        note,
        conn: { status: 'unknown', checkedAt: null, latencyMs: null, msg: '' }
      });
    });
    $('#platformMask').style.display = 'none';
    toast('success', '已添加', `已添加 ${Math.min(lines.length, 60)} 条数据源`);
    state.dataAssetTab = 'source';
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  };
}

function openDataSourceValidateModal() {
  const list = (PLATFORM_DATA_SOURCES || []).slice(0, 10);
  const rows = list.map((d, i) => {
    const st = d.conn?.status || 'unknown';
    const tag = st === 'ok' ? 'success' : st === 'fail' ? 'danger' : st === 'testing' ? 'warn' : '';
    const txt = st === 'ok' ? '可用' : st === 'fail' ? '不可用' : st === 'testing' ? '测试中' : '未测试';
    return `<tr>
          <td><input type="radio" name="dsPick" value="${d.id}" ${i === 0 ? 'checked' : ''}/></td>
          <td><strong>${escapeHTML(d.name)}</strong><div class="muted mono" style="font-size:12px; margin-top:4px;">${escapeHTML(d.endpoint || '—')}</div></td>
          <td><span class="badge">${escapeHTML(d.protocol || '—')}</span> <span class="badge">${escapeHTML(d.type || d.source?.type || '—')}</span></td>
          <td><span class="badge ${tag}">${txt}</span></td>
        </tr>`;
  }).join('');
  const body = `
        <div class="kv">
          <div class="k">测试项</div><div class="v"><span class="badge">连通性</span> <span class="badge">鉴权</span> <span class="badge">目录可读</span></div>
          <div class="k">输出</div><div class="v"><span class="badge">延迟</span> <span class="badge">失败原因</span></div>
        </div>
        <div style="margin-top:12px;">
          <table class="table">
            <thead><tr><th></th><th>数据源</th><th>协议/类型</th><th>状态</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div style="margin-top:12px;" id="dsValProgress" class="kv" style="display:none;"></div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnValRun" type="button">开始测试</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;
  openPlatformModal({ title: '数据源管理 · 测试连接', desc: '测试存储地址的连通性与可读性（原型演示）', bodyHTML: body, actionsHTML: actions });
  const run = $('#btnValRun');
  if (run) run.onclick = () => {
    const picked = ($('input[name="dsPick"]:checked')?.value) || '';
    const ds = getDataSourceById(picked);
    if (!ds) { toast('error', '无法测试', '未选择数据源'); return; }
    if (!ds.conn) ds.conn = { status: 'unknown', checkedAt: null, latencyMs: null, msg: '' };
    ds.conn.status = 'testing';
    const wrap = $('#dsValProgress');
    if (wrap) {
      wrap.innerHTML = `<div class="k">进度</div><div class="v"><span class="badge warn">测试中</span> <span class="badge">0%</span></div>`;
    }
    setTimeout(() => {
      const latency = 40 + (Math.abs(hashCode(ds.id + (ds.endpoint || ''))) % 180);
      const ok = (Math.abs(hashCode((ds.endpoint || '') + ds.id)) % 100) >= 12;
      ds.conn = { status: ok ? 'ok' : 'fail', checkedAt: Date.now(), latencyMs: latency, msg: ok ? 'OK' : '认证失败/路径不可读（示例）' };
      if (wrap) {
        wrap.innerHTML = `
              <div class="k">结论</div><div class="v"><span class="badge ${ok ? 'success' : 'danger'}">${ok ? '可用' : '不可用'}</span> <span class="badge">延迟 ${latency}ms</span></div>
              <div class="k">原因</div><div class="v">${ok ? '<span class="badge success">地址可读</span>' : `<span class="badge warn">${escapeHTML(ds.conn.msg)}</span>`}</div>
            `;
      }
      toast(ok ? 'success' : 'error', ok ? '测试通过' : '测试失败', ok ? '地址可用于任务引用' : '请修正地址或凭证');
      renderCenterFlow();
      renderRightFlow();
    }, 550);
  };
}

function openDatasetCreateModal() {
  ensureDatasetStore();
  const body = `
        <div class="field" style="margin:0;">
          <label>数据集名称</label>
          <input id="dset_name" value="新建数据集" />
        </div>
        <div class="row" style="margin-top:10px;">
          <div class="field" style="margin:0; flex:1;">
            <label>分类</label>
            <select id="dset_cat"><option>通识</option><option>行业通识</option><option selected>行业专识</option></select>
          </div>
          <div class="field" style="margin:0; flex:1;">
            <label>初始版本</label>
            <input id="dset_ver" value="v1" />
          </div>
        </div>
        <div class="field" style="margin-top:10px;">
          <label>说明</label>
          <textarea id="dset_desc">用于住建场景训练数据沉淀</textarea>
        </div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnDsetCreate" type="button">创建</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
      `;
  openPlatformModal({ title: '数据集管理 · 新建数据集', desc: '创建数据集资产并支持版本控制与任务关联', bodyHTML: body, actionsHTML: actions });
  const btn = $('#btnDsetCreate');
  if (btn) btn.onclick = () => {
    const name = String($('#dset_name')?.value || '').trim();
    if (!name) { toast('error', '创建失败', '数据集名称不能为空'); return; }
    const cat = String($('#dset_cat')?.value || '行业专识');
    const ver = String($('#dset_ver')?.value || 'v1');
    if (state.datasetStore.datasets.some(d => d.name === name)) {
      toast('error', '创建失败', '数据集名称已存在');
      return;
    }
    state.datasetStore.datasets.unshift({ id: 'dset_' + Date.now(), name, category: cat, versions: [ver], status: '可用', tasks: [] });
    $('#platformMask').style.display = 'none';
    toast('success', '已创建', '数据集已创建');
    state.dataAssetTab = 'dataset';
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  };
}

function openDatasetNewVersionModal() {
  ensureDatasetStore();
  const opts = state.datasetStore.datasets.map(d => `<option value="${escapeHTML(d.name)}">${escapeHTML(d.name)}（${escapeHTML(datasetLatestVersion(d))}）</option>`).join('');
  const body = `
        <div class="row" style="align-items:flex-end;">
          <div class="field" style="margin:0; flex:1;">
            <label>选择数据集</label>
            <select id="dsv_name">${opts}</select>
          </div>
          <div class="field" style="margin:0; flex:1;">
            <label>变更说明</label>
            <input id="dsv_note" value="合入新批次数据" />
          </div>
        </div>
        <div style="margin-top:12px;" class="kv">
          <div class="k">动作</div><div class="v"><span class="badge">生成新版本号</span> <span class="badge">冻结历史版本</span></div>
        </div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnDsvCreate" type="button">生成新版本</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">取消</button>
      `;
  openPlatformModal({ title: '数据集管理 · 生成新版本', desc: '为数据集生成可追溯版本号并记录变更说明', bodyHTML: body, actionsHTML: actions });
  const btn = $('#btnDsvCreate');
  if (btn) btn.onclick = () => {
    const name = String($('#dsv_name')?.value || '');
    const d = datasetByName(name);
    if (!d) { toast('error', '生成失败', '未找到数据集'); return; }
    const next = bumpVersion(datasetLatestVersion(d));
    d.versions.push(next);
    if (!Array.isArray(d.logs)) d.logs = [];
    d.logs.push({ time: Date.now(), version: next, note: String($('#dsv_note')?.value || '生成新版本') });
    $('#platformMask').style.display = 'none';
    toast('success', '已生成', `已生成新版本 ${next}`);
    state.dataAssetTab = 'dataset';
    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
  };
}

function getModelById(id) {
  const key = String(id || '');
  return PLATFORM_PRELABEL_MODELS.find(x => x.id === key) || null;
}

function getStandardByDraftSpec(spec) {
  const lib = String(spec?.lib || '');
  const name = String(spec?.name || '');
  const found = PLATFORM_STANDARDS.find(s => s.lib === lib && s.name === name) || null;
  if (found) return found;
  if (spec && spec.manualTemplateJson) {
    return {
      id: 'std_manual',
      lib: lib || '自定义标准库',
      name: name || '自定义标准',
      sceneTags: ['手动输入'],
      versions: [
        {
          version: String(spec.version || 'v1.0'),
          template: String(spec.template || 'Manual-Template'),
          templateJson: spec.manualTemplateJson,
          impact: { latest: true, msg: '手动输入标准：仅对当前任务生效' }
        }
      ]
    };
  }
  return null;
}

function getStandardVersion(standard, version) {
  if (!standard) return null;
  const v = String(version || '');
  return standard.versions.find(x => x.version === v) || null;
}

function openDataSourceDetailModal(dsId) {
  const ds = getDataSourceById(dsId);
  if (!ds) { toast('error', '无法打开', '未找到平台数据源（原型演示）'); return; }
  const endpoint = ds.endpoint || ds?.source?.endpoint || '';
  const proto = ds.protocol || (endpoint.startsWith('s3://') ? 'S3' : endpoint.startsWith('oss://') ? 'OSS' : endpoint.startsWith('http') ? 'HTTP' : endpoint.startsWith('ftp') ? 'FTP' : '—');
  const conn = ds.conn || { status: 'unknown', checkedAt: null, latencyMs: null, msg: '' };
  const st = conn.status;
  const stTxt = st === 'ok' ? '可用' : st === 'fail' ? '不可用' : st === 'testing' ? '测试中' : '未测试';
  const body = `
        <div class="kv">
          <div class="k">数据源</div><div class="v"><span class="mono">${ds.id}</span> · ${ds.name}</div>
          <div class="k">地址</div><div class="v"><span class="mono">${escapeHTML(endpoint || '—')}</span></div>
          <div class="k">协议/类型</div><div class="v"><span class="badge">${escapeHTML(proto)}</span> <span class="badge">${escapeHTML(ds.type || ds.source?.type || '—')}</span></div>
          <div class="k">连接状态</div><div class="v"><span class="badge ${st === 'ok' ? 'success' : st === 'fail' ? 'danger' : st === 'testing' ? 'warn' : ''}">${stTxt}</span> ${conn.latencyMs ? `<span class="badge">${conn.latencyMs}ms</span>` : ''}</div>
          <div class="k">备注</div><div class="v">${escapeHTML(ds.note || '')}</div>
        </div>
      `;
  const actions = `
        <button class="btn btnSecondary" id="btnDsSampleModal" type="button">测试连接</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;
  openPlatformModal({ title: '数据源管理 · 详情', desc: '数据源仅登记存储地址；用于任务引用与连通性检查', bodyHTML: body, actionsHTML: actions });
  const btn = $('#btnDsSampleModal');
  if (btn) btn.onclick = () => openDataSourceSampleModal(ds.id);
}

function openDataSourceSampleModal(dsId) {
  const ds = getDataSourceById(dsId);
  if (!ds) { toast('error', '无法打开', '未找到平台数据源（原型演示）'); return; }
  const endpoint = ds.endpoint || '';
  const conn = ds.conn || { status: 'unknown', checkedAt: null, latencyMs: null, msg: '' };
  const ok = conn.status === 'ok';
  const body = `
        <div class="kv">
          <div class="k">数据源</div><div class="v"><span class="mono">${ds.id}</span> · ${ds.name}</div>
          <div class="k">地址</div><div class="v"><span class="mono">${escapeHTML(endpoint || '—')}</span></div>
          <div class="k">结论</div><div class="v"><span class="badge ${ok ? 'success' : 'danger'}">${ok ? '可用' : '不可用'}</span> ${conn.latencyMs ? `<span class="badge">延迟 ${conn.latencyMs}ms</span>` : ''}</div>
          <div class="k">原因</div><div class="v"><span class="badge">${escapeHTML(conn.msg || (ok ? 'OK' : '未测试'))}</span></div>
        </div>
      `;
  const actions = `
        <button class="btn btnPrimary" id="btnDsAdopt" type="button">返回并继续</button>
        <button class="btn btnGhost" id="btnClosePlatform" type="button">关闭</button>
      `;
  openPlatformModal({ title: '数据源管理 · 连接测试结果', desc: '展示最近一次连接测试结果（原型演示）', bodyHTML: body, actionsHTML: actions });
  const btn = $('#btnDsAdopt');
  if (btn) btn.onclick = () => { $('#platformMask').style.display = 'none'; };
}

function openStandardTemplateModal() {
  const std = getStandardByDraftSpec(state.taskDraft.spec);
  const ver = getStandardVersion(std, state.taskDraft.spec?.version);
  if (!std || !ver) { toast('error', '无法打开', '未找到平台标准/版本（原型演示）'); return; }
  const body = `
        <div class="kv">
          <div class="k">standard_id</div><div class="v"><span class="mono">${std.id}</span></div>
          <div class="k">标准名称</div><div class="v">${std.name} · <span class="badge primary">${ver.version}</span></div>
          <div class="k">模板</div><div class="v">${ver.template}</div>
          <div class="k">适用标签</div><div class="v">${(std.sceneTags || []).map(t => `<span class="badge">${t}</span>`).join(' ') || '—'}</div>
        </div>
        <div style="margin-top:12px;">
          <div class="cardTitle" style="font-size:14px;">模板结构（JSON / 可映射到标注UI）</div>
          <div class="cardDesc" style="display:block;">标签体系、属性字段、判定规则、验收口径（示例）。</div>
          <div style="margin-top:10px;">${platformJsonBlock(ver.templateJson)}</div>
        </div>
      `;
  openPlatformModal({ title: '标注标准管理 · 模板预览（只读）', desc: 'standard_id + version；模板结构可映射到标注界面与质检规则', bodyHTML: body });
}

function openStandardTemplateModalById(standardId, version) {
  const sid = String(standardId || '');
  const std = PLATFORM_STANDARDS.find(x => x.id === sid) || null;
  const ver = getStandardVersion(std, version) || (std?.versions?.[0] || null);
  if (!std || !ver) { toast('error', '无法打开', '未找到平台标准/版本（原型演示）'); return; }
  const body = `
        <div class="kv">
          <div class="k">standard_id</div><div class="v"><span class="mono">${std.id}</span></div>
          <div class="k">标准名称</div><div class="v">${std.name} · <span class="badge primary">${ver.version}</span></div>
          <div class="k">模板</div><div class="v">${ver.template}</div>
          <div class="k">适用标签</div><div class="v">${(std.sceneTags || []).map(t => `<span class="badge">${t}</span>`).join(' ') || '—'}</div>
        </div>
        <div style="margin-top:12px;">
          <div class="cardTitle" style="font-size:14px;">模板结构（JSON / 可映射到标注UI）</div>
          <div class="cardDesc" style="display:block;">标签体系、属性字段、判定规则、验收口径（示例）。</div>
          <div style="margin-top:10px;">${platformJsonBlock(ver.templateJson)}</div>
        </div>
      `;
  openPlatformModal({ title: '标注标准管理 · 模板预览（只读）', desc: 'standard_id + version；模板结构可映射到标注界面与质检规则', bodyHTML: body });
}

function openStandardImpactModal() {
  const std = getStandardByDraftSpec(state.taskDraft.spec);
  const ver = getStandardVersion(std, state.taskDraft.spec?.version);
  if (!std || !ver) { toast('error', '无法打开', '未找到平台标准/版本（原型演示）'); return; }
  const latest = (std.versions || []).find(v => v.impact && v.impact.latest) || (std.versions || [])[0];
  const msg = ver.impact?.msg || '—';
  const extra = (latest && latest.version !== ver.version) ? `<span class="badge warn">提示：存在更新版本 ${latest.version}</span>` : `<span class="badge success">已是最新版本</span>`;
  const body = `
        <div class="kv">
          <div class="k">standard_id</div><div class="v"><span class="mono">${std.id}</span></div>
          <div class="k">当前版本</div><div class="v"><span class="badge primary">${ver.version}</span> ${extra}</div>
          <div class="k">影响提示</div><div class="v">${msg}</div>
          <div class="k">说明</div><div class="v"><span class="badge">只提示，不强制迁移</span> <span class="badge">历史任务按引用版本可追溯</span></div>
        </div>
        <div style="margin-top:12px;">
          <div class="cardTitle" style="font-size:14px;">差异对比（示例）</div>
          <table class="table" style="margin-top:10px;">
            <thead><tr><th>项</th><th>变化</th><th>对在制任务</th></tr></thead>
            <tbody>
              <tr><td>字段</td><td class="mono">新增 quality / acceptance.consistency</td><td><span class="badge">不强制</span>（新任务建议升级）</td></tr>
              <tr><td>质检</td><td class="mono">一致性阈值口径更新</td><td><span class="badge warn">提示</span>（看板指标可能变化）</td></tr>
            </tbody>
          </table>
        </div>
      `;
  openPlatformModal({ title: '标注标准管理 · 变更影响（只提示）', desc: '版本升级影响分析：提示字段/口径变化，不强制迁移', bodyHTML: body });
}

function openStandardImpactModalById(standardId, version) {
  const sid = String(standardId || '');
  const std = PLATFORM_STANDARDS.find(x => x.id === sid) || null;
  const ver = getStandardVersion(std, version) || (std?.versions?.[0] || null);
  if (!std || !ver) { toast('error', '无法打开', '未找到平台标准/版本（原型演示）'); return; }
  const latest = (std.versions || []).find(v => v.impact && v.impact.latest) || (std.versions || [])[0];
  const msg = ver.impact?.msg || '—';
  const extra = (latest && latest.version !== ver.version) ? `<span class="badge warn">提示：存在更新版本 ${latest.version}</span>` : `<span class="badge success">已是最新版本</span>`;
  const body = `
        <div class="kv">
          <div class="k">standard_id</div><div class="v"><span class="mono">${std.id}</span></div>
          <div class="k">当前版本</div><div class="v"><span class="badge primary">${ver.version}</span> ${extra}</div>
          <div class="k">影响提示</div><div class="v">${msg}</div>
          <div class="k">说明</div><div class="v"><span class="badge">只提示，不强制迁移</span> <span class="badge">历史任务按引用版本可追溯</span></div>
        </div>
        <div style="margin-top:12px;">
          <div class="cardTitle" style="font-size:14px;">差异对比（示例）</div>
          <table class="table" style="margin-top:10px;">
            <thead><tr><th>项</th><th>变化</th><th>对在制任务</th></tr></thead>
            <tbody>
              <tr><td>字段</td><td class="mono">新增 quality / acceptance.consistency</td><td><span class="badge">不强制</span>（新任务建议升级）</td></tr>
              <tr><td>质检</td><td class="mono">一致性阈值口径更新</td><td><span class="badge warn">提示</span>（看板指标可能变化）</td></tr>
            </tbody>
          </table>
        </div>
      `;
  openPlatformModal({ title: '标注标准管理 · 变更影响（只提示）', desc: '版本升级影响分析：提示字段/口径变化，不强制迁移', bodyHTML: body });
}

function openDataSourcePickerModal() {
  const datasets = Array.from(new Set(PLATFORM_DATA_SOURCES.map(x => x.dataset)));
  const body = `
        <div class="row" style="align-items:flex-end;">
          <div class="field" style="margin:0; flex:1;">
            <label>搜索</label>
            <input id="dsPickSearch" placeholder="按名称/项目/类型过滤" />
          </div>
          <div class="field" style="margin:0; width:260px;">
            <label>数据集</label>
            <select id="dsPickDataset">
              <option value="">全部</option>
              ${datasets.map(d => `<option value="${d}" ${state.taskDraft.dataset === d ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
          </div>
        </div>
        <div style="margin-top:12px;" id="dsPickTableWrap"></div>
      `;
  openPlatformModal({ title: '数据源 · 列表选择（只引用）', desc: '选择数据源地址用于任务引用：支持详情/测试连接（原型演示）', bodyHTML: body });

  const wrap = $('#dsPickTableWrap');
  const input = $('#dsPickSearch');
  const sel = $('#dsPickDataset');

  function render() {
    const q = String(input?.value || '').trim().toLowerCase();
    const dset = String(sel?.value || '');
    const list = PLATFORM_DATA_SOURCES.filter(x => (!dset || x.dataset === dset)).filter(x => {
      if (!q) return true;
      const hay = `${x.name} ${x.dataset} ${x.endpoint || ''} ${x.protocol || ''} ${x.type || x.source?.type || ''} ${x.note || ''}`.toLowerCase();
      return hay.includes(q);
    });
    const rows = list.map(ds => {
      const endpoint = ds.endpoint || '';
      const proto = ds.protocol || (endpoint.startsWith('s3://') ? 'S3' : endpoint.startsWith('oss://') ? 'OSS' : endpoint.startsWith('http') ? 'HTTP' : endpoint.startsWith('ftp') ? 'FTP' : '—');
      const st = ds.conn?.status || 'unknown';
      const tag = st === 'ok' ? 'success' : st === 'fail' ? 'danger' : st === 'testing' ? 'warn' : '';
      const txt = st === 'ok' ? '可用' : st === 'fail' ? '不可用' : st === 'testing' ? '测试中' : '未测试';
      return `
            <tr>
              <td><div>${ds.name}</div><div class="muted mono">${ds.id}</div></td>
              <td class="mono">${escapeHTML(endpoint || '—')}</td>
              <td><span class="badge">${escapeHTML(proto)}</span> <span class="badge">${escapeHTML(ds.type || ds.source?.type || '—')}</span></td>
              <td><span class="badge ${tag}">${txt}</span> ${ds.conn?.latencyMs ? `<span class="badge">${ds.conn.latencyMs}ms</span>` : ''}</td>
              <td class="muted">${escapeHTML(ds.note || '—')}</td>
              <td>
                <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
                  <button class="miniBtn" data-act="choose" data-id="${ds.id}" type="button">选择</button>
                  <button class="miniBtn" data-act="detail" data-id="${ds.id}" type="button">详情</button>
                  <button class="miniBtn" data-act="sample" data-id="${ds.id}" type="button">测试</button>
                </div>
              </td>
            </tr>
          `;
    }).join('');
    wrap.innerHTML = `
          <table class="table">
            <thead><tr><th>数据源</th><th>地址</th><th>协议/类型</th><th>连接</th><th>备注</th><th style="width:240px; text-align:right;">操作</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="6" class="muted">无匹配数据源</td></tr>`}</tbody>
          </table>
        `;
  }

  if (input) input.oninput = render;
  if (sel) sel.onchange = render;
  if (state.taskDraft.dataset && sel && !sel.value) sel.value = state.taskDraft.dataset;
  render();

  $('#platformBody').onclick = (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    const id = btn.getAttribute('data-id');
    if (act === 'detail') return openDataSourceDetailModal(id);
    if (act === 'sample') return openDataSourceSampleModal(id);
    if (act === 'choose') {
      const ds = getDataSourceById(id);
      if (!ds) return;
      state.taskDraft.dataset = ds.dataset;
      state.taskDraft.dataSource = { id: ds.id, name: ds.name };
      syncIngestFromDataSource();
      setDirty(true);
      $('#platformMask').style.display = 'none';
      renderCenterFlow();
      renderRightFlow();
    }
  };
}

function openStandardPickerModal() {
  const libs = Array.from(new Set(PLATFORM_STANDARDS.map(x => x.lib)));
  const body = `
        <div class="row" style="align-items:flex-end;">
          <div class="field" style="margin:0; flex:1;">
            <label>搜索</label>
            <input id="stdPickSearch" placeholder="按标准名称/ID/场景过滤" />
          </div>
          <div class="field" style="margin:0; width:260px;">
            <label>标准库</label>
            <select id="stdPickLib">
              <option value="">全部</option>
              ${libs.map(l => `<option value="${l}" ${state.taskDraft.spec?.lib === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
        </div>
        <div style="margin-top:12px;" id="stdPickTableWrap"></div>
      `;
  openPlatformModal({ title: '平台标注标准 · 列表选择（只引用）', desc: '从平台标准主库中选择：每行支持模板预览/变更影响；选择后回填任务草稿', bodyHTML: body });

  const wrap = $('#stdPickTableWrap');
  const input = $('#stdPickSearch');
  const sel = $('#stdPickLib');

  function render() {
    const q = String(input?.value || '').trim().toLowerCase();
    const lib = String(sel?.value || '');
    const list = PLATFORM_STANDARDS.filter(x => (!lib || x.lib === lib)).filter(x => {
      if (!q) return true;
      const hay = `${x.name} ${x.id} ${(x.sceneTags || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
    const rows = list.map(std => {
      const latest = (std.versions || []).find(v => v.impact?.latest) || (std.versions || [])[0];
      return `
            <tr>
              <td><div>${std.name}</div><div class="muted mono">${std.id}</div></td>
              <td>${std.lib}</td>
              <td><span class="badge primary">${latest?.version || '—'}</span></td>
              <td>${(std.sceneTags || []).slice(0, 2).map(t => `<span class="badge">${t}</span>`).join(' ') || '—'}</td>
              <td>
                <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
                  <button class="miniBtn" data-act="choose" data-id="${std.id}" data-ver="${latest?.version || ''}" type="button">选择</button>
                  <button class="miniBtn" data-act="preview" data-id="${std.id}" data-ver="${latest?.version || ''}" type="button">模板</button>
                  <button class="miniBtn" data-act="impact" data-id="${std.id}" data-ver="${latest?.version || ''}" type="button">影响</button>
                </div>
              </td>
            </tr>
          `;
    }).join('');
    wrap.innerHTML = `
          <table class="table">
            <thead><tr><th>标准</th><th>标准库</th><th>最新版本</th><th>场景标签</th><th style="width:240px; text-align:right;">操作</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="5" class="muted">无匹配标准</td></tr>`}</tbody>
          </table>
        `;
  }

  if (input) input.oninput = render;
  if (sel) sel.onchange = render;
  render();

  $('#platformBody').onclick = (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    const id = btn.getAttribute('data-id');
    const ver = btn.getAttribute('data-ver');
    const std = PLATFORM_STANDARDS.find(x => x.id === id);
    if (!std) return;
    if (act === 'choose') {
      const v = btn.getAttribute('data-ver') || (std.versions?.[0]?.version || '');
      const ver = getStandardVersion(std, v) || std.versions?.[0];
      state.taskDraft.spec.lib = std.lib;
      state.taskDraft.spec.name = std.name;
      state.taskDraft.spec.version = ver?.version || state.taskDraft.spec.version;
      state.taskDraft.spec.template = ver?.template || state.taskDraft.spec.template;
      setDirty(true);
      $('#platformMask').style.display = 'none';
      renderCenterFlow();
      renderRightFlow();
      return;
    }
    if (act === 'preview') return openStandardTemplateModalById(id, ver);
    if (act === 'impact') return openStandardImpactModalById(id, ver);
  };
}

function syncIngestFromDataSource() {
  const ds = state.taskDraft.dataSource;
  if (!(ds && ds.id)) return;
  if (!state.taskDraft.ingest) state.taskDraft.ingest = { imported: false, parsed: false, items: 0, lastImportAt: null, lastParseAt: null };
  state.taskDraft.ingest.imported = true;
  state.taskDraft.ingest.parsed = true;
  const meta = getDataSourceById(ds.id);
  state.taskDraft.ingest.items = Number(meta?.items) || 0;
  state.taskDraft.ingest.lastImportAt = state.taskDraft.ingest.lastImportAt || Date.now();
  state.taskDraft.ingest.lastParseAt = state.taskDraft.ingest.lastParseAt || Date.now();
}

function normalizeConfigStep(step) {
  const s = String(step || '').trim();
  if (['scene_data', 'assignments', 'qc_rules', 'review_rules'].includes(s)) return s;
  if (s === 'core') return 'scene_data';
  if (s === 'scene') return 'scene_data';
  if (s === 'strategy') return 'scene_data';
  if (s === 'anno_strategy') return 'scene_data';
  if (s === 'labels') return 'assignments';
  if (s === 'dispatch') return 'assignments';
  if (s === 'assignments') return 'assignments';
  if (s === 'labels_dispatch') return 'assignments'; // Fallback
  if (s === 'qc') return 'qc_rules';
  if (s === 'review') return 'review_rules';
  if (s === 'release') return 'review_rules';
  return 'scene_data';
}

function buildConfigHTML() {
  const step = normalizeConfigStep(state.taskDraft.step);
  const stepTitle = ({
    scene_data: '核心配置（数据集 + 标注类型 + 数据标准）',
    assignments: '任务分配',
    qc_rules: '质检规则',
    review_rules: '审核规则'
  }[step] || '核心配置');

  const typesText = typeLabel(state.taskDraft.inputType);

  const head = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">任务配置 · ${stepTitle}</div>
              <div class="cardDesc">只保留核心三要素：数据集 + 标注类型 + 数据标准；预标注模型按类型/模态自动匹配。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
              <span class="badge">数据集：${state.taskDraft.dataset}</span>
              <span class="badge">标注：${state.taskDraft.anno?.annotationType || '—'}</span>
              <span class="badge">标准：${state.taskDraft.spec?.name || '—'} ${state.taskDraft.spec?.version || ''}</span>
            </div>
          </div>
          <div style="margin-top:10px;">${lifecycleHTML(state.flow)}</div>
          <div class="kv">
            <div class="k">输入类型</div><div class="v">${typesText}</div>
            <div class="k">预标注</div><div class="v">${state.taskDraft.anno?.prelabelEnabled ? `<span class="badge warn">开启</span> <span class="badge">${escapeHTML(state.taskDraft.anno?.prelabelModel || '')}</span>` : '<span class="badge">关闭</span>'}</div>
          </div>
        </div>
      `;

  const core = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">1) 数据集（必选）</div>
              <div class="cardDesc">任务只归属到数据集；数据源仅用于地址引用（不引入分组语义）。</div>
            </div>
            <span class="badge">核心三要素</span>
          </div>
          <div class="split">
            <div>
              <div style="margin-top:10px; display:grid; gap:10px;">
                <div class="field" style="margin:0;">
                  <label>数据集</label>
                  <select id="cfgDataset">
                    <option ${state.taskDraft.dataset === '安全帽图片库 v1' ? 'selected' : ''}>安全帽图片库 v1</option>
                    <option ${state.taskDraft.dataset === '结构图纸数据集 v1' ? 'selected' : ''}>结构图纸数据集 v1</option>
                    <option ${state.taskDraft.dataset === 'BIM模型数据集 v1' ? 'selected' : ''}>BIM模型数据集 v1</option>
                  </select>
                </div>
                <div class="field" style="margin:0;">
                  <label>数据源（地址引用）</label>
                  <select id="cfgDataSource" style="display:none;">
                    ${PLATFORM_DATA_SOURCES.filter(x => x.dataset === state.taskDraft.dataset).map(x => `<option value="${x.id}" ${(state.taskDraft.dataSource && state.taskDraft.dataSource.id === x.id) ? 'selected' : ''}>${x.name}</option>`).join('')}
                  </select>
                  <div style="display:flex; gap:8px; align-items:center;">
                    <input id="cfgDataSourceName" value="${state.taskDraft.dataSource?.name || ''}" placeholder="未选择" disabled />
                    <button class="miniBtn" id="btnPickDataSource" type="button">从列表选择</button>
                  </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <button class="miniBtn" id="btnDsDetail" type="button" ${state.taskDraft.dataSource?.id ? '' : 'disabled'}>查看平台详情</button>
                  <button class="miniBtn" id="btnDsSample" type="button" ${state.taskDraft.dataSource?.id ? '' : 'disabled'}>测试连接</button>
                  <span class="badge">仅存储地址配置</span>
                </div>
              </div>
              <div style="margin-top:12px;" class="kv">
                <div class="k">说明</div><div class="v"><span class="badge">权限与进度按数据集统计</span></div>
              </div>
            </div>
          </div>
        </div>
      `;

  if (!state.taskDraft.production) state.taskDraft.production = {};
  if (!Array.isArray(state.taskDraft.production.queueAssignments)) state.taskDraft.production.queueAssignments = [];
  const prod = state.taskDraft.production;
  prod.annotators = Array.isArray(prod.annotators) ? prod.annotators : parseUsers(prod.annotators);
  prod.reviewers1 = Array.isArray(prod.reviewers1) ? prod.reviewers1 : parseUsers(prod.reviewers1);
  prod.reviewers2 = Array.isArray(prod.reviewers2) ? prod.reviewers2 : parseUsers(prod.reviewers2);
  prod.qcs = Array.isArray(prod.qcs) ? prod.qcs : parseUsers(prod.qcs);
  if (!prod.reviewLevel) {
    prod.reviewLevel = (prod.reviewers2 && prod.reviewers2.length) ? '一审+二审' : '仅一审';
  }
  if ((!prod.qcs || !prod.qcs.length) && (prod.reviewers2 || []).length) {
    const q = [];
    const r2 = [];
    (prod.reviewers2 || []).forEach(n => {
      const u = (state.users || []).find(x => x.name === n);
      const role = String(u?.role || '');
      if (role === 'qc' || String(n).includes('质检') || String(n).toUpperCase().includes('QC')) q.push(n);
      else r2.push(n);
    });
    if (q.length) {
      prod.qcs = q;
      prod.reviewers2 = r2;
    }
  }
  const qplans = state.taskDraft.production.queueAssignments;
  const inputType = normalizeInputType(state.taskDraft.inputType);
  const planRows = (qplans || []).slice().slice(0, 12).map((p, idx) => {
    const pr = computeRangeProgress(p.start, p.end);
    const stText = `${p.status || '—'}（${pr.pct}%）`;
    return `
          <tr data-plan-idx="${idx}">
            <td>${escapeHTML(p.assignee || '')}</td>
            <td>${escapeHTML(`${p.start}-${p.end}`)}</td>
            <td>${escapeHTML(p.deadline || '—')}</td>
            <td><span class="badge ${p.status === '进行中' ? 'success' : p.status === '待开始' ? 'warn' : ''}">${escapeHTML(stText)}</span> <span class="badge">${formatNum(pr.done)}/${formatNum(pr.total)}</span></td>
            <td>
              <button class="miniBtn" data-act="progress" data-idx="${idx}" type="button">详情</button>
              <button class="miniBtn" data-act="adjust" data-idx="${idx}" type="button">调整分配</button>
            </td>
          </tr>
        `;
  }).join('') || `<tr><td colspan="5" class="muted">暂无分发（可点“自动分发”生成）</td></tr>`;

  const membersCard = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">项目成员</div>
              <div class="cardDesc">请从系统用户库中勾选参与本任务的人员（角色权限已在系统设置中定义）。</div>
            </div>
          </div>
          <div class="split">
            <div>
              <div class="field" style="margin:0;">
                <label>标注员</label>
                <div class="inlinePick">
                  <input id="cfgAnnotatorsText" value="${escapeHTML(joinUsers(prod.annotators || []))}" disabled />
                  <button class="miniBtn" id="btnPickAnnotators" type="button">选择</button>
                </div>
              </div>
            </div>
            <div>
              <div class="field" style="margin:0;">
                <label>质检员</label>
                <div class="inlinePick">
                  <input id="cfgQcsText" value="${escapeHTML(joinUsers(prod.qcs || []))}" disabled />
                  <button class="miniBtn" id="btnPickQcs" type="button">选择</button>
                </div>
              </div>
            </div>
          </div>
          <div class="split" style="margin-top:10px;">
            <div>
              <div class="field" style="margin:0;">
                <label>审核层级</label>
                <select id="cfgReviewLevel">
                  <option value="one" ${String(prod.reviewLevel || '') === '仅一审' ? 'selected' : ''}>仅一审</option>
                  <option value="two" ${String(prod.reviewLevel || '') === '一审+二审' ? 'selected' : ''}>一审+二审</option>
                </select>
              </div>
            </div>
            <div>
              <div class="field" style="margin:0;">
                <label>一审审核员</label>
                <div class="inlinePick">
                  <input id="cfgRev1Text" value="${escapeHTML(joinUsers(prod.reviewers1 || []))}" disabled />
                  <button class="miniBtn" id="btnPickRev1" type="button">选择</button>
                </div>
              </div>
            </div>
          </div>
          ${String(prod.reviewLevel || '') === '一审+二审' ? `
            <div class="split" style="margin-top:10px;">
              <div>
                <div class="field" style="margin:0;">
                  <label>二审审核员</label>
                  <div class="inlinePick">
                    <input id="cfgRev2Text" value="${escapeHTML(joinUsers(prod.reviewers2 || []))}" disabled />
                    <button class="miniBtn" id="btnPickRev2" type="button">选择</button>
                  </div>
                </div>
              </div>
              <div></div>
            </div>
          ` : ''}
        </div>
      `;

  const distributeCard = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">数据分发</div>
              <div class="cardDesc">将数据样本按队列分配给选定的标注员；支持自动平均分配与手动调整。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
               <button class="btn btnSecondary" id="btnCfgAutoSplit" type="button">自动分发</button>
               <button class="btn btnGhost" id="btnCfgRemind" type="button">发送提醒</button>
               <button class="btn btnPrimary" id="btnCfgAssign" type="button">手动分配工具</button>
            </div>
          </div>
          <div style="margin-top:10px;">
            <table class="table" id="cfgPlanTable">
              <thead><tr><th>成员</th><th>分配范围</th><th>截止</th><th>状态</th><th style="width:140px;">操作</th></tr></thead>
              <tbody>${planRows}</tbody>
            </table>
          </div>
        </div>
      `;

  const spec = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">3) 数据标准（必选）</div>
              <div class="cardDesc">规范版本管理 + LabelStudio 模板关联；规范要点可生成质检与验收规则（格式/精度/一致性）。</div>
            </div>
            <span class="badge primary">${state.taskDraft.spec.name} · ${state.taskDraft.spec.version}</span>
          </div>
          <div class="split">
            <div>
              <div style="display:grid; gap:10px;">
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <button class="miniBtn" id="btnPickStandard" type="button">从列表选择标准</button>
                  <span class="badge">只引用平台标准</span>
                </div>
                <div class="field" style="margin:0;">
                  <label>标准库</label>
                  <select id="specLib">
                    <option ${state.taskDraft.spec.lib === '住建多模态规范库' ? 'selected' : ''}>住建多模态规范库</option>
                    <option>通用OCR规范库</option>
                    <option>点云标注精度规范库</option>
                    <option>大模型SFT/RLHF规范库</option>
                  </select>
                </div>
                <div class="field" style="margin:0;">
                  <label>标准名称</label>
                  <select id="specName">
                    <option ${state.taskDraft.spec.name === '图纸构件标注规范' ? 'selected' : ''}>图纸构件标注规范</option>
                    <option>施工安全隐患标注规范</option>
                    <option>BIM碰撞点标注规范</option>
                    <option>OCR字段与格式规范</option>
                    <option>点云连续帧标注规范</option>
                    <option>大模型SFT指令-回复规范</option>
                    <option>RLHF偏好/评分规范</option>
                  </select>
                </div>
                <div class="row">
                  <div class="field" style="margin:0;">
                    <label>版本</label>
                    <select id="specVersion">
                      <option ${state.taskDraft.spec.version === 'v1.2' ? 'selected' : ''}>v1.2</option>
                      <option ${state.taskDraft.spec.version === 'v1.1' ? 'selected' : ''}>v1.1</option>
                      <option ${state.taskDraft.spec.version === 'v1.0' ? 'selected' : ''}>v1.0</option>
                    </select>
                  </div>
                  <div class="field" style="margin:0;">
                    <label>关联 LabelStudio 模板</label>
                    <select id="specTemplate">
                      <option ${state.taskDraft.spec.template === 'LabelStudio-结构构件模板' ? 'selected' : ''}>LabelStudio-结构构件模板</option>
                      <option>LabelStudio-安全隐患模板</option>
                      <option>LabelStudio-BIM碰撞模板</option>
                      <option>LabelStudio-SFT/RLHF模板</option>
                      <option>LabelStudio-音频转写模板</option>
                      <option>LabelStudio-点云/3D模板</option>
                    </select>
                  </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <button class="miniBtn" id="btnSpecPreview" type="button">模板预览</button>
                  <button class="miniBtn" id="btnSpecImpact" type="button">变更影响</button>
                  <span class="badge">平台标准主库（只读）</span>
                </div>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">规范要点（示例）</div>
              <div style="margin-top:12px;" class="kv">
                <div class="k">OCR</div><div class="v"><span class="badge">字段命名一致</span> <span class="badge">坐标闭合</span></div>
                <div class="k">点云</div><div class="v"><span class="badge">精度≤5cm</span> <span class="badge">连续帧一致</span></div>
                <div class="k">大模型</div><div class="v"><span class="badge">JSONL</span> <span class="badge">指令/回复/评分</span></div>
              </div>
              <div style="margin-top:12px;">
                <table class="table">
                  <thead><tr><th>质检项</th><th>标准</th><th>阶段</th></tr></thead>
                  <tbody>
                    <tr><td>格式/字段</td><td class="mono">完整率≥98%</td><td><span class="badge">AI质检</span></td></tr>
                    <tr><td>一致性</td><td class="mono">一致率≥95%</td><td><span class="badge">多人仲裁</span></td></tr>
                    <tr><td>埋雷准确率</td><td class="mono">≥90%</td><td><span class="badge">埋雷校验</span></td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      `;

  const annoStrategy = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">2) 标注类型（必选）</div>
              <div class="cardDesc">选择标注类型；预标注模型随标注类型/输入模态自动匹配（无需手动选择）。</div>
            </div>
            <span class="badge primary">${state.taskDraft.anno.annotationType}</span>
          </div>
          <div class="split">
            <div>
              <div style="display:grid; gap:10px;">
                <div class="field" style="margin:0;">
                  <label>预标注开关</label>
                  <select id="prelabelOn">
                    <option value="off" ${!state.taskDraft.anno.prelabelEnabled ? 'selected' : ''}>关闭</option>
                    <option value="on" ${state.taskDraft.anno.prelabelEnabled ? 'selected' : ''}>开启</option>
                  </select>
                </div>
                <div class="field" style="margin:0;">
                  <label>标注类型</label>
                  <select id="annoType">
                    <option ${state.taskDraft.anno.annotationType === '分类' ? 'selected' : ''}>分类</option>
                    <option ${state.taskDraft.anno.annotationType === '检测/框选' ? 'selected' : ''}>检测/框选</option>
                    <option ${state.taskDraft.anno.annotationType === '分割' ? 'selected' : ''}>分割</option>
                  </select>
                </div>
                <div class="field" style="margin:0;">
                  <label>预标注模型（自动）</label>
                  <input id="prelabelModel" value="${escapeHTML(state.taskDraft.anno.prelabelEnabled ? (state.taskDraft.anno.prelabelModel || '') : '')}" disabled />
                </div>
                <div class="field" style="margin:0;">
                  <label>一键确认阈值（%）</label>
                  <input id="labelThreshold" value="${Math.round(state.taskDraft.label.confidenceThreshold * 100)}" />
                </div>
              </div>
              <div style="margin-top:12px;" class="kv">
                <div class="k">工作台模式</div><div class="v">${state.taskDraft.anno.prelabelEnabled ? '<span class="badge warn">审核-修改工作台</span>' : '<span class="badge">标注执行工作台</span>'} <span class="badge">输入：${typeLabel(state.taskDraft.inputType)}</span></div>
              </div>
            </div>
            <div>
              <div class="cardTitle" style="font-size:14px;">策略说明</div>
              <div class="cardDesc">开启预标注后：队列会出现“待审核/低置信度”状态；标注人员以审核确认、改类、驳回为主。</div>
              <div style="margin-top:12px;" class="kv">
                <div class="k">回流</div><div class="v"><span class="badge">驳回→返工队列</span> <span class="badge">仲裁→标准答案</span></div>
                <div class="k">质检</div><div class="v"><span class="badge">抽检</span> <span class="badge">埋雷</span> <span class="badge">N轮验收</span></div>
              </div>
            </div>
          </div>
        </div>
      `;

  const qcRulesCard = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">质检规则配置</div>
              <div class="cardDesc">设定自动化抽检比例与人工质检通过阈值；关联标准中的验收口径。</div>
            </div>
            <span class="badge primary">规则驱动</span>
          </div>
          <div class="split">
            <div>
              <div class="field" style="margin:0;">
                <label>抽检比例（%）</label>
                <input id="cfgSampleRate" value="${Math.round((state.taskDraft.production.sampleRate || 0.3) * 100)}" />
                <div class="muted" style="font-size:12px; margin-top:4px;">系统将按此比例从标注完成队列中随机抽取样本进入质检队列。</div>
              </div>
            </div>
            <div>
              <div class="field" style="margin:0;">
                <label>准确率阈值（%） - 达标基线</label>
                <input id="cfgQcPassRate" value="${Math.round((state.taskDraft.production.qcPassRate || 0.95) * 100)}" />
                <div class="muted" style="font-size:12px; margin-top:4px;">质检员判定错误率低于此阈值时，批次将被驳回（触发返工）。</div>
              </div>
            </div>
          </div>
          <div style="margin-top:12px;" class="kv">
            <div class="k">验收口径</div><div class="v"><span class="badge">关联核心配置中的数据标准</span></div>
            <div class="k">错误类型</div><div class="v"><span class="badge">漏标 (Critical)</span> <span class="badge">错标 (Major)</span> <span class="badge">精度误差 (Minor)</span></div>
          </div>
        </div>
      `;

  const reviewRulesCard = `
        <div class="card">
          <div class="cardHead">
            <div>
              <div class="cardTitle">审核规则配置</div>
              <div class="cardDesc">配置审核层级与最终交付的通过率要求；满足条件后才可发布版本。</div>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
               <button class="btn btnSecondary" id="btnCfgValidate" type="button">发布前校验</button>
               <button class="btn btnPrimary" id="btnCfgPublish" type="button">发布任务</button>
            </div>
          </div>
          <div class="split">
            <div>
              <div class="field" style="margin:0;">
                <label>审核层级</label>
                <select id="cfgReviewRulesLevel" disabled>
                   <option value="one" ${String(prod.reviewLevel || '') === '仅一审' ? 'selected' : ''}>仅一审</option>
                   <option value="two" ${String(prod.reviewLevel || '') === '一审+二审' ? 'selected' : ''}>一审+二审</option>
                </select>
                <div class="muted" style="font-size:12px; margin-top:4px;">（请在“任务分配”步骤中配置层级）</div>
              </div>
            </div>
             <div>
              <div class="field" style="margin:0;">
                <label>审核通过率阈值（%） - 发布基线</label>
                <input id="cfgReviewPassRate" value="${Math.round((state.taskDraft.production.reviewPassRate || 0.9) * 100)}" />
                <div class="muted" style="font-size:12px; margin-top:4px;">审核阶段最终通过率达到此标准才允许冻结并发布版本。</div>
              </div>
            </div>
          </div>
          <div style="margin-top:12px;" class="kv">
             <div class="k">关联流程</div><div class="v"><span class="badge">质检通过 → 一审 → 二审（可选） → 发布</span></div>
             <div class="k">阻断策略</div><div class="v"><span class="badge warn">低于阈值禁止发布</span> <span class="badge warn">存在未解决仲裁禁止发布</span></div>
          </div>
        </div>
      `;

  const body = (step === 'scene_data')
    ? (core + annoStrategy + spec)
    : (step === 'assignments')
      ? (membersCard + distributeCard)
      : (step === 'qc_rules')
        ? qcRulesCard
        : reviewRulesCard;

  return `<div class="pageGrid">${head}${body}</div>`;
}

function wireConfigPage() {
  const d = $('#cfgDataset');
  if (d) {
    d.addEventListener('change', () => {
      state.taskDraft.dataset = d.value;
      $('#brandDatasetName').textContent = d.value;
      $('#brandDatasetName').setAttribute('title', d.value);
      state.taskDraft.inputType = inferInputTypeFromDataset(d.value);
      const t0 = activeTask();
      if (t0) {
        t0.inputType = normalizeInputType(state.taskDraft.inputType);
        t0.module = moduleFromInputType(t0.inputType);
        state.module = t0.module;
      }
      syncPrelabelAuto();
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    });
  }

  const dsSel = $('#cfgDataSource');
  const dsName = $('#cfgDataSourceName');
  const dsDetail = $('#btnDsDetail');
  const dsSample = $('#btnDsSample');
  const dsPick = $('#btnPickDataSource');

  function syncDataSourceFromSelect() {
    if (!dsSel) return;
    const ds = getDataSourceById(dsSel.value);
    if (!ds) return;
    state.taskDraft.dataset = ds.dataset;
    state.taskDraft.dataSource = { id: ds.id, name: ds.name };
    if (dsName) dsName.value = ds.name;
    syncIngestFromDataSource();
  }

  if (dsSel) {
    dsSel.addEventListener('change', () => {
      syncDataSourceFromSelect();
      setDirty(true);
      renderCenterFlow();
      renderRightFlow();
    });
  }

  if (dsPick) dsPick.addEventListener('click', () => openDataSourcePickerModal());

  if (dsDetail) dsDetail.addEventListener('click', () => {
    const id = state.taskDraft.dataSource?.id || (dsSel ? dsSel.value : '');
    openDataSourceDetailModal(id);
  });
  if (dsSample) dsSample.addEventListener('click', () => {
    const id = state.taskDraft.dataSource?.id || (dsSel ? dsSel.value : '');
    openDataSourceSampleModal(id);
  });

  syncDataSourceFromSelect();

  const annoType = $('#annoType');
  if (annoType) annoType.addEventListener('change', () => {
    if (!state.taskDraft.anno) state.taskDraft.anno = { annotationType: annoType.value, prelabelEnabled: false, prelabelModel: '' };
    state.taskDraft.anno.annotationType = annoType.value;

    syncPrelabelAuto();

    const t = activeTask();
    if (t) {
      t.annotationType = annoType.value;
      if (!t.draft) t.draft = JSON.parse(JSON.stringify(state.taskDraft));
      if (!t.draft.anno) t.draft.anno = JSON.parse(JSON.stringify(state.taskDraft.anno));
      t.draft.anno.annotationType = annoType.value;
      t.workMode = (state.taskDraft.anno && state.taskDraft.anno.prelabelEnabled) ? 'review_prelabel' : 'execute';
      const input = normalizeInputType(t.inputType || t.draft.inputType || state.taskDraft.inputType);
      t.inputType = input;
      t.module = moduleFromInputType(input);
      state.module = t.module;
    }

    setDirty(true);
    renderCenterFlow();
    renderRightFlow();

    if (state.flow === 'annotate') {
      try { applyTaskTypeTooling(); } catch { }
      try { renderLeftFlow(); } catch { }
      try { renderCenterFlow(); } catch { }
      try { renderPanel(); } catch { }
    }
  });

  const preOn = $('#prelabelOn');
  if (preOn) preOn.addEventListener('change', () => {
    if (!state.taskDraft.anno) state.taskDraft.anno = { annotationType: '分类', prelabelEnabled: false, prelabelModel: '' };
    state.taskDraft.anno.prelabelEnabled = preOn.value === 'on';
    syncPrelabelAuto();

    const t = activeTask();
    if (t) {
      t.workMode = (state.taskDraft.anno && state.taskDraft.anno.prelabelEnabled) ? 'review_prelabel' : 'execute';
      if (!t.draft) t.draft = JSON.parse(JSON.stringify(state.taskDraft));
      t.draft.anno = JSON.parse(JSON.stringify(state.taskDraft.anno));
      t.draft.prelabel = JSON.parse(JSON.stringify(state.taskDraft.prelabel || {}));
    }
    setDirty(true);
    renderCenterFlow();
    renderRightFlow();
  });

  const pub = $('#btnPublish');
  if (pub) pub.addEventListener('click', () => publishTaskDraft());

  const btnCfgValidate = $('#btnCfgValidate');
  if (btnCfgValidate) btnCfgValidate.addEventListener('click', () => openPublishValidationModal());
  const btnCfgPublish = $('#btnCfgPublish');
  if (btnCfgPublish) btnCfgPublish.addEventListener('click', () => publishTaskDraft());
  const btnGoAI = $('#btnGoAI');
  if (btnGoAI) btnGoAI.addEventListener('click', () => { state.taskDraft.step = 'pre'; setFlow('ai'); });

  const btnPickAnnotators = $('#btnPickAnnotators');
  if (btnPickAnnotators) btnPickAnnotators.addEventListener('click', () => {
    if (!state.taskDraft.production) state.taskDraft.production = {};
    const cur = Array.isArray(state.taskDraft.production.annotators) ? state.taskDraft.production.annotators : parseUsers(state.taskDraft.production.annotators);
    openRoleUserPickerModal({
      title: '选择标注员',
      role: 'annotator',
      selected: cur,
      onSave: (arr) => {
        state.taskDraft.production.annotators = arr;
        setDirty(true);
        renderCenterFlow();
        renderRightFlow();
      }
    });
  });

  const btnPickQcs = $('#btnPickQcs');
  if (btnPickQcs) btnPickQcs.addEventListener('click', () => {
    if (!state.taskDraft.production) state.taskDraft.production = {};
    const cur = Array.isArray(state.taskDraft.production.qcs) ? state.taskDraft.production.qcs : parseUsers(state.taskDraft.production.qcs);
    openRoleUserPickerModal({
      title: '选择质检员',
      role: 'qc',
      selected: cur,
      onSave: (arr) => {
        state.taskDraft.production.qcs = arr;
        setDirty(true);
        renderCenterFlow();
        renderRightFlow();
      }
    });
  });

  const btnPickRev1 = $('#btnPickRev1');
  if (btnPickRev1) btnPickRev1.addEventListener('click', () => {
    if (!state.taskDraft.production) state.taskDraft.production = {};
    const cur = Array.isArray(state.taskDraft.production.reviewers1) ? state.taskDraft.production.reviewers1 : parseUsers(state.taskDraft.production.reviewers1);
    openRoleUserPickerModal({
      title: '选择一审审核员',
      role: 'reviewer',
      selected: cur,
      onSave: (arr) => {
        state.taskDraft.production.reviewers1 = arr;
        setDirty(true);
        renderCenterFlow();
        renderRightFlow();
      }
    });
  });

  const btnPickRev2 = $('#btnPickRev2');
  if (btnPickRev2) btnPickRev2.addEventListener('click', () => {
    if (!state.taskDraft.production) state.taskDraft.production = {};
    const cur = Array.isArray(state.taskDraft.production.reviewers2) ? state.taskDraft.production.reviewers2 : parseUsers(state.taskDraft.production.reviewers2);
    openRoleUserPickerModal({
      title: '选择二审审核员',
      role: 'reviewer',
      selected: cur,
      onSave: (arr) => {
        state.taskDraft.production.reviewers2 = arr;
        setDirty(true);
        renderCenterFlow();
        renderRightFlow();
      }
    });
  });

  const cfgReviewLevel = $('#cfgReviewLevel');
  if (cfgReviewLevel) cfgReviewLevel.addEventListener('change', () => {
    if (!state.taskDraft.production) state.taskDraft.production = {};
    const next = cfgReviewLevel.value === 'two' ? '一审+二审' : '仅一审';
    state.taskDraft.production.reviewLevel = next;
    if (next === '仅一审') {
      state.taskDraft.production.reviewers2 = [];
    }
    setDirty(true);
    renderCenterFlow();
    renderRightFlow();
  });

  const cfgPlanTable = $('#cfgPlanTable');
  if (cfgPlanTable) cfgPlanTable.onclick = (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    const idx = Number(btn.getAttribute('data-idx'));
    if (Number.isNaN(idx)) return;
    if (act === 'progress') return openAssignmentProgressModal(idx);
    if (act === 'adjust') return openAdjustAssignmentModal(idx);
  };

  const btnCfgAssign = $('#btnCfgAssign');
  if (btnCfgAssign) btnCfgAssign.addEventListener('click', () => openQueueAssignModal());

  const btnCfgAutoSplit = $('#btnCfgAutoSplit');
  if (btnCfgAutoSplit) btnCfgAutoSplit.addEventListener('click', () => {
    const t = activeTask();
    if (!t) { toast('error', '无法拆分', '未找到任务'); return; }
    const total = Math.max(1, Number(t?.stats?.total || state.taskDraft.ingest?.items || 0) || 1);
    const assignees = parseUsers(state.taskDraft.production?.annotators);
    if (!assignees.length) { toast('error', '无法拆分', '请先填写处理人员（标注员）'); return; }
    const per = Math.max(1, Math.floor(total / assignees.length));
    const store = dispatchStore();
    state.taskDraft.production.queueAssignments = [];

    const input = normalizeInputType(t?.inputType || t?.draft?.inputType || state.taskDraft.inputType);
    const mod = moduleFromInputType(input);
    const prefix = (mod === 'cad') ? 'CAD' : (mod === 'bim') ? 'BIM' : (mod === 'text') ? 'TXT' : 'IMG';
    const d = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    const dl = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    let start = 1;
    assignees.forEach((a, idx) => {
      const end = (idx === assignees.length - 1) ? total : Math.min(total, start + per - 1);
      for (let i = start; i <= end; i++) {
        const id = `${prefix}-${String(i).padStart(6, '0')}`;
        store[id] = { assignee: a, time: Date.now() };
      }
      state.taskDraft.production.queueAssignments.push({ assignee: a, start, end, deadline: dl, status: '进行中', time: Date.now() });
      start = end + 1;
    });

    pushNotification({ type: 'dispatch', title: '自动拆分派单', desc: `已自动拆分并派单：${assignees.length}人 · 截止 ${dl}`, taskId: t?.id || state.activeTaskId, users: assignees });
    setDirty(true);
    renderCenterFlow();
    renderRightFlow();
    toast('success', '已拆分', `已按队列自动拆分并派单：${assignees.length}人`);
  });

  const btnCfgRemind = $('#btnCfgRemind');
  if (btnCfgRemind) btnCfgRemind.addEventListener('click', () => {
    const t = activeTask();
    const users = Array.from(new Set([
      ...parseUsers(state.taskDraft.production?.annotators),
      ...parseUsers(state.taskDraft.production?.qcs),
      ...parseUsers(state.taskDraft.production?.reviewers1),
      ...parseUsers(state.taskDraft.production?.reviewers2)
    ]));
    pushNotification({ type: 'remind', title: '任务提醒', desc: `请按分配范围推进：${t?.id || ''} ${t?.name || ''}`, taskId: t?.id || state.activeTaskId, users });
    toast('success', '已发送', '已向分配成员发送提醒（原型演示）');
  });

  const specLib = $('#specLib');
  const specName = $('#specName');
  const specVer = $('#specVersion');
  const specTpl = $('#specTemplate');
  const btnPickStandard = $('#btnPickStandard');
  if (specLib) specLib.addEventListener('change', () => { state.taskDraft.spec.lib = specLib.value; setDirty(true); renderRightFlow(); });
  if (specName) specName.addEventListener('change', () => { state.taskDraft.spec.name = specName.value; setDirty(true); renderRightFlow(); });
  if (specVer) specVer.addEventListener('change', () => { state.taskDraft.spec.version = specVer.value; setDirty(true); renderRightFlow(); });
  if (specTpl) specTpl.addEventListener('change', () => { state.taskDraft.spec.template = specTpl.value; setDirty(true); renderRightFlow(); });

  if (btnPickStandard) btnPickStandard.addEventListener('click', () => openStandardPickerModal());

  const btnSpecPreview = $('#btnSpecPreview');
  const btnSpecImpact = $('#btnSpecImpact');
  if (btnSpecPreview) btnSpecPreview.addEventListener('click', () => openStandardTemplateModal());
  if (btnSpecImpact) btnSpecImpact.addEventListener('click', () => openStandardImpactModal());

  const labelThreshold = $('#labelThreshold');
  if (labelThreshold) labelThreshold.addEventListener('input', () => {
    const v = Math.max(50, Math.min(99, Number(labelThreshold.value) || 95));
    state.taskDraft.label.confidenceThreshold = v / 100;
    setDirty(true);
    renderRightFlow();
  });

  const cfgSampleRate = $('#cfgSampleRate');
  if (cfgSampleRate) cfgSampleRate.addEventListener('input', () => {
    let v = Number(cfgSampleRate.value);
    if (Number.isNaN(v) || v < 0) v = 0;
    if (v > 100) v = 100;
    state.taskDraft.production.sampleRate = v / 100;
    setDirty(true);
    renderRightFlow();
  });

  const cfgQcPassRate = $('#cfgQcPassRate');
  if (cfgQcPassRate) cfgQcPassRate.addEventListener('input', () => {
    let v = Number(cfgQcPassRate.value);
    if (Number.isNaN(v) || v < 0) v = 0;
    if (v > 100) v = 100;
    state.taskDraft.production.qcPassRate = v / 100;
    setDirty(true);
    renderRightFlow();
  });

  const cfgReviewPassRate = $('#cfgReviewPassRate');
  if (cfgReviewPassRate) cfgReviewPassRate.addEventListener('input', () => {
    let v = Number(cfgReviewPassRate.value);
    if (Number.isNaN(v) || v < 0) v = 0;
    if (v > 100) v = 100;
    state.taskDraft.production.reviewPassRate = v / 100;
    setDirty(true);
    renderRightFlow();
  });
}

function openStandardRulesModal() {
  const tpl = state._activeTpl?.tpl;
  const rules = state._activeTpl?.rules || [];
  const acc = state._activeTpl?.acceptance || null;
  const std = state._activeTpl?.std;
  const ver = state._activeTpl?.ver;
  if (!tpl || !std || !ver) {
    toast('error', '无法打开', '未找到标准模板（原型演示）');
    return;
  }
  const body = `
        <div class="kv">
          <div class="k">standard_id</div><div class="v"><span class="mono">${std.id}</span></div>
          <div class="k">标准</div><div class="v">${std.name} · <span class="badge primary">${ver.version}</span></div>
          <div class="k">模板</div><div class="v">${ver.template}</div>
          <div class="k">规则条款</div><div class="v">${rules.length ? rules.map(r => `<span class="badge ${r.level === 'must' ? 'danger' : r.level === 'should' ? 'warn' : ''}">${r.title}</span>`).join(' ') : '—'}</div>
          <div class="k">验收口径</div><div class="v">${acc ? `<span class="badge">precision ${acc.precision || '-'}</span> <span class="badge">completeness ${acc.completeness || '-'}</span> <span class="badge">consistency ${acc.consistency || '-'}</span>` : '—'}</div>
        </div>
        <div style="margin-top:12px;">${platformJsonBlock(tpl)}</div>
      `;
  openPlatformModal({ title: '规范条款/验收口径（只读）', desc: '基于平台标准模板的规则与验收口径，支持追溯', bodyHTML: body });
}

