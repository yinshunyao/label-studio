// High-Quality Dataset Management View
// 高质量数据集管理页面

function buildHQDatasetHTML() {
    const tab = state.hqDatasetTab || 'library';

    if (tab === 'library') {
        return buildHQDatasetLibraryHTML();
    } else if (tab === 'requests') {
        return buildHQDatasetRequestsHTML();
    }

    return '<div class="page"><div class="emptyState">未知页面</div></div>';
}

function buildHQDatasetLibraryHTML() {
    const subTab = state.hqDatasetSubTab || 'all';

    // Mock data for high-quality datasets
    const datasets = [
        {
            id: 'HQ-BIM-001',
            name: 'BIM商业楼构件v1',
            category: 'bim',
            dataCount: 1000,
            qualityScore: 95,
            version: 'v1.0',
            createTime: '2026-01-01',
            description: '商业楼BIM构件高质量标注数据集'
        },
        {
            id: 'HQ-SAFETY-001',
            name: '施工安全隐患v2',
            category: 'safety',
            dataCount: 800,
            qualityScore: 92,
            version: 'v2.1',
            createTime: '2025-12-28',
            description: '施工现场安全隐患识别数据集'
        },
        {
            id: 'HQ-BIM-002',
            name: 'BIM住宅楼构件v1',
            category: 'bim',
            dataCount: 1200,
            qualityScore: 94,
            version: 'v1.2',
            createTime: '2025-12-25',
            description: '住宅楼BIM构件标注数据集'
        },
        {
            id: 'HQ-SAFETY-002',
            name: '高空作业安全检测v1',
            category: 'safety',
            dataCount: 650,
            qualityScore: 90,
            version: 'v1.0',
            createTime: '2025-12-20',
            description: '高空作业安全隐患检测数据集'
        }
    ];

    const filtered = datasets.filter(d => {
        if (subTab === 'all') return true;
        if (subTab === 'bim') return d.category === 'bim';
        if (subTab === 'safety') return d.category === 'safety';
        return true;
    });

    const cards = filtered.map(d => `
    <div class="hqDatasetCard">
      <div class="hqCardHeader">
        <div class="hqCardTitle">${escapeHTML(d.name)}</div>
        <span class="badge ${d.qualityScore >= 95 ? 'success' : d.qualityScore >= 90 ? 'primary' : ''}">${d.qualityScore}分</span>
      </div>
      <div class="hqCardBody">
        <div class="hqCardMeta">
          <span class="mono" style="font-size:12px; color:var(--muted);">ID: ${d.id}</span>
          <span class="badge" style="margin-left:8px;">${d.version}</span>
        </div>
        <div class="hqCardDesc">${escapeHTML(d.description)}</div>
        <div class="hqCardStats">
          <div class="statItem">
            <div class="statLabel">数据量</div>
            <div class="statValue">${formatNum(d.dataCount)}条</div>
          </div>
          <div class="statItem">
            <div class="statLabel">创建时间</div>
            <div class="statValue">${d.createTime}</div>
          </div>
        </div>
      </div>
      <div class="hqCardActions">
        <button class="btn btnGhost" data-act="detail" data-id="${d.id}">详情</button>
        <button class="btn btnSecondary" data-act="authorize" data-id="${d.id}">授权</button>
        <button class="btn btnPrimary" data-act="export" data-id="${d.id}">导出</button>
      </div>
    </div>
  `).join('');

    return `
    <div class="page">
      <div class="pageHeader">
        <div class="pageTitle">
          <h2>高质量数据集库</h2>
          <p class="pageSub">已验收通过的高质量成果数据集，可授权复用或导出</p>
        </div>
        <div class="pageActions">
          <button class="btn btnSecondary" id="btnHQFilter">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
            </svg>
            分类筛选
          </button>
          <button class="btn btnSecondary" id="btnHQVersion">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="12 6 12 12 16 14"/>
            </svg>
            版本管理
          </button>
          <button class="btn btnPrimary" id="btnHQExport">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            导出资产
          </button>
        </div>
      </div>

      <div class="pageTabs">
        <button class="pageTab ${subTab === 'all' ? 'active' : ''}" data-subtab="all">
          全部成果
          <span class="tabCount">${datasets.length}</span>
        </button>
        <button class="pageTab ${subTab === 'bim' ? 'active' : ''}" data-subtab="bim">
          BIM类
          <span class="tabCount">${datasets.filter(d => d.category === 'bim').length}</span>
        </button>
        <button class="pageTab ${subTab === 'safety' ? 'active' : ''}" data-subtab="safety">
          施工安全类
          <span class="tabCount">${datasets.filter(d => d.category === 'safety').length}</span>
        </button>
      </div>

      <div class="pageContent">
        ${filtered.length > 0 ? `
          <div class="hqDatasetGrid">
            ${cards}
          </div>
        ` : `
          <div class="emptyState">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:48px;height:48px;margin-bottom:16px;opacity:0.3;">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            <p>暂无高质量成果</p>
            <p class="muted" style="margin-top:8px;">可从"数据资产-数据集管理"发起标注加工</p>
            <button class="btn btnPrimary" id="btnGoToDataset" style="margin-top:16px;">去发起</button>
          </div>
        `}
      </div>
    </div>
  `;
}

function buildHQDatasetRequestsHTML() {
    // Mock data for usage requests
    const requests = [
        {
            id: 'REQ-001',
            datasetName: 'BIM商业楼构件v1',
            applicant: '李工程师',
            purpose: 'AI模型训练',
            requestTime: '2026-01-02 10:30',
            status: 'pending'
        },
        {
            id: 'REQ-002',
            datasetName: '施工安全隐患v2',
            applicant: '王研究员',
            purpose: '学术研究',
            requestTime: '2026-01-01 14:20',
            status: 'approved'
        },
        {
            id: 'REQ-003',
            datasetName: 'BIM住宅楼构件v1',
            applicant: '张经理',
            purpose: '项目应用',
            requestTime: '2025-12-30 09:15',
            status: 'rejected'
        }
    ];

    const rows = requests.map(r => {
        const statusMap = {
            pending: { text: '待审批', class: 'warn' },
            approved: { text: '已通过', class: 'success' },
            rejected: { text: '已拒绝', class: 'danger' }
        };
        const st = statusMap[r.status] || { text: '未知', class: '' };

        return `
      <tr data-req="${r.id}">
        <td class="mono">${r.id}</td>
        <td>${escapeHTML(r.datasetName)}</td>
        <td>${escapeHTML(r.applicant)}</td>
        <td>${escapeHTML(r.purpose)}</td>
        <td class="mono" style="font-size:12px;">${r.requestTime}</td>
        <td><span class="badge ${st.class}">${st.text}</span></td>
        <td>
          ${r.status === 'pending' ? `
            <button class="btn btnGhost" data-act="approve" data-id="${r.id}">通过</button>
            <button class="btn btnGhost" data-act="reject" data-id="${r.id}">拒绝</button>
          ` : `
            <button class="btn btnGhost" data-act="detail" data-id="${r.id}">详情</button>
          `}
        </td>
      </tr>
    `;
    }).join('');

    return `
    <div class="page">
      <div class="pageHeader">
        <div class="pageTitle">
          <h2>数据使用申请管理</h2>
          <p class="pageSub">管理外部用户或内部团队的数据使用申请</p>
        </div>
        <div class="pageActions">
          <button class="btn btnSecondary" id="btnReqFilter">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
            </svg>
            筛选
          </button>
          <button class="btn btnPrimary" id="btnReqExport">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            导出记录
          </button>
        </div>
      </div>

      <div class="pageContent">
        <table class="table">
          <thead>
            <tr>
              <th style="width:120px;">申请ID</th>
              <th>数据集名称</th>
              <th style="width:120px;">申请人</th>
              <th style="width:150px;">用途</th>
              <th style="width:160px;">申请时间</th>
              <th style="width:100px;">状态</th>
              <th style="width:180px;">操作</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function wireHQDatasetPage() {
    const tab = state.hqDatasetTab || 'library';

    if (tab === 'library') {
        wireHQDatasetLibrary();
    } else if (tab === 'requests') {
        wireHQDatasetRequests();
    }
}

function wireHQDatasetLibrary() {
    // Wire sub tabs
    $$('.pageTab').forEach(btn => {
        btn.addEventListener('click', () => {
            const subtab = btn.getAttribute('data-subtab');
            state.hqDatasetSubTab = subtab;
            renderCenterFlow();
        });
    });

    // Wire action buttons
    const btnFilter = $('#btnHQFilter');
    const btnVersion = $('#btnHQVersion');
    const btnExport = $('#btnHQExport');
    const btnGoToDataset = $('#btnGoToDataset');

    if (btnFilter) btnFilter.addEventListener('click', () => {
        toast('info', '分类筛选', '筛选功能（原型演示）');
    });

    if (btnVersion) btnVersion.addEventListener('click', () => {
        toast('info', '版本管理', '版本管理功能（原型演示）');
    });

    if (btnExport) btnExport.addEventListener('click', () => {
        toast('success', '导出资产', '已开始导出高质量数据集（原型演示）');
    });

    if (btnGoToDataset) btnGoToDataset.addEventListener('click', () => {
        setFlow('data');
        state.dataAssetTab = 'dataset';
        toast('info', '跳转', '正在跳转到数据集管理页面');
    });

    // Wire card actions
    $$('.hqDatasetCard button').forEach(btn => {
        btn.addEventListener('click', () => {
            const act = btn.getAttribute('data-act');
            const id = btn.getAttribute('data-id');

            if (act === 'detail') {
                toast('info', '数据集详情', `查看数据集 ${id} 详情（原型演示）`);
            } else if (act === 'authorize') {
                toast('success', '授权', `已授权数据集 ${id}（原型演示）`);
            } else if (act === 'export') {
                toast('success', '导出', `正在导出数据集 ${id}（原型演示）`);
            }
        });
    });
}

function wireHQDatasetRequests() {
    // Wire action buttons
    const btnFilter = $('#btnReqFilter');
    const btnExport = $('#btnReqExport');

    if (btnFilter) btnFilter.addEventListener('click', () => {
        toast('info', '筛选', '筛选功能（原型演示）');
    });

    if (btnExport) btnExport.addEventListener('click', () => {
        toast('success', '导出记录', '已导出申请记录（原型演示）');
    });

    // Wire table actions
    $$('table button').forEach(btn => {
        btn.addEventListener('click', () => {
            const act = btn.getAttribute('data-act');
            const id = btn.getAttribute('data-id');

            if (act === 'approve') {
                toast('success', '已通过', `申请 ${id} 已通过（原型演示）`);
                setTimeout(() => renderCenterFlow(), 500);
            } else if (act === 'reject') {
                toast('info', '已拒绝', `申请 ${id} 已拒绝（原型演示）`);
                setTimeout(() => renderCenterFlow(), 500);
            } else if (act === 'detail') {
                toast('info', '申请详情', `查看申请 ${id} 详情（原型演示）`);
            }
        });
    });
}
