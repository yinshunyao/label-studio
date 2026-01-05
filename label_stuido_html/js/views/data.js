// Data Asset Management Module - Optimized for Organization-level Management
// Supports: Data Sources, Data Standards, Datasets with Group Management & Quality Control

// ==================== STATE INITIALIZATION ====================
function ensureDataAssetState() {
  if (!state.dataAssetStore) {
    state.dataAssetStore = {
      // Tab states
      sourceTab: 'sources',
      standardTab: 'standards',
      datasetTab: 'datasets',

      // Filter states
      selectedSourceStatus: null,
      selectedGroup: null,
      selectedStandardStatus: null,
      selectedCategory: null,
      selectedDatasetGroup: null,
      selectedQuality: null,
      selectedProject: null,

      // Mock Data - Data Sources
      dataSources: [
        { id: 'ds_001', name: 'BIM商业楼图纸库', protocol: 'CAD', status: 'connected', group: 'BIM类数据集', url: 'cad://server/bim', enabled: true },
        { id: 'ds_002', name: '施工安全图像库', protocol: '图像', status: 'disconnected', group: '施工安全类', url: 'img://server/safety', enabled: true },
        { id: 'ds_003', name: '结构件参数库', protocol: '结构化文本', status: 'connected', group: '通用类', url: 'db://server/params', enabled: true },
        { id: 'ds_004', name: 'CAD结构图纸库', protocol: 'CAD', status: 'connected', group: 'BIM类数据集', url: 'cad://server/structure', enabled: false }
      ],

      // Mock Data - Data Standards
      dataStandards: [
        { id: 'std_001', name: 'BIM构件分类标准', category: '业务类', version: 'v1.2', datasets: 5, status: 'active', updatedAt: '2024-01-15' },
        { id: 'std_002', name: '施工安全标签标准', category: '业务类', version: 'v2.0', datasets: 3, status: 'active', updatedAt: '2024-02-20' },
        { id: 'std_003', name: '数据格式规范标准', category: '技术类', version: 'v1.0', datasets: 8, status: 'active', updatedAt: '2023-12-10' },
        { id: 'std_004', name: '质量评估标准草案', category: '业务类', version: 'v0.9', datasets: 0, status: 'draft', updatedAt: '2024-03-01' }
      ],

      // Mock Data - Datasets
      datasets: [
        { id: 'dataset_001', name: 'BIM商业楼构件v1', group: 'BIM类数据集', quality: 96, projects: ['项目A', '项目C'], standard: 'BIM构件分类标准', size: 15000 },
        { id: 'dataset_002', name: '施工安全隐患v2', group: '施工安全类', quality: 93, projects: ['项目B'], standard: '施工安全标签标准', size: 8500 },
        { id: 'dataset_003', name: '结构件参数v1', group: '通用类', quality: 89, projects: [], standard: '数据格式规范标准', size: 12000 },
        { id: 'dataset_004', name: 'CAD结构图v3', group: 'BIM类数据集', quality: 78, projects: ['项目A'], standard: 'BIM构件分类标准', size: 6000 }
      ],

      // Mock Data - Groups
      groups: [
        { id: 'group_001', name: 'BIM类数据集', sources: 2, datasets: 2, members: 8 },
        { id: 'group_002', name: '施工安全类', sources: 1, datasets: 1, members: 5 },
        { id: 'group_003', name: '通用类', sources: 1, datasets: 1, members: 3 }
      ]
    };
  }
}

// ==================== MAIN BUILD FUNCTION ====================
function buildDataHTML() {
  ensureDataAssetState();
  const tab = state.dataAssetTab || 'sources';

  let content = '';
  if (tab === 'sources') content = buildDataSourcesTab();
  else if (tab === 'standards') content = buildDataStandardsTab();
  else if (tab === 'datasets') content = buildDatasetsTab();

  return `
    <div class="dataAssetContainer" style="padding: 24px; height: 100%; overflow-y: auto; background: #F8FAFC;">
      ${content}
    </div>
  `;
}

// ==================== TAB 1: DATA SOURCES ====================
function buildDataSourcesTab() {
  const store = state.dataAssetStore;
  const role = state.currentUser?.role || 'annotator';
  const isOrgAdmin = role === 'admin' || role === 'qc';

  let sources = store.dataSources;

  // Filter by status
  if (store.selectedSourceStatus === 'enabled') sources = sources.filter(s => s.enabled);
  else if (store.selectedSourceStatus === 'disabled') sources = sources.filter(s => !s.enabled);

  // Filter by selected group
  if (store.selectedGroup) {
    sources = sources.filter(s => s.group === store.selectedGroup);
  }

  const rows = sources.map(s => `
    <tr>
      <td><input type="checkbox" ${!isOrgAdmin ? 'disabled' : ''} /></td>
      <td>
        <div style="font-weight:600;color:#1E293B;margin-bottom:2px;">${s.name}</div>
        <div style="font-size:12px;color:#94A3B8;font-family:monospace;">${s.url}</div>
      </td>
      <td><span class="badge" style="background:#F1F5F9;color:#64748B;padding:4px 10px;border-radius:6px;font-size:12px;">${s.protocol}</span></td>
      <td>
        <span class="statusTag ${s.status === 'connected' ? 'active' : 'inactive'}" style="display:inline-flex;align-items:center;gap:6px;">
          <span style="width:6px;height:6px;border-radius:50%;background:${s.status === 'connected' ? '#27AE60' : '#E53E3E'};"></span>
          ${s.status === 'connected' ? '已连接' : '未连接'}
        </span>
      </td>
      <td><span class="badge primary" style="padding:4px 10px;border-radius:6px;font-size:12px;">${s.group}</span></td>
      <td>
        <div style="display:flex;gap:12px;align-items:center;">
          <button class="btnLink" onclick="alert('查看数据源详情：${s.name}')">详情</button>
          <button class="btnLink" onclick="testDataSourceConnection('${s.id}')">测试连接</button>
          <button class="btnLink" ${!isOrgAdmin ? 'disabled style="color:#CBD5E1;cursor:not-allowed;" title="无组织级数据源管理权限"' : ''} onclick="alert('生成数据集：${s.name}')">生成数据集</button>
        </div>
      </td>
    </tr>
  `).join('');

  // Build filter area
  const groups = store.groups;
  const filterArea = `
    <div style="background:#F8FAFC;padding:16px 24px;border-bottom:1px solid #E2E8F0;display:flex;align-items:center;gap:16px;">
      <div style="display:flex;align-items:center;gap:12px;flex:1;">
        <span style="font-size:13px;font-weight:600;color:#64748B;white-space:nowrap;">筛选条件：</span>
        
        <!-- Status Filter Dropdown -->
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;color:#64748B;white-space:nowrap;">状态：</label>
          <select onchange="window.applySourceStatusFilter(this.value)" style="padding:6px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:13px;min-width:120px;background:#fff;">
            <option value="" ${!store.selectedSourceStatus ? 'selected' : ''}>全部数据源</option>
            <option value="enabled" ${store.selectedSourceStatus === 'enabled' ? 'selected' : ''}>已启用</option>
            <option value="disabled" ${store.selectedSourceStatus === 'disabled' ? 'selected' : ''}>未启用</option>
          </select>
        </div>
        
        <!-- Group Filter Dropdown -->
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;color:#64748B;white-space:nowrap;">分组筛选：</label>
          <select onchange="window.applyGroupFilter(this.value)" style="padding:6px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:13px;min-width:150px;background:#fff;">
            <option value="">全部分组</option>
            ${groups.map(g => `<option value="${g.name}" ${store.selectedGroup === g.name ? 'selected' : ''}>${g.name} (${g.sources}个数据源)</option>`).join('')}
          </select>
        </div>
      </div>
      
      <!-- Clear Filters Button -->
      ${store.selectedGroup || store.selectedSourceStatus ? `
        <button class="btn btnSecondary" onclick="window.clearDataSourceFilters()" style="padding:6px 16px;height:32px;font-size:13px;">
          <span style="margin-right:4px;">✕</span> 清除筛选
        </button>
      ` : ''}
    </div>
  `;

  // Active filters display
  const activeFilters = [];
  if (store.selectedSourceStatus) {
    const statusMap = { 'enabled': '已启用', 'disabled': '未启用' };
    activeFilters.push(`状态：${statusMap[store.selectedSourceStatus]}`);
  }
  if (store.selectedGroup) {
    activeFilters.push(`分组：${store.selectedGroup}`);
  }

  const activeFiltersDisplay = activeFilters.length > 0 ? `
    <div style="padding:12px 24px;background:#FFF9E6;border-bottom:1px solid #FDE68A;display:flex;align-items:center;gap:12px;">
      <span style="font-size:13px;color:#92400E;">
        <strong>当前筛选：</strong> ${activeFilters.join(' · ')}
      </span>
      <span style="font-size:13px;color:#92400E;">
        （共 ${sources.length} 条结果）
      </span>
    </div>
  ` : '';

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div>
          <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">数据源管理</div>
          <div class="cardDesc" style="font-size:13px;color:#64748B;">管理组织级数据源，支持分组关联与连接校验</div>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           <button class="btn btnSecondary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('测试连接功能')">测试连接</button>
           <button class="btn btnSecondary" ${!isOrgAdmin ? 'disabled' : ''} onclick="openSyncToGroupModal()">同步至分组</button>
           <button class="btn btnPrimary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('批量添加数据源')">批量添加</button>
        </div>
      </div>
      
      <!-- Filter Area -->
      ${filterArea}
      
      <!-- Active Filters Display -->
      ${activeFiltersDisplay}

      <div style="padding:20px 24px;">
        ${sources.length > 0 ? `
          <table class="table">
            <thead>
              <tr>
                <th style="width:40px;"><input type="checkbox" ${!isOrgAdmin ? 'disabled' : ''}/></th>
                <th>数据源名称</th>
                <th>协议/类型</th>
                <th>连接状态</th>
                <th>关联分组</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        ` : `
          <div style="text-align:center;padding:60px 20px;">
            <div style="font-size:48px;margin-bottom:16px;opacity:0.3;">📂</div>
            <div style="font-size:16px;color:#64748B;margin-bottom:8px;">暂无符合条件的数据源</div>
            <div style="font-size:13px;color:#94A3B8;">请调整筛选条件或添加新的数据源</div>
          </div>
        `}
      </div>
    </div>
  `;
}

// ==================== TAB 2: DATA STANDARDS ====================
function buildDataStandardsTab() {
  const store = state.dataAssetStore;
  const role = state.currentUser?.role || 'annotator';
  const isOrgAdmin = role === 'admin' || role === 'qc';

  let standards = store.dataStandards;

  // Filter by status
  if (store.selectedStandardStatus) {
    standards = standards.filter(s => s.status === store.selectedStandardStatus);
  }

  // Filter by selected category
  if (store.selectedCategory) {
    standards = standards.filter(s => s.category === store.selectedCategory);
  }

  const rows = standards.map(s => {
    const statusMap = {
      'draft': { text: '草案', color: '#94A3B8' },
      'active': { text: '已生效', color: '#27AE60' },
      'deprecated': { text: '已废止', color: '#E53E3E' }
    };
    const statusInfo = statusMap[s.status] || statusMap.draft;

    return `
    <tr>
      <td><input type="checkbox" ${!isOrgAdmin ? 'disabled' : ''} /></td>
      <td>
        <div style="font-weight:600;color:#1E293B;margin-bottom:2px;">${s.name}</div>
        <div style="font-size:12px;color:#94A3B8;">更新时间：${s.updatedAt}</div>
      </td>
      <td><span class="badge" style="background:#F1F5F9;color:#64748B;padding:4px 10px;border-radius:6px;font-size:12px;">${s.category}</span></td>
      <td><span style="font-weight:600;color:#2F80ED;">${s.version}</span></td>
      <td><span style="font-weight:600;color:#2F80ED;">${s.datasets}</span> 个</td>
      <td><span class="statusTag" style="color:${statusInfo.color};">${statusInfo.text}</span></td>
      <td>
        <div style="display:flex;gap:12px;align-items:center;">
          <button class="btnLink" onclick="alert('查看标准详情：${s.name}')">详情</button>
          <button class="btnLink" ${!isOrgAdmin ? 'disabled style="color:#CBD5E1;cursor:not-allowed;"' : ''} onclick="alert('关联数据集：${s.name}')">关联数据集</button>
          <button class="btnLink" onclick="alert('校验数据集：${s.name}')">校验</button>
        </div>
      </td>
    </tr>
  `;
  }).join('');

  // Get unique categories
  const categories = [...new Set(store.dataStandards.map(s => s.category))];

  // Build filter area
  const filterArea = `
    <div style="background:#F8FAFC;padding:16px 24px;border-bottom:1px solid #E2E8F0;display:flex;align-items:center;gap:16px;">
      <div style="display:flex;align-items:center;gap:12px;flex:1;">
        <span style="font-size:13px;font-weight:600;color:#64748B;white-space:nowrap;">筛选条件：</span>
        
        <!-- Status Filter Dropdown -->
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;color:#64748B;white-space:nowrap;">状态：</label>
          <select onchange="window.applyStandardStatusFilter(this.value)" style="padding:6px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:13px;min-width:120px;background:#fff;">
            <option value="" ${!store.selectedStandardStatus ? 'selected' : ''}>全部标准</option>
            <option value="draft" ${store.selectedStandardStatus === 'draft' ? 'selected' : ''}>草案</option>
            <option value="active" ${store.selectedStandardStatus === 'active' ? 'selected' : ''}>已生效</option>
            <option value="deprecated" ${store.selectedStandardStatus === 'deprecated' ? 'selected' : ''}>已废止</option>
          </select>
        </div>
        
        <!-- Category Filter Dropdown -->
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;color:#64748B;white-space:nowrap;">标准分类：</label>
          <select onchange="window.applyCategoryFilter(this.value)" style="padding:6px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:13px;min-width:120px;background:#fff;">
            <option value="">全部分类</option>
            ${categories.map(c => `<option value="${c}" ${store.selectedCategory === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
      </div>
      
      <!-- Clear Filters Button -->
      ${store.selectedCategory || store.selectedStandardStatus ? `
        <button class="btn btnSecondary" onclick="window.clearStandardFilters()" style="padding:6px 16px;height:32px;font-size:13px;">
          <span style="margin-right:4px;">✕</span> 清除筛选
        </button>
      ` : ''}
    </div>
  `;

  // Active filters display
  const activeFilters = [];
  if (store.selectedStandardStatus) {
    const statusMap = { 'draft': '草案', 'active': '已生效', 'deprecated': '已废止' };
    activeFilters.push(`状态：${statusMap[store.selectedStandardStatus]}`);
  }
  if (store.selectedCategory) {
    activeFilters.push(`分类：${store.selectedCategory}`);
  }

  const activeFiltersDisplay = activeFilters.length > 0 ? `
    <div style="padding:12px 24px;background:#FFF9E6;border-bottom:1px solid #FDE68A;display:flex;align-items:center;gap:12px;">
      <span style="font-size:13px;color:#92400E;">
        <strong>当前筛选：</strong> ${activeFilters.join(' · ')}
      </span>
      <span style="font-size:13px;color:#92400E;">
        （共 ${standards.length} 条结果）
      </span>
    </div>
  ` : '';

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div>
          <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">数据标准管理</div>
          <div class="cardDesc" style="font-size:13px;color:#64748B;">管理数据标准，支持版本管理与联动校验</div>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           <button class="btn btnSecondary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('版本管理功能')">版本管理</button>
           <button class="btn btnSecondary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('导入/导出标准')">导入/导出</button>
           <button class="btn btnPrimary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('新增标准')">新增标准</button>
        </div>
      </div>
      
      <!-- Filter Area -->
      ${filterArea}
      
      <!-- Active Filters Display -->
      ${activeFiltersDisplay}

      <div style="padding:20px 24px;">
        ${standards.length > 0 ? `
          <table class="table">
            <thead>
              <tr>
                <th style="width:40px;"><input type="checkbox" ${!isOrgAdmin ? 'disabled' : ''}/></th>
                <th>标准名称</th>
                <th>标准分类</th>
                <th>版本</th>
                <th>关联数据集数</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        ` : `
          <div style="text-align:center;padding:60px 20px;">
            <div style="font-size:48px;margin-bottom:16px;opacity:0.3;">📋</div>
            <div style="font-size:16px;color:#64748B;margin-bottom:8px;">暂无符合条件的数据标准</div>
            <div style="font-size:13px;color:#94A3B8;">请调整筛选条件或添加新的数据标准</div>
          </div>
        `}
      </div>
    </div>
  `;
}

// ==================== TAB 3: DATASETS ====================
function buildDatasetsTab() {
  const store = state.dataAssetStore;
  const role = state.currentUser?.role || 'annotator';
  const isOrgAdmin = role === 'admin' || role === 'qc';

  let datasets = store.datasets;

  // Filter by group
  if (store.selectedDatasetGroup) {
    datasets = datasets.filter(d => d.group === store.selectedDatasetGroup);
  }

  // Filter by quality
  if (store.selectedQuality) {
    const [min, max] = store.selectedQuality.split('-').map(Number);
    datasets = datasets.filter(d => d.quality >= min && d.quality <= (max || 100));
  }

  // Filter by project
  if (store.selectedProject) {
    datasets = datasets.filter(d => d.projects.includes(store.selectedProject));
  }

  const rows = datasets.map(d => {
    const qualityColor = d.quality >= 90 ? '#27AE60' : d.quality >= 80 ? '#2F80ED' : '#E53E3E';
    const qualityLabel = d.quality >= 90 ? '优秀' : d.quality >= 80 ? '良好' : '待整改';

    return `
    <tr>
      <td><input type="checkbox" ${!isOrgAdmin ? 'disabled' : ''} /></td>
      <td>
        <div style="font-weight:600;color:#1E293B;margin-bottom:2px;">${d.name}</div>
        <div style="font-size:12px;color:#94A3B8;">数据量：${d.size.toLocaleString()} 条</div>
      </td>
      <td><span class="badge primary" style="padding:4px 10px;border-radius:6px;font-size:12px;">${d.group}</span></td>
      <td>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:20px;font-weight:700;color:${qualityColor};">${d.quality}</span>
          <span style="font-size:12px;color:${qualityColor};">${qualityLabel}</span>
        </div>
      </td>
      <td>
        ${d.projects.length > 0
        ? d.projects.map(p => `<span class="badge" style="background:#F1F5F9;color:#64748B;padding:4px 8px;border-radius:4px;font-size:11px;margin-right:4px;">${p}</span>`).join('')
        : '<span style="color:#94A3B8;font-size:12px;">-</span>'}
      </td>
      <td>
        <div style="display:flex;gap:12px;align-items:center;">
          <button class="btnLink" onclick="viewDatasetDetail('${d.id}')">详情</button>
          <button class="btnLink" onclick="viewQualityReport('${d.id}')">质量报告</button>
          <button class="btnLink" ${!isOrgAdmin ? 'disabled style="color:#CBD5E1;cursor:not-allowed;"' : ''} onclick="assignToProject('${d.id}')">分配项目</button>
        </div>
      </td>
    </tr>
  `;
  }).join('');

  // Build filter area
  const groups = store.groups;
  const projects = ['项目A', '项目B', '项目C'];

  const filterArea = `
    <div style="background:#F8FAFC;padding:16px 24px;border-bottom:1px solid #E2E8F0;display:flex;align-items:center;gap:16px;">
      <div style="display:flex;align-items:center;gap:12px;flex:1;">
        <span style="font-size:13px;font-weight:600;color:#64748B;white-space:nowrap;">筛选条件：</span>
        
        <!-- Group Filter Dropdown -->
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;color:#64748B;white-space:nowrap;">分组筛选：</label>
          <select onchange="window.applyDatasetGroupFilter(this.value)" style="padding:6px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:13px;min-width:130px;background:#fff;">
            <option value="">全部分组</option>
            ${groups.map(g => `<option value="${g.name}" ${store.selectedDatasetGroup === g.name ? 'selected' : ''}>${g.name}</option>`).join('')}
          </select>
        </div>
        
        <!-- Quality Filter Dropdown -->
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;color:#64748B;white-space:nowrap;">质量筛选：</label>
          <select onchange="window.applyQualityFilter(this.value)" style="padding:6px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:13px;min-width:130px;background:#fff;">
            <option value="">全部质量</option>
            <option value="90-100" ${store.selectedQuality === '90-100' ? 'selected' : ''}>优秀（≥90分）</option>
            <option value="80-89" ${store.selectedQuality === '80-89' ? 'selected' : ''}>良好（80-89分）</option>
            <option value="0-79" ${store.selectedQuality === '0-79' ? 'selected' : ''}>待整改（＜80分）</option>
          </select>
        </div>
        
        <!-- Project Filter Dropdown -->
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;color:#64748B;white-space:nowrap;">项目筛选：</label>
          <select onchange="window.applyProjectFilter(this.value)" style="padding:6px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:13px;min-width:120px;background:#fff;">
            <option value="">全部项目</option>
            ${projects.map(p => `<option value="${p}" ${store.selectedProject === p ? 'selected' : ''}>${p}</option>`).join('')}
          </select>
        </div>
      </div>
      
      <!-- Clear Filters Button -->
      ${store.selectedDatasetGroup || store.selectedQuality || store.selectedProject ? `
        <button class="btn btnSecondary" onclick="window.clearDatasetFilters()" style="padding:6px 16px;height:32px;font-size:13px;">
          <span style="margin-right:4px;">✕</span> 清除筛选
        </button>
      ` : ''}
    </div>
  `;

  // Active filters display
  const activeFilters = [];
  if (store.selectedDatasetGroup) {
    activeFilters.push(`分组：${store.selectedDatasetGroup}`);
  }
  if (store.selectedQuality) {
    const qualityMap = { '90-100': '优秀', '80-89': '良好', '0-79': '待整改' };
    activeFilters.push(`质量：${qualityMap[store.selectedQuality]}`);
  }
  if (store.selectedProject) {
    activeFilters.push(`项目：${store.selectedProject}`);
  }

  const activeFiltersDisplay = activeFilters.length > 0 ? `
    <div style="padding:12px 24px;background:#FFF9E6;border-bottom:1px solid #FDE68A;display:flex;align-items:center;gap:12px;">
      <span style="font-size:13px;color:#92400E;">
        <strong>当前筛选：</strong> ${activeFilters.join(' · ')}
      </span>
      <span style="font-size:13px;color:#92400E;">
        （共 ${datasets.length} 条结果）
      </span>
    </div>
  ` : '';

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div>
          <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">数据集管理</div>
          <div class="cardDesc" style="font-size:13px;color:#64748B;">管理数据集，支持分组管理、质量评估与项目分配</div>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           <button class="btn btnSecondary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('质量校验功能')">质量校验</button>
           <button class="btn btnSecondary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('关联数据标准')">关联数据标准</button>
           <button class="btn btnPrimary" ${!isOrgAdmin ? 'disabled' : ''} onclick="alert('新增数据集')">新增数据集</button>
        </div>
      </div>
      
      <!-- Filter Area -->
      ${filterArea}
      
      <!-- Active Filters Display -->
      ${activeFiltersDisplay}

      <div style="padding:20px 24px;">
        ${datasets.length > 0 ? `
          <table class="table">
            <thead>
              <tr>
                <th style="width:40px;"><input type="checkbox" ${!isOrgAdmin ? 'disabled' : ''}/></th>
                <th>数据集名称</th>
                <th>关联分组</th>
                <th>质量评分</th>
                <th>关联项目</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        ` : `
          <div style="text-align:center;padding:60px 20px;">
            <div style="font-size:48px;margin-bottom:16px;opacity:0.3;">📊</div>
            <div style="font-size:16px;color:#64748B;margin-bottom:8px;">暂无符合条件的数据集</div>
            <div style="font-size:13px;color:#94A3B8;">请调整筛选条件或添加新的数据集</div>
          </div>
        `}
      </div>
    </div>
  `;
}

// ==================== WIRING ====================
function wireDataPage() {
  // Event handlers are bound via onclick in HTML
}

// ==================== GLOBAL HELPERS - FILTER FUNCTIONS ====================
window.applySourceStatusFilter = function (status) {
  state.dataAssetStore.selectedSourceStatus = status || null;
  setDirty(true);
  renderCenterFlow();
};

window.applyGroupFilter = function (groupName) {
  state.dataAssetStore.selectedGroup = groupName || null;
  setDirty(true);
  renderCenterFlow();
};

window.clearDataSourceFilters = function () {
  state.dataAssetStore.selectedSourceStatus = null;
  state.dataAssetStore.selectedGroup = null;
  setDirty(true);
  renderCenterFlow();
};

window.applyStandardStatusFilter = function (status) {
  state.dataAssetStore.selectedStandardStatus = status || null;
  setDirty(true);
  renderCenterFlow();
};

window.applyCategoryFilter = function (category) {
  state.dataAssetStore.selectedCategory = category || null;
  setDirty(true);
  renderCenterFlow();
};

window.clearStandardFilters = function () {
  state.dataAssetStore.selectedStandardStatus = null;
  state.dataAssetStore.selectedCategory = null;
  setDirty(true);
  renderCenterFlow();
};

window.applyDatasetGroupFilter = function (group) {
  state.dataAssetStore.selectedDatasetGroup = group || null;
  setDirty(true);
  renderCenterFlow();
};

window.applyQualityFilter = function (quality) {
  state.dataAssetStore.selectedQuality = quality || null;
  setDirty(true);
  renderCenterFlow();
};

window.applyProjectFilter = function (project) {
  state.dataAssetStore.selectedProject = project || null;
  setDirty(true);
  renderCenterFlow();
};

window.clearDatasetFilters = function () {
  state.dataAssetStore.selectedDatasetGroup = null;
  state.dataAssetStore.selectedQuality = null;
  state.dataAssetStore.selectedProject = null;
  setDirty(true);
  renderCenterFlow();
};

// ==================== DATASET DETAIL MODAL ====================
window.viewDatasetDetail = function (datasetId) {
  const dataset = state.dataAssetStore.datasets.find(d => d.id === datasetId);
  if (!dataset) return;

  const modalHTML = `
    <div class="modalOverlay" id="datasetDetailModal" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;animation:fadeIn 0.2s;" onclick="if(event.target===this) closeDatasetDetailModal()">
      <div class="modalContainer" style="background:#fff;border-radius:12px;width:90%;max-width:800px;max-height:90vh;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,0.3);animation:slideUp 0.3s;">
        <div class="modalHeader" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
          <div>
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#1E293B;">数据集详情</h3>
            <p style="margin:4px 0 0;font-size:13px;color:#64748B;">${dataset.name}</p>
          </div>
          <button class="modalClose" onclick="closeDatasetDetailModal()" style="width:32px;height:32px;border-radius:6px;border:none;background:transparent;color:#64748B;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all 0.2s;" onmouseover="this.style.background='#F1F5F9';this.style.color='#1E293B'" onmouseout="this.style.background='transparent';this.style.color='#64748B'">✕</button>
        </div>
        
        <div class="modalBody" style="padding:24px;overflow-y:auto;max-height:calc(90vh - 160px);">
          <div style="margin-bottom:24px;">
            <h4 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;gap:8px;">
              <span style="color:#2F80ED;">📋</span> 基本信息
            </h4>
            <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:16px;">
              <div style="background:#F8FAFC;padding:12px;border-radius:6px;">
                <div style="font-size:12px;color:#64748B;margin-bottom:4px;">数据集ID</div>
                <div style="font-size:14px;font-weight:600;color:#1E293B;font-family:monospace;">${dataset.id}</div>
              </div>
              <div style="background:#F8FAFC;padding:12px;border-radius:6px;">
                <div style="font-size:12px;color:#64748B;margin-bottom:4px;">关联分组</div>
                <div style="font-size:14px;font-weight:600;color:#2F80ED;">${dataset.group}</div>
              </div>
              <div style="background:#F8FAFC;padding:12px;border-radius:6px;">
                <div style="font-size:12px;color:#64748B;margin-bottom:4px;">数据标准</div>
                <div style="font-size:14px;font-weight:600;color:#1E293B;">${dataset.standard}</div>
              </div>
              <div style="background:#F8FAFC;padding:12px;border-radius:6px;">
                <div style="font-size:12px;color:#64748B;margin-bottom:4px;">创建时间</div>
                <div style="font-size:14px;font-weight:600;color:#1E293B;">2024-01-15 10:30</div>
              </div>
            </div>
          </div>

          <div style="margin-bottom:24px;">
            <h4 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;gap:8px;">
              <span style="color:#2F80ED;">📊</span> 数据规模
            </h4>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;">
              <div style="text-align:center;background:#F8FAFC;padding:16px;border-radius:6px;">
                <div style="font-size:24px;font-weight:700;color:#2F80ED;">${dataset.size.toLocaleString()}</div>
                <div style="font-size:12px;color:#64748B;margin-top:4px;">数据总量（条）</div>
              </div>
              <div style="text-align:center;background:#F8FAFC;padding:16px;border-radius:6px;">
                <div style="font-size:24px;font-weight:700;color:#2F80ED;">${(dataset.size * 0.5 / 1024).toFixed(2)}</div>
                <div style="font-size:12px;color:#64748B;margin-top:4px;">存储大小（GB）</div>
              </div>
              <div style="text-align:center;background:#F8FAFC;padding:16px;border-radius:6px;">
                <div style="font-size:24px;font-weight:700;color:#2F80ED;">${(Math.random() * 40 + 60).toFixed(1)}%</div>
                <div style="font-size:12px;color:#64748B;margin-top:4px;">标注进度</div>
              </div>
            </div>
          </div>

          <div style="margin-bottom:24px;">
            <h4 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;gap:8px;">
              <span style="color:#2F80ED;">⭐</span> 质量信息
            </h4>
            <div style="background:#F8FAFC;padding:16px;border-radius:6px;">
              <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;">
                <div style="font-size:48px;font-weight:700;color:${dataset.quality >= 90 ? '#27AE60' : dataset.quality >= 80 ? '#2F80ED' : '#E53E3E'};">${dataset.quality}</div>
                <div>
                  <div style="font-size:16px;font-weight:600;color:#1E293B;">综合评分</div>
                  <div style="font-size:13px;color:${dataset.quality >= 90 ? '#27AE60' : dataset.quality >= 80 ? '#2F80ED' : '#E53E3E'};">
                    ${dataset.quality >= 90 ? '✅ 优秀' : dataset.quality >= 80 ? '⚠️ 良好' : '❌ 待整改'}
                  </div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
                <div>
                  <div style="font-size:12px;color:#64748B;margin-bottom:4px;">完整性</div>
                  <div style="font-size:14px;font-weight:600;color:#1E293B;">${(95 + Math.random() * 5).toFixed(1)}%</div>
                </div>
                <div>
                  <div style="font-size:12px;color:#64748B;margin-bottom:4px;">准确性</div>
                  <div style="font-size:14px;font-weight:600;color:#1E293B;">${(92 + Math.random() * 8).toFixed(1)}%</div>
                </div>
                <div>
                  <div style="font-size:12px;color:#64748B;margin-bottom:4px;">一致性</div>
                  <div style="font-size:14px;font-weight:600;color:#1E293B;">${(90 + Math.random() * 10).toFixed(1)}%</div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h4 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;gap:8px;">
              <span style="color:#2F80ED;">🔗</span> 项目关联
            </h4>
            ${dataset.projects.length > 0 ? `
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                ${dataset.projects.map(p => `
                  <span style="background:#EBF5FF;color:#2F80ED;padding:8px 12px;border-radius:6px;font-size:13px;font-weight:600;">
                    ${p}
                  </span>
                `).join('')}
              </div>
            ` : `
              <div style="text-align:center;padding:20px;background:#F8FAFC;border-radius:6px;color:#94A3B8;">
                暂未分配至任何项目
              </div>
            `}
          </div>
        </div>

        <div class="modalFooter" style="display:flex;justify-content:flex-end;gap:12px;padding:16px 24px;border-top:1px solid #E2E8F0;">
          <button class="btn btnSecondary" onclick="closeDatasetDetailModal()" style="padding:10px 20px;">关闭</button>
          <button class="btn btnPrimary" onclick="closeDatasetDetailModal(); viewQualityReport('${dataset.id}')" style="padding:10px 20px;">查看质量报告</button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHTML);
};

window.closeDatasetDetailModal = function () {
  const modal = document.getElementById('datasetDetailModal');
  if (modal) {
    modal.style.opacity = '0';
    setTimeout(() => modal.remove(), 200);
  }
};

// ==================== QUALITY REPORT MODAL ====================
window.viewQualityReport = function (datasetId) {
  const dataset = state.dataAssetStore.datasets.find(d => d.id === datasetId);
  if (!dataset) return;

  const qualityColor = dataset.quality >= 90 ? '#27AE60' : dataset.quality >= 80 ? '#2F80ED' : '#E53E3E';
  const qualityLevel = dataset.quality >= 90 ? '优秀' : dataset.quality >= 80 ? '良好' : '待整改';
  const qualityIcon = dataset.quality >= 90 ? '✅' : dataset.quality >= 80 ? '⚠️' : '❌';

  const completeness = (95 + Math.random() * 5).toFixed(1);
  const accuracy = (92 + Math.random() * 8).toFixed(1);
  const consistency = (90 + Math.random() * 10).toFixed(1);
  const timeliness = (88 + Math.random() * 12).toFixed(1);

  const modalHTML = `
    <div class="modalOverlay" id="qualityReportModal" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;animation:fadeIn 0.2s;" onclick="if(event.target===this) closeQualityReportModal()">
      <div class="modalContainer" style="background:#fff;border-radius:12px;width:90%;max-width:900px;max-height:90vh;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,0.3);animation:slideUp 0.3s;">
        <div class="modalHeader" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
          <div>
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#1E293B;">质量评估报告</h3>
            <p style="margin:4px 0 0;font-size:13px;color:#64748B;">${dataset.name} · 评估时间：${new Date().toLocaleString()}</p>
          </div>
          <button class="modalClose" onclick="closeQualityReportModal()" style="width:32px;height:32px;border-radius:6px;border:none;background:transparent;color:#64748B;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all 0.2s;" onmouseover="this.style.background='#F1F5F9';this.style.color='#1E293B'" onmouseout="this.style.background='transparent';this.style.color='#64748B'">✕</button>
        </div>
        
        <div class="modalBody" style="padding:24px;overflow-y:auto;max-height:calc(90vh - 160px);">
          <!-- Overall Score -->
          <div style="background:linear-gradient(135deg, ${qualityColor}15 0%, ${qualityColor}05 100%);padding:24px;border-radius:12px;margin-bottom:24px;border:2px solid ${qualityColor}30;">
            <div style="display:flex;align-items:center;gap:24px;">
              <div style="font-size:72px;font-weight:700;color:${qualityColor};">${dataset.quality}</div>
              <div style="flex:1;">
                <div style="font-size:24px;font-weight:700;color:#1E293B;margin-bottom:8px;">
                  ${qualityIcon} ${qualityLevel}
                </div>
                <div style="font-size:14px;color:#64748B;">
                  ${dataset.quality >= 90
      ? '数据集质量优秀，符合所有标准要求，可直接用于生产环境'
      : dataset.quality >= 80
        ? '数据集质量良好，建议优化部分指标后使用'
        : '数据集存在质量问题，需要整改后方可使用'}
                </div>
              </div>
            </div>
          </div>

          <!-- Detailed Metrics -->
          <div style="margin-bottom:24px;">
            <h4 style="margin:0 0 16px;font-size:16px;font-weight:700;color:#1E293B;">详细指标</h4>
            
            <!-- Completeness -->
            <div style="background:#F8FAFC;padding:16px;border-radius:8px;margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <div style="font-size:14px;font-weight:600;color:#1E293B;">1️⃣ 数据完整性</div>
                <div style="font-size:18px;font-weight:700;color:#2F80ED;">${completeness}%</div>
              </div>
              <div style="background:#E2E8F0;height:8px;border-radius:4px;overflow:hidden;margin-bottom:12px;">
                <div style="background:#2F80ED;height:100%;width:${completeness}%;transition:width 0.3s;"></div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;font-size:12px;">
                <div>
                  <span style="color:#64748B;">必填字段完整率：</span>
                  <span style="color:#1E293B;font-weight:600;">98.5%</span>
                </div>
                <div>
                  <span style="color:#64748B;">关键属性覆盖率：</span>
                  <span style="color:#1E293B;font-weight:600;">96.2%</span>
                </div>
                <div>
                  <span style="color:#64748B;">缺失值比例：</span>
                  <span style="color:#1E293B;font-weight:600;">1.5%</span>
                </div>
              </div>
            </div>

            <!-- Accuracy -->
            <div style="background:#F8FAFC;padding:16px;border-radius:8px;margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <div style="font-size:14px;font-weight:600;color:#1E293B;">2️⃣ 数据准确性</div>
                <div style="font-size:18px;font-weight:700;color:#27AE60;">${accuracy}%</div>
              </div>
              <div style="background:#E2E8F0;height:8px;border-radius:4px;overflow:hidden;margin-bottom:12px;">
                <div style="background:#27AE60;height:100%;width:${accuracy}%;transition:width 0.3s;"></div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;font-size:12px;">
                <div>
                  <span style="color:#64748B;">格式符合率：</span>
                  <span style="color:#1E293B;font-weight:600;">99.1%</span>
                </div>
                <div>
                  <span style="color:#64748B;">值域符合率：</span>
                  <span style="color:#1E293B;font-weight:600;">95.8%</span>
                </div>
                <div>
                  <span style="color:#64748B;">逻辑一致性：</span>
                  <span style="color:#1E293B;font-weight:600;">93.2%</span>
                </div>
              </div>
            </div>

            <!-- Consistency -->
            <div style="background:#F8FAFC;padding:16px;border-radius:8px;margin-bottom:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <div style="font-size:14px;font-weight:600;color:#1E293B;">3️⃣ 数据一致性</div>
                <div style="font-size:18px;font-weight:700;color:#F59E0B;">${consistency}%</div>
              </div>
              <div style="background:#E2E8F0;height:8px;border-radius:4px;overflow:hidden;margin-bottom:12px;">
                <div style="background:#F59E0B;height:100%;width:${consistency}%;transition:width 0.3s;"></div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;font-size:12px;">
                <div>
                  <span style="color:#64748B;">标准符合度：</span>
                  <span style="color:#1E293B;font-weight:600;">${dataset.quality >= 90 ? '高' : dataset.quality >= 80 ? '中' : '低'}</span>
                </div>
                <div>
                  <span style="color:#64748B;">命名规范性：</span>
                  <span style="color:#1E293B;font-weight:600;">94.5%</span>
                </div>
                <div>
                  <span style="color:#64748B;">关联完整性：</span>
                  <span style="color:#1E293B;font-weight:600;">91.7%</span>
                </div>
              </div>
            </div>

            <!-- Timeliness -->
            <div style="background:#F8FAFC;padding:16px;border-radius:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <div style="font-size:14px;font-weight:600;color:#1E293B;">4️⃣ 数据时效性</div>
                <div style="font-size:18px;font-weight:700;color:#8B5CF6;">${timeliness}%</div>
              </div>
              <div style="background:#E2E8F0;height:8px;border-radius:4px;overflow:hidden;margin-bottom:12px;">
                <div style="background:#8B5CF6;height:100%;width:${timeliness}%;transition:width 0.3s;"></div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;font-size:12px;">
                <div>
                  <span style="color:#64748B;">最新数据占比：</span>
                  <span style="color:#1E293B;font-weight:600;">87.3%</span>
                </div>
                <div>
                  <span style="color:#64748B;">更新频率：</span>
                  <span style="color:#1E293B;font-weight:600;">符合要求</span>
                </div>
                <div>
                  <span style="color:#64748B;">过期数据：</span>
                  <span style="color:#1E293B;font-weight:600;">2.1%</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Issues & Recommendations -->
          ${dataset.quality < 80 ? `
            <div style="background:#FEF2F2;border:1px solid #FCA5A5;padding:16px;border-radius:8px;margin-bottom:24px;">
              <h4 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#DC2626;">⚠️ 发现问题（${Math.floor(dataset.size * 0.15)} 条）</h4>
              <ul style="margin:0;padding-left:20px;font-size:13px;color:#991B1B;">
                <li>格式错误：${Math.floor(dataset.size * 0.05)} 条</li>
                <li>值域错误：${Math.floor(dataset.size * 0.06)} 条</li>
                <li>缺失值：${Math.floor(dataset.size * 0.04)} 条</li>
              </ul>
              <div style="margin-top:12px;padding-top:12px;border-top:1px solid #FCA5A5;">
                <div style="font-size:13px;font-weight:600;color:#DC2626;margin-bottom:8px;">建议操作：</div>
                <ol style="margin:0;padding-left:20px;font-size:13px;color:#991B1B;">
                  <li>执行数据清洗</li>
                  <li>补充缺失值</li>
                  <li>修正格式错误</li>
                  <li>重新校验</li>
                </ol>
              </div>
            </div>
          ` : `
            <div style="background:#F0FDF4;border:1px solid #86EFAC;padding:16px;border-radius:8px;margin-bottom:24px;">
              <h4 style="margin:0 0 8px;font-size:14px;font-weight:700;color:#16A34A;">✅ 数据质量良好</h4>
              <p style="margin:0;font-size:13px;color:#15803D;">无重大问题，建议定期维护以保持数据质量</p>
            </div>
          `}

          <!-- Related Standard -->
          <div style="background:#F8FAFC;padding:16px;border-radius:8px;">
            <h4 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1E293B;">关联标准</h4>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:14px;font-weight:600;color:#1E293B;">${dataset.standard}</div>
                <div style="font-size:12px;color:#64748B;margin-top:4px;">版本：v1.2</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:12px;color:#64748B;">符合率</div>
                <div style="font-size:18px;font-weight:700;color:#2F80ED;">${dataset.quality}%</div>
              </div>
            </div>
          </div>
        </div>

        <div class="modalFooter" style="display:flex;justify-content:space-between;padding:16px 24px;border-top:1px solid #E2E8F0;">
          <button class="btn btnSecondary" onclick="alert('导出质量报告为PDF')" style="padding:10px 20px;">导出报告</button>
          <div style="display:flex;gap:12px;">
            <button class="btn btnSecondary" onclick="closeQualityReportModal()" style="padding:10px 20px;">关闭</button>
            ${dataset.quality < 80 ? `
              <button class="btn btnPrimary" onclick="alert('启动数据整改流程')" style="padding:10px 20px;background:#E53E3E;">开始整改</button>
            ` : ''}
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHTML);
};

window.closeQualityReportModal = function () {
  const modal = document.getElementById('qualityReportModal');
  if (modal) {
    modal.style.opacity = '0';
    setTimeout(() => modal.remove(), 200);
  }
};

// ==================== ASSIGN TO PROJECT MODAL ====================
window.assignToProject = function (datasetId) {
  const dataset = state.dataAssetStore.datasets.find(d => d.id === datasetId);
  if (!dataset) return;

  const allProjects = ['项目A', '项目B', '项目C', '项目D', '项目E'];
  const availableProjects = allProjects.filter(p => !dataset.projects.includes(p));

  if (availableProjects.length === 0) {
    alert('该数据集已分配至所有项目');
    return;
  }

  const modalHTML = `
    <div class="modalOverlay" id="assignProjectModal" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;animation:fadeIn 0.2s;" onclick="if(event.target===this) closeAssignProjectModal()">
      <div class="modalContainer" style="background:#fff;border-radius:12px;width:90%;max-width:600px;max-height:90vh;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,0.3);animation:slideUp 0.3s;">
        <div class="modalHeader" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
          <div>
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#1E293B;">分配数据集至项目</h3>
            <p style="margin:4px 0 0;font-size:13px;color:#64748B;">${dataset.name}</p>
          </div>
          <button class="modalClose" onclick="closeAssignProjectModal()" style="width:32px;height:32px;border-radius:6px;border:none;background:transparent;color:#64748B;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:all 0.2s;" onmouseover="this.style.background='#F1F5F9';this.style.color='#1E293B'" onmouseout="this.style.background='transparent';this.style.color='#64748B'">✕</button>
        </div>
        
        <div class="modalBody" style="padding:24px;overflow-y:auto;max-height:calc(90vh - 160px);">
          <!-- Dataset Info -->
          <div style="background:#F8FAFC;padding:16px;border-radius:8px;margin-bottom:24px;">
            <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;">
              <div>
                <div style="font-size:12px;color:#64748B;margin-bottom:4px;">数据量</div>
                <div style="font-size:16px;font-weight:700;color:#1E293B;">${dataset.size.toLocaleString()} 条</div>
              </div>
              <div>
                <div style="font-size:12px;color:#64748B;margin-bottom:4px;">质量评分</div>
                <div style="font-size:16px;font-weight:700;color:${dataset.quality >= 90 ? '#27AE60' : dataset.quality >= 80 ? '#2F80ED' : '#E53E3E'};">${dataset.quality} 分</div>
              </div>
            </div>
          </div>

          <!-- Current Projects -->
          ${dataset.projects.length > 0 ? `
            <div style="margin-bottom:24px;">
              <h4 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1E293B;">当前已分配项目</h4>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                ${dataset.projects.map(p => `
                  <span style="background:#E2E8F0;color:#64748B;padding:8px 12px;border-radius:6px;font-size:13px;display:flex;align-items:center;gap:6px;">
                    <span>✓</span> ${p}
                  </span>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <!-- Available Projects -->
          <div>
            <h4 style="margin:0 0 12px;font-size:14px;font-weight:700;color:#1E293B;">选择要分配的项目</h4>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${availableProjects.map(p => `
                <label style="display:flex;align-items:center;gap:12px;padding:12px;border:2px solid #E2E8F0;border-radius:8px;cursor:pointer;transition:all 0.2s;" onmouseover="this.style.borderColor='#2F80ED';this.style.background='#F8FAFC'" onmouseout="this.style.borderColor='#E2E8F0';this.style.background='transparent'">
                  <input type="checkbox" name="projectSelect" value="${p}" style="width:18px;height:18px;accent-color:#2F80ED;cursor:pointer;" />
                  <div style="flex:1;">
                    <div style="font-size:14px;font-weight:600;color:#1E293B;">${p}</div>
                    <div style="font-size:12px;color:#64748B;">项目负责人可在项目配置中查看并使用该数据集</div>
                  </div>
                </label>
              `).join('')}
            </div>
          </div>

          ${dataset.quality < 80 ? `
            <div style="margin-top:16px;padding:12px;background:#FEF2F2;border:1px solid #FCA5A5;border-radius:6px;">
              <div style="font-size:13px;color:#DC2626;">
                ⚠️ 提示：该数据集质量评分低于80分，建议整改后再分配至项目
              </div>
            </div>
          ` : ''}
        </div>

        <div class="modalFooter" style="display:flex;justify-content:flex-end;gap:12px;padding:16px 24px;border-top:1px solid #E2E8F0;">
          <button class="btn btnSecondary" onclick="closeAssignProjectModal()" style="padding:10px 20px;">取消</button>
          <button class="btn btnPrimary" onclick="confirmAssignProjects('${dataset.id}')" style="padding:10px 20px;">确认分配</button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHTML);
};

window.closeAssignProjectModal = function () {
  const modal = document.getElementById('assignProjectModal');
  if (modal) {
    modal.style.opacity = '0';
    setTimeout(() => modal.remove(), 200);
  }
};

window.confirmAssignProjects = function (datasetId) {
  const dataset = state.dataAssetStore.datasets.find(d => d.id === datasetId);
  if (!dataset) return;

  const checkboxes = document.querySelectorAll('input[name="projectSelect"]:checked');
  const selectedProjects = Array.from(checkboxes).map(cb => cb.value);

  if (selectedProjects.length === 0) {
    alert('请至少选择一个项目');
    return;
  }

  // Add projects to dataset
  selectedProjects.forEach(p => {
    if (!dataset.projects.includes(p)) {
      dataset.projects.push(p);
    }
  });

  closeAssignProjectModal();

  // Show success message
  alert(`✅ 分配成功！\n\n数据集"${dataset.name}"已成功分配至以下项目：\n${selectedProjects.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n项目负责人可在项目配置中查看并使用该数据集。`);

  setDirty(true);
  renderCenterFlow();
};

// ==================== CONNECTION TEST ====================
window.testDataSourceConnection = function (sourceId) {
  const source = state.dataAssetStore.dataSources.find(s => s.id === sourceId);
  if (!source) return;

  // Simulate connection test
  const isSuccess = source.status === 'connected';

  if (isSuccess) {
    alert(`✅ 连接测试成功\n\n数据源：${source.name}\n协议：${source.protocol}\n地址：${source.url}\n状态：连接正常\n\n响应时间：${Math.floor(Math.random() * 100 + 50)}ms`);
  } else {
    const errorMsg = `❌ 连接测试失败\n\n数据源：${source.name}\n协议：${source.protocol}\n地址：${source.url}\n\n错误原因：\n• 无法访问目标地址\n• 可能的原因：网络不通、地址错误、权限不足\n\n建议操作：\n1. 检查网络连接\n2. 验证数据源地址是否正确\n3. 确认访问权限配置`;

    if (confirm(errorMsg + '\n\n是否重新配置数据源？')) {
      alert('打开数据源配置页面...');
    }
  }
};

window.openSyncToGroupModal = function () {
  const groups = state.dataAssetStore.groups;
  const groupList = groups.map(g => `• ${g.name} (当前${g.sources}个数据源)`).join('\n');

  alert(`同步至分组\n\n请选择要同步的数据集分组：\n\n${groupList}\n\n所选数据源将关联至该分组，项目负责人可在该分组下查看和使用这些数据源。`);
};

// ==================== MODAL STYLES ====================
const modalStyles = `
<style>
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes slideUp {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }
</style>
`;

// Inject styles once
if (!document.getElementById('dataModalStyles')) {
  const styleEl = document.createElement('div');
  styleEl.id = 'dataModalStyles';
  styleEl.innerHTML = modalStyles;
  document.head.appendChild(styleEl);
}
