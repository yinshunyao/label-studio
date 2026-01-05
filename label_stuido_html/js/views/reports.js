// Quality Inspection Report Management Module
// This module handles the complete lifecycle of QC reports: generation, preview, submission, and archiving

function buildReportsHTML() {
  const role = String(state.currentUser?.role || 'annotator');

  if (role === 'reviewer') {
    return buildReviewerReportsHTML();
  }

  // Inspector Rectification Mode Support
  if ((role === 'qc' || role === 'inspector') && state.reportsView?.mode === 'rectification') {
    return typeof buildRectificationHTML === 'function' ? buildRectificationHTML() : '<div class="p-4">Loading Rectification Module...</div>';
  }

  // Initialize reports state if not exists
  if (!state.reportsView) {
    state.reportsView = {
      filterTaskId: '',
      filterDatasetType: 'all', // all, general, industry_general, industry_specific
      filterStatus: 'all', // all, pending, generated, submitted, archived
      filterDateFrom: '',
      filterDateTo: '',
      searchQuery: '',
      activeReportId: null
    };
  }

  // Mock reports data
  const mockReports = [
    {
      id: 'QR-20251231-001',
      taskId: 'QZ-001',
      taskName: '安全帽佩戴质检',
      datasetType: 'general',
      status: 'generated', // pending, generated, submitted, archived
      generatedAt: '2025-12-31 10:00',
      submittedAt: null,
      archivedAt: null,
      samplingRate: '10%',
      threshold: '准确性≥92%',
      totalSamples: 60,
      inspectedSamples: 6,
      passedSamples: 5,
      rejectedSamples: 1,
      rating: '应用级',
      conclusion: '符合通识数据集质量要求'
    },
    {
      id: 'QR-20251231-002',
      taskId: 'QZ-002',
      taskName: 'CAD构件质检',
      datasetType: 'industry_general',
      status: 'submitted',
      generatedAt: '2025-12-31 11:30',
      submittedAt: '2025-12-31 12:00',
      archivedAt: null,
      samplingRate: '20%',
      threshold: '准确性≥95% + 一致性核查',
      totalSamples: 50,
      inspectedSamples: 10,
      passedSamples: 9,
      rejectedSamples: 1,
      rating: '优秀级',
      conclusion: '符合行业通识数据集质量要求，一致性核查通过'
    },
    {
      id: 'QR-20251231-003',
      taskId: 'QZ-003',
      taskName: 'BIM模型质检',
      datasetType: 'industry_specific',
      status: 'archived',
      generatedAt: '2025-12-31 14:15',
      submittedAt: '2025-12-31 14:30',
      archivedAt: '2025-12-31 15:00',
      samplingRate: '50%',
      threshold: '准确性≥98% + 专家复核',
      totalSamples: 40,
      inspectedSamples: 20,
      passedSamples: 19,
      rejectedSamples: 1,
      rating: '卓越级',
      conclusion: '符合行业专识数据集质量要求，专家复核意见：优秀'
    },
    {
      id: 'QR-20251230-004',
      taskId: 'QZ-004',
      taskName: '结构图纸质检',
      datasetType: 'general',
      status: 'pending',
      generatedAt: null,
      submittedAt: null,
      archivedAt: null,
      samplingRate: '10%',
      threshold: '准确性≥92%',
      totalSamples: 80,
      inspectedSamples: 0,
      passedSamples: 0,
      rejectedSamples: 0,
      rating: null,
      conclusion: null
    }
  ];

  // Filter reports
  const filteredReports = mockReports.filter(r => {
    if (state.reportsView.filterTaskId && !r.taskId.includes(state.reportsView.filterTaskId)) return false;
    if (state.reportsView.filterDatasetType !== 'all' && r.datasetType !== state.reportsView.filterDatasetType) return false;
    if (state.reportsView.filterStatus !== 'all' && r.status !== state.reportsView.filterStatus) return false;
    if (state.reportsView.searchQuery) {
      const q = state.reportsView.searchQuery.toLowerCase();
      if (!r.id.toLowerCase().includes(q) && !r.taskName.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  // Set active report
  if (!state.reportsView.activeReportId && filteredReports.length > 0) {
    state.reportsView.activeReportId = filteredReports[0].id;
  }
  const activeReport = filteredReports.find(r => r.id === state.reportsView.activeReportId) || filteredReports[0];

  // Dataset type labels and colors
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

  // Status labels and colors
  const statusLabels = {
    pending: '待生成',
    generated: '已生成',
    submitted: '已提交',
    archived: '已归档'
  };
  const statusColors = {
    pending: '#94A3B8',
    generated: '#2F80ED',
    submitted: '#27AE60',
    archived: '#F59E0B'
  };

  // Build report cards
  const reportCards = filteredReports.map(r => {
    const active = r.id === state.reportsView.activeReportId;
    const expandId = `expand_${r.id} `;
    const isExpanded = state.reportsView.expandedReports && state.reportsView.expandedReports[r.id];

    return `
  <div class="reportCard ${active ? 'active' : ''}" data-report-id="${r.id}" data-dataset-type="${r.datasetType}"
style="padding:14px; border:1px solid ${active ? datasetTypeBadgeColors[r.datasetType] : '#e0e0e0'}; 
border - radius: 8px; margin - bottom: 12px; cursor: pointer;
background:${active ? 'rgba(47,128,237,0.05)' : '#fff'};
transition:all 0.2s ease;
box - shadow:${active ? '0 2px 8px rgba(47,128,237,0.15)' : '0 1px 3px rgba(0,0,0,0.05)'}; ">
  <div style="display:flex; justify-content:space-between; align-items:start; margin-bottom:8px;" >
            <div style="flex:1;">
               <div style="display:flex; align-items:center; gap:6px; margin-bottom:6px;">
                  <span class="mono" style="font-weight:600; font-size:13px; color:#1E293B;">报告ID：${r.id}</span>
                  ${r.conclusion ? `<svg class="expandIcon" data-expand-id="${expandId}" style="width:14px; height:14px; color:#666; cursor:pointer; transform:rotate(${isExpanded ? '90deg' : '0deg'}); transition:transform 0.2s;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>` : ''}
               </div>
               <div style="font-size:13px; color:#333; margin-bottom:8px; font-weight:500;">关联任务：${r.taskName}</div>
            </div>
            <span style="font-size:10px; padding:3px 8px; border-radius:10px; background:${statusColors[r.status]}; color:#fff; font-weight:600; white-space:nowrap;">${statusLabels[r.status]}</span>
         </div>
         <div style="display:flex; align-items:center; gap:6px; margin-bottom:8px;">
            <span style="font-size:10px; padding:2px 6px; border-radius:4px; background:${datasetTypeBadgeColors[r.datasetType]}; color:#fff; font-weight:600;">▶ ${datasetTypeLabels[r.datasetType]}</span>
         </div>
         <div style="font-size:11px; color:#999;">
            生成时间：${r.generatedAt || '未生成'}
         </div>
         ${r.conclusion ? `
         <div id="${expandId}" style="display:${isExpanded ? 'block' : 'none'}; margin-top:10px; padding:10px; background:#f9f9f9; border-radius:4px; border-left:2px solid ${datasetTypeBadgeColors[r.datasetType]};">
            <div style="font-size:11px; color:#666; line-height:1.6;">
               <strong style="color:#333;">核心结论：</strong><br>
               ${r.conclusion} · 评级：<span style="color:${datasetTypeBadgeColors[r.datasetType]}; font-weight:600;">${r.rating}</span>
            </div>
         </div>
         ` : ''
      }
      </div>
  `;
  }).join('');

  // Build report detail preview
  let reportDetailHTML = '';
  if (activeReport) {
    if (activeReport.status === 'pending') {
      reportDetailHTML = `
  <div style="display:flex; align-items:center; justify-content:center; height:100%; color:#999;" >
    <div style="text-align:center;">
      <svg style="width:64px; height:64px; color:#ccc; margin-bottom:16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
        <polyline points="14 2 14 8 20 8"></polyline>
      </svg>
      <div style="font-size:16px; color:#666;">未生成报告</div>
      <div style="font-size:13px; color:#999; margin-top:8px;">点击"生成报告"按钮开始生成</div>
    </div>
        </div>
  `;
    } else {
      // Additional sections based on dataset type
      let additionalSections = '';
      if (activeReport.datasetType === 'industry_general') {
        additionalSections = `
  <div style="margin-top:16px; padding-top:16px; border-top:1px solid #e0e0e0;" >
            <div style="font-weight:600; font-size:14px; color:#1E293B; margin-bottom:10px;">4. 一致性核查结果</div>
            <div style="font-size:13px; color:#666; line-height:1.8;">
              <div>• 标签一致性：98.5%</div>
              <div>• 边界一致性：97.2%</div>
              <div>• 属性完整性：100%</div>
            </div>
          </div>
  `;
      } else if (activeReport.datasetType === 'industry_specific') {
        additionalSections = `
  <div style="margin-top:16px; padding-top:16px; border-top:1px solid #e0e0e0;" >
            <div style="font-weight:600; font-size:14px; color:#1E293B; margin-bottom:10px;">4. 专家复核意见</div>
            <div style="font-size:13px; color:#666; line-height:1.8;">
              <div>• 业务场景匹配度：优秀</div>
              <div>• 敏感信息脱敏：已完成</div>
              <div>• 专家评审意见：符合行业专识标准，建议入库</div>
            </div>
          </div>
  `;
      }

      reportDetailHTML = `
  <div style="background:#fff; border-radius:8px; padding:20px; box-shadow:0 2px 6px rgba(0,0,0,0.08); height:100%; overflow:auto;" >
          <div style="border-bottom:2px solid #2F80ED; padding-bottom:12px; margin-bottom:20px;">
            <h3 style="font-size:18px; font-weight:700; color:#1E293B;">《质检报告 - ${activeReport.id}》</h3>
            <div style="font-size:12px; color:#999; margin-top:4px;">生成时间：${activeReport.generatedAt}</div>
          </div>

          <div style="margin-bottom:20px;">
            <div style="font-weight:600; font-size:14px; color:#1E293B; margin-bottom:10px;">1. 质检任务信息</div>
            <div style="display:grid; grid-template-columns:auto 1fr; gap:8px 16px; font-size:13px; color:#666;">
              <strong style="color:#333;">任务名称：</strong>
              <span>${activeReport.taskName}</span>
              
              <strong style="color:#333;">抽检比例：</strong>
              <span>${activeReport.samplingRate}</span>
              
              <strong style="color:#333;">数据集类型：</strong>
              <span style="color:${datasetTypeBadgeColors[activeReport.datasetType]}; font-weight:600;">${datasetTypeLabels[activeReport.datasetType]}</span>
              
              <strong style="color:#333;">质检阈值：</strong>
              <span>${activeReport.threshold}</span>
            </div>
          </div>

          <div style="margin-bottom:20px;">
            <div style="font-weight:600; font-size:14px; color:#1E293B; margin-bottom:10px;">2. 抽检统计</div>
            <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:12px;">
              <div style="background:#f9f9f9; padding:12px; border-radius:6px; text-align:center;">
                <div style="font-size:24px; font-weight:700; color:#2F80ED;">${activeReport.inspectedSamples}</div>
                <div style="font-size:12px; color:#666; margin-top:4px;">抽检样本数</div>
              </div>
              <div style="background:#f9f9f9; padding:12px; border-radius:6px; text-align:center;">
                <div style="font-size:24px; font-weight:700; color:#27AE60;">${activeReport.passedSamples}</div>
                <div style="font-size:12px; color:#666; margin-top:4px;">通过</div>
              </div>
              <div style="background:#f9f9f9; padding:12px; border-radius:6px; text-align:center;">
                <div style="font-size:24px; font-weight:700; color:#E53E3E;">${activeReport.rejectedSamples}</div>
                <div style="font-size:12px; color:#666; margin-top:4px;">打回</div>
              </div>
              <div style="background:#f9f9f9; padding:12px; border-radius:6px; text-align:center;">
                <div style="font-size:24px; font-weight:700; color:#F59E0B;">${Math.round((activeReport.passedSamples / activeReport.inspectedSamples) * 100)}%</div>
                <div style="font-size:12px; color:#666; margin-top:4px;">通过率</div>
              </div>
            </div>
          </div>

          <div style="margin-bottom:20px;">
            <div style="font-weight:600; font-size:14px; color:#1E293B; margin-bottom:10px;">3. 质检结论</div>
            <div style="background:#f0f9ff; border-left:4px solid #2F80ED; padding:14px; border-radius:6px;">
              <div style="font-size:14px; color:#333; line-height:1.8;">
                ${activeReport.conclusion}
              </div>
              <div style="margin-top:10px; padding-top:10px; border-top:1px solid #d1e7ff;">
                <span style="font-size:13px; color:#666;">评级：</span>
                <span style="font-size:16px; font-weight:700; color:${datasetTypeBadgeColors[activeReport.datasetType]};">${activeReport.rating}</span>
              </div>
            </div>
          </div>

          ${additionalSections}

          ${activeReport.submittedAt ? `
          <div style="margin-top:20px; padding:12px; background:#f9f9f9; border-radius:6px; font-size:12px; color:#666;">
            <div>提交时间：${activeReport.submittedAt}</div>
            ${activeReport.archivedAt ? `<div>归档时间：${activeReport.archivedAt}</div>` : ''}
          </div>
          ` : ''
        }
        </div>
  `;
    }
  }

  // Action buttons based on status
  let actionButtonsHTML = '';
  if (activeReport) {
    const canGenerate = activeReport.status === 'pending';
    const canPreview = activeReport.status !== 'pending';
    const canSubmit = activeReport.status === 'generated';
    const canArchive = activeReport.status === 'generated' || activeReport.status === 'submitted';
    const isArchived = activeReport.status === 'archived';

    actionButtonsHTML = `
  <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;" >
        <button class="btn" id="btnGenerateReport" ${!canGenerate ? 'disabled' : ''} 
                style="background:${canGenerate ? '#94A3B8' : '#e0e0e0'}; color:#fff; border:none; padding:10px 20px; border-radius:6px; font-weight:600; cursor:${canGenerate ? 'pointer' : 'not-allowed'}; transition:all 0.2s;">
          生成报告
        </button>
        <button class="btn" id="btnPreviewReport" ${!canPreview ? 'disabled' : ''}
                style="background:${canPreview ? '#2F80ED' : '#e0e0e0'}; color:#fff; border:none; padding:10px 20px; border-radius:6px; font-weight:600; cursor:${canPreview ? 'pointer' : 'not-allowed'}; transition:all 0.2s;">
          预览报告
        </button>
        <button class="btn" id="btnSubmitReport" ${!canSubmit ? 'disabled' : ''}
                style="background:${canSubmit ? '#27AE60' : '#e0e0e0'}; color:#fff; border:none; padding:10px 20px; border-radius:6px; font-weight:600; cursor:${canSubmit ? 'pointer' : 'not-allowed'}; transition:all 0.2s;">
          提交审核
        </button>
        <button class="btn" id="btnArchiveReport" ${!canArchive ? 'disabled' : ''}
                style="background:${canArchive ? '#F59E0B' : '#e0e0e0'}; color:#fff; border:none; padding:10px 20px; border-radius:6px; font-weight:600; cursor:${canArchive ? 'pointer' : 'not-allowed'}; transition:all 0.2s;">
          归档
        </button>
        ${isArchived ? '<div style="font-size:12px; color:#999; margin-left:12px;">已归档，不可编辑</div>' : ''}
        ${activeReport.status === 'submitted' && !isArchived ? '<div style="font-size:12px; color:#27AE60; margin-left:12px;">✓ 已提交至审核员</div>' : ''}
      </div>
  `;
  }

  return `
  <div class="reportsContainer" style="display:flex; flex-direction:column; height:100%; background:#f5f5f5;" >
      < !--Top Filter Bar-- >
      <div style="background:#fff; padding:16px 20px; border-bottom:1px solid #e0e0e0;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
          <h2 style="font-size:20px; font-weight:700; color:#1E293B;">质检报告管理 · 质检员专属</h2>
          <button class="btn btnGhost" id="btnBackToTasks" style="display:flex; align-items:center; gap:6px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
            返回任务中心
          </button>
        </div>
        
        <!-- Filters -->
        <div style="display:grid; grid-template-columns:repeat(4, 1fr) auto; gap:12px; align-items:end;">
          <div>
            <label style="font-size:12px; color:#666; margin-bottom:4px; display:block;">任务ID</label>
            <input id="filterTaskId" placeholder="输入任务ID" value="${state.reportsView.filterTaskId}" 
                   style="width:100%; padding:8px 12px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px;">
          </div>
          <div>
            <label style="font-size:12px; color:#666; margin-bottom:4px; display:block;">数据集类型</label>
            <select id="filterDatasetType" style="width:100%; padding:8px 12px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px;">
              <option value="all" ${state.reportsView.filterDatasetType === 'all' ? 'selected' : ''}>全部</option>
              <option value="general" ${state.reportsView.filterDatasetType === 'general' ? 'selected' : ''}>通识数据集</option>
              <option value="industry_general" ${state.reportsView.filterDatasetType === 'industry_general' ? 'selected' : ''}>行业通识数据集</option>
              <option value="industry_specific" ${state.reportsView.filterDatasetType === 'industry_specific' ? 'selected' : ''}>行业专识数据集</option>
            </select>
          </div>
          <div>
            <label style="font-size:12px; color:#666; margin-bottom:4px; display:block;">报告状态</label>
            <select id="filterStatus" style="width:100%; padding:8px 12px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px;">
              <option value="all" ${state.reportsView.filterStatus === 'all' ? 'selected' : ''}>全部</option>
              <option value="pending" ${state.reportsView.filterStatus === 'pending' ? 'selected' : ''}>待生成</option>
              <option value="generated" ${state.reportsView.filterStatus === 'generated' ? 'selected' : ''}>已生成</option>
              <option value="submitted" ${state.reportsView.filterStatus === 'submitted' ? 'selected' : ''}>已提交</option>
              <option value="archived" ${state.reportsView.filterStatus === 'archived' ? 'selected' : ''}>已归档</option>
            </select>
          </div>
          <div>
            <label style="font-size:12px; color:#666; margin-bottom:4px; display:block;">搜索</label>
            <input id="searchQuery" placeholder="搜索报告ID/任务名称" value="${state.reportsView.searchQuery}"
                   style="width:100%; padding:8px 12px; border:1px solid #e0e0e0; border-radius:6px; font-size:13px;">
          </div>
          <button class="btn btnSecondary" id="btnResetFilters" style="padding:8px 16px;">重置</button>
        </div>
      </div>

      <!--Main Content-- >
  <div style="flex:1; display:flex; overflow:hidden;">
    <!-- Left: Report List (30%) -->
    <div style="width:30%; min-width:320px; background:#fff; border-right:1px solid #e0e0e0; display:flex; flex-direction:column;">
      <div style="padding:16px; border-bottom:1px solid #e0e0e0;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <h3 style="font-size:16px; font-weight:700; color:#1E293B;">报告列表</h3>
          <span style="font-size:12px; color:#666;">共 ${filteredReports.length} 份报告</span>
        </div>
      </div>
      <div id="reportsList" style="flex:1; overflow:auto; padding:12px;">
        ${reportCards || '<div style="text-align:center; color:#999; padding:40px 20px;">暂无报告</div>'}
      </div>
    </div>

    <!-- Right: Report Detail & Actions (70%) -->
    <div style="flex:1; display:flex; flex-direction:column; background:#f5f5f5;">
      <div style="background:#fff; padding:16px 20px; border-bottom:1px solid #e0e0e0;">
        <h3 style="font-size:16px; font-weight:700; color:#1E293B; margin-bottom:12px;">报告操作</h3>
        ${actionButtonsHTML}
      </div>
      <div style="flex:1; padding:20px; overflow:auto;">
        ${reportDetailHTML}
      </div>
    </div>
  </div>
    </div>

  <style>
    .reportCard:hover {
      transform: scale(1.01);
    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      }

    .btn:not(:disabled):hover {
      transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      }
  </style>
`;
}

function wireReportsPage() {
  const role = String(state.currentUser?.role || 'annotator');
  if (role === 'reviewer') {
    if (typeof wireReviewerReportsPage === 'function') wireReviewerReportsPage();
    return;
  }

  if ((role === 'qc' || role === 'inspector') && state.reportsView?.mode === 'rectification') {
    if (typeof wireRectificationPage === 'function') wireRectificationPage();
    return;
  }
  // Back to tasks button
  const btnBackToTasks = $('#btnBackToTasks');
  if (btnBackToTasks) {
    btnBackToTasks.addEventListener('click', () => {
      setFlow('tasks');
    });
  }

  // Filter inputs
  const filterTaskId = $('#filterTaskId');
  const filterDatasetType = $('#filterDatasetType');
  const filterStatus = $('#filterStatus');
  const searchQuery = $('#searchQuery');
  const btnResetFilters = $('#btnResetFilters');

  const applyFilters = () => {
    if (filterTaskId) state.reportsView.filterTaskId = filterTaskId.value;
    if (filterDatasetType) state.reportsView.filterDatasetType = filterDatasetType.value;
    if (filterStatus) state.reportsView.filterStatus = filterStatus.value;
    if (searchQuery) state.reportsView.searchQuery = searchQuery.value;
    renderCenterFlow();
  };

  if (filterTaskId) filterTaskId.addEventListener('input', applyFilters);
  if (filterDatasetType) filterDatasetType.addEventListener('change', applyFilters);
  if (filterStatus) filterStatus.addEventListener('change', applyFilters);
  if (searchQuery) searchQuery.addEventListener('input', applyFilters);

  if (btnResetFilters) {
    btnResetFilters.addEventListener('click', () => {
      state.reportsView.filterTaskId = '';
      state.reportsView.filterDatasetType = 'all';
      state.reportsView.filterStatus = 'all';
      state.reportsView.searchQuery = '';
      renderCenterFlow();
    });
  }

  // Report card selection
  $$('.reportCard').forEach(card => {
    card.addEventListener('click', (e) => {
      if (!e.target.closest('.expandIcon')) {
        const reportId = card.getAttribute('data-report-id');
        state.reportsView.activeReportId = reportId;
        renderCenterFlow();
      }
    });
  });

  // Expand icons
  $$('.expandIcon').forEach(icon => {
    icon.addEventListener('click', (e) => {
      e.stopPropagation();
      const expandId = icon.getAttribute('data-expand-id');
      const expandDiv = $(`#${expandId} `);
      const reportId = expandId.replace('expand_', '');

      if (!state.reportsView.expandedReports) state.reportsView.expandedReports = {};
      const isExpanded = state.reportsView.expandedReports[reportId];

      if (expandDiv) {
        expandDiv.style.display = isExpanded ? 'none' : 'block';
        icon.style.transform = isExpanded ? 'rotate(0deg)' : 'rotate(90deg)';
        state.reportsView.expandedReports[reportId] = !isExpanded;
      }
    });
  });

  // Action buttons
  const btnGenerateReport = $('#btnGenerateReport');
  const btnPreviewReport = $('#btnPreviewReport');
  const btnSubmitReport = $('#btnSubmitReport');
  const btnArchiveReport = $('#btnArchiveReport');

  if (btnGenerateReport && !btnGenerateReport.disabled) {
    btnGenerateReport.addEventListener('click', () => {
      btnGenerateReport.textContent = '生成中...';
      btnGenerateReport.disabled = true;

      setTimeout(() => {
        toast('success', '生成成功', '质检报告已生成，可以预览或提交审核');
        // In real implementation, update report status
        renderCenterFlow();
      }, 1500);
    });
  }

  if (btnPreviewReport && !btnPreviewReport.disabled) {
    btnPreviewReport.addEventListener('click', () => {
      const body = `
  <div style="text-align:center; padding:40px;" >
          <svg style="width:64px; height:64px; color:#2F80ED; margin-bottom:16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
          </svg>
          <div style="font-size:16px; color:#333; margin-bottom:8px;">PDF预览</div>
          <div style="font-size:13px; color:#666;">质检报告PDF预览功能（原型演示）</div>
          <div style="margin-top:20px;">
            <button class="btn btnPrimary" onclick="this.closest('.modalOverlay').remove()">关闭预览</button>
          </div>
        </div>
  `;
      openPlatformModal({ title: '报告预览', desc: '质检报告PDF预览', bodyHTML: body });
    });
  }

  if (btnSubmitReport && !btnSubmitReport.disabled) {
    btnSubmitReport.addEventListener('click', () => {
      const body = `
  <div style="padding:20px;" >
          <div style="font-size:14px; color:#333; margin-bottom:20px;">
            确认将此报告提交至审核员？提交后报告状态将更新为"已提交"。
          </div>
          <div style="display:flex; gap:12px; justify-content:flex-end;">
            <button class="btn btnGhost" onclick="this.closest('.modalOverlay').remove()">取消</button>
            <button class="btn btnPrimary" id="confirmSubmit">确认提交</button>
          </div>
        </div>
  `;
      openPlatformModal({ title: '提交审核', desc: '确认提交报告', bodyHTML: body });

      setTimeout(() => {
        const confirmSubmit = $('#confirmSubmit');
        if (confirmSubmit) {
          confirmSubmit.addEventListener('click', () => {
            toast('success', '提交成功', '报告已提交至审核员');
            $('.modalOverlay')?.remove();
            renderCenterFlow();
          });
        }
      }, 100);
    });
  }

  if (btnArchiveReport && !btnArchiveReport.disabled) {
    btnArchiveReport.addEventListener('click', () => {
      toast('success', '归档成功', '报告已归档');
      renderCenterFlow();
    });
  }
}


// --- Reviewer Reports Module (Double-Review System) ---

function buildReviewerReportsHTML() {
  if (!state.reportsView) {
    // Auto-detect filter from boot step (e.g. from task-review.html)
    const initFilter = (state.step === 'review_todo') ? 'todo' : 'all';

    state.reportsView = {
      filterDatasetType: 'all',
      filterStatus: initFilter,
      searchQuery: '',
      activeReportId: null,
      selectedReportIds: [],
      expandedReports: {}
    };
  }

  // Mock Reports with "Double Review" workflow
  // Statuses: pending_first_review, pending_second_review, pending_archive, archived
  const mockReports = [
    {
      id: 'SR-20260101-001',
      taskId: 'REVIEW-001',
      taskName: '【已修复代码】结构图纸一审',
      datasetType: 'general',
      status: 'pending_first_review', // Wait for 1st review
      generatedAt: '2026-01-01 09:00',
      auditor: '待分配',
      rating: '应用级',
      conclusion: '待一审',
      info: { stats: '抽检20条·通过18条' }
    },
    {
      id: 'SR-20260101-002',
      taskId: 'SH-002',
      taskName: 'BIM模型二审任务',
      datasetType: 'industry_specific',
      status: 'pending_second_review', // Wait for 2nd review
      generatedAt: '2026-01-01 10:30',
      auditor: '待分配',
      rating: '卓越级',
      conclusion: '一审通过',
      info: { stats: '抽检50条·通过50条' },
      firstReview: { // First review record
        auditor: '张一审',
        time: '2026-01-01 11:00',
        conclusion: '一审通过',
        opinion: '合规性全通过，评分95分达标，专家复核无误。',
        objections: []
      }
    },
    {
      id: 'SR-20260101-004',
      taskId: 'SH-004',
      taskName: 'CAD整改复核二审',
      datasetType: 'industry_general',
      status: 'pending_second_review',
      generatedAt: '2026-01-01 14:00',
      auditor: '待分配',
      rating: '优秀级',
      conclusion: '一审通过（复核）',
      info: { stats: '抽检30条·通过30条' },
      firstReview: {
        auditor: '李一审',
        time: '2026-01-01 14:30',
        conclusion: '一审通过',
        opinion: '整改已完成，符合要求。',
        objections: [
          { type: '评分依据缺失', desc: '未关联GB/T 42755条款' }
        ]
      }
    },
    {
      id: 'SR-20251231-003',
      taskId: 'SH-003',
      taskName: '已归档报告',
      datasetType: 'general',
      status: 'archived',
      generatedAt: '2025-12-30 15:30',
      auditor: '王二审',
      rating: '应用级',
      conclusion: '二审通过',
      archivedAt: '2025-12-31 16:00',
      firstReview: { auditor: '张一审', conclusion: '一审通过', opinion: '无异议' },
      secondReview: { auditor: '王二审', conclusion: '二审通过', opinion: '最终确认合格' }
    }
  ];

  // Filtering Logic
  const filtered = mockReports.filter(r => {
    if (state.reportsView.filterDatasetType !== 'all' && r.datasetType !== state.reportsView.filterDatasetType) return false;

    const s = r.status;
    const fs = state.reportsView.filterStatus;

    if (fs === 'todo') return s === 'pending_first_review' || s === 'pending_second_review';
    if (fs === 'archive') return s === 'pending_archive';
    if (fs === 'done') return s === 'archived' || s === 'published';
    if (fs !== 'all' && s !== fs) return false;

    if (state.reportsView.searchQuery) {
      const q = state.reportsView.searchQuery.toLowerCase();
      return r.id.toLowerCase().includes(q) || r.taskName.toLowerCase().includes(q);
    }
    return true;
  });

  if (!state.reportsView.activeReportId && filtered.length > 0) state.reportsView.activeReportId = filtered[0].id;
  const activeReport = filtered.find(r => r.id === state.reportsView.activeReportId) || filtered[0];

  // Render List
  const statusMap = {
    pending_first_review: { label: '一审待审核', color: '#2F80ED', badge: '一审', bg: '#EBF5FF' },
    pending_second_review: { label: '二审待审核', color: '#9B59B6', badge: '二审', bg: '#F3E5F5' },
    pending_archive: { label: '待归档', color: '#F59E0B', badge: '归档', bg: '#FFF8E1' },
    archived: { label: '已归档', color: '#27AE60', badge: '完成', bg: '#E8F5E9' },
    published: { label: '已发布', color: '#27AE60', badge: '发布', bg: '#E8F5E9' }
  };

  const listHTML = filtered.map(r => {
    const active = r.id === state.reportsView.activeReportId;
    const st = statusMap[r.status] || { label: r.status, color: '#999', badge: '-', bg: '#eee' };
    return `
      <div class="reportCard ${active ? 'active' : ''}" data-id="${r.id}"
           style="padding:12px; border:1px solid ${active ? '#2F80ED' : '#e0e0e0'}; border-radius:6px; margin-bottom:8px; cursor:pointer; background:${active ? '#fff' : st.bg}; border-left:4px solid ${st.color}; box-shadow:${active ? '0 2px 8px rgba(0,0,0,0.1)' : 'none'};">
         <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
           <span class="mono" style="font-size:13px; font-weight:600; color:#333;">${r.id}</span>
           <span class="badge" style="background:${st.color}; color:#fff; font-size:10px;">${st.badge}</span>
         </div>
         <div style="font-size:12px; color:#555; font-weight:500;">${r.taskName}</div>
         <div style="font-size:11px; color:#888; margin-top:4px;">${r.info.stats}</div>
      </div>
    `;
  }).join('') || '<div class="muted" style="padding:20px; text-align:center;">无匹配报告</div>';

  // Render Detail
  let detailHTML = '';
  if (activeReport) {
    const st = statusMap[activeReport.status];
    const isFirst = activeReport.status === 'pending_first_review';
    const isSecond = activeReport.status === 'pending_second_review';
    const isArchive = activeReport.status === 'pending_archive';

    // 1. Top Info Area
    const topInfo = `
       <div style="padding:20px; border-bottom:1px solid #e0e0e0; background:#fff;">
          <div style="display:flex; justify-content:space-between; align-items:start;">
             <div>
                <h3 style="font-size:18px; font-weight:700; color:#1E293B; margin-bottom:6px; display:flex; align-items:center; gap:8px;">
                   ${activeReport.id}
                   <span class="badge" style="background:${st.color}; color:#fff; font-size:12px; padding:2px 8px;">${st.label}</span>
                </h3>
                <div style="font-size:13px; color:#666;">任务名称：<strong>${activeReport.taskName}</strong> · 评级：<strong>${activeReport.rating}</strong></div>
             </div>
             <div style="text-align:right;">
                <div style="font-size:12px; color:#999;">生成时间</div>
                <div style="font-size:13px; color:#333;">${activeReport.generatedAt}</div>
             </div>
          </div>
       </div>
    `;

    // 2. First Review Opinion (Only for 2nd Review)
    let firstReviewHTML = '';
    if (activeReport.firstReview && (isSecond || isArchive || activeReport.status === 'archived')) {
      const fr = activeReport.firstReview;
      firstReviewHTML = `
        <div class="detailSection" style="background:#F0F7FF; border:1px solid #BAE3FF; border-radius:6px; padding:16px; margin-bottom:20px;">
          <div style="display:flex; justify-content:space-between; margin-bottom:12px; border-bottom:1px solid #BAE3FF; padding-bottom:8px;">
             <div style="font-weight:700; color:#0052CC; font-size:14px;">【一审意见参考】</div>
             <span class="badge" style="background:#2F80ED; color:#fff;">一审结论：${fr.conclusion}</span>
          </div>
          <div style="font-size:13px; color:#333; display:grid; grid-template-columns:auto 1fr; gap:8px 16px;">
             <span class="muted" style="text-align:right;">审核员:</span> <span>${fr.auditor}</span>
             <span class="muted" style="text-align:right;">审核时间:</span> <span>${fr.time}</span>
             <span class="muted" style="text-align:right;">核心意见:</span> <span>${fr.opinion}</span>
          </div>
          ${fr.objections && fr.objections.length ? `
             <div style="margin-top:12px; padding:8px; background:#fff; border-radius:4px; border:1px dashed #E53E3E;">
                <div style="font-size:12px; color:#E53E3E; margin-bottom:6px; font-weight:600;">❌ 历史打回/异议记录：</div>
                ${fr.objections.map(o => `<div style="font-size:12px; color:#666; margin-bottom:2px;">• [${o.type}] ${o.desc}</div>`).join('')}
             </div>
          ` : ''}
        </div>
      `;
    }

    // 3. Main Report Content (Mocked)
    const reportContent = `
       <div class="detailSection">
          <div class="sectionTitle">【合规性核查】</div>
          <div style="font-size:13px; color:#333; line-height:2;">
             <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee;">
                <span>1. 抽检比例合规性（要求10%）</span> 
                <span style="color:#27AE60;">✅ 实际比例12% · 通过</span>
             </div>
             <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee;">
                <span>2. 评分依据合规性（GB/T 42755）</span> 
                <span style="color:#27AE60;">✅ 符合标准 · 通过</span>
             </div>
             <div style="display:flex; justify-content:space-between;">
                <span>3. 参与角色合规性</span> 
                <span style="color:#27AE60;">✅ 资质相符 · 通过</span>
             </div>
          </div>
       </div>

       <div class="detailSection" style="margin-top:20px;">
          <div class="sectionTitle">【质量检测明细】</div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px;">
             <div class="statBox" style="background:#f9f9f9; padding:12px; border-radius:6px; text-align:center;">
                <div class="muted">准确率</div>
                <div style="font-size:18px; font-weight:600; color:#27AE60;">96.5%</div>
             </div>
             <div class="statBox" style="background:#f9f9f9; padding:12px; border-radius:6px; text-align:center;">
                <div class="muted">一致性(Kappa)</div>
                <div style="font-size:18px; font-weight:600; color:#2F80ED;">0.88</div>
             </div>
             <div class="statBox" style="background:#f9f9f9; padding:12px; border-radius:6px; text-align:center;">
                <div class="muted">严重错误</div>
                <div style="font-size:18px; font-weight:600; color:#E53E3E;">0</div>
             </div>
          </div>
       </div>
    `;

    // 4. Action Area
    let actionsHTML = '';
    if (isFirst || isSecond) {
      const stageName = isFirst ? '一审' : '二审';
      const color = isFirst ? '#2F80ED' : '#9B59B6';

      actionsHTML = `
         <div style="margin-top:auto; background:#fff; border-top:1px solid #e0e0e0; padding:16px 20px; box-shadow:0 -2px 10px rgba(0,0,0,0.05);">
            <div style="font-weight:600; color:#1E293B; margin-bottom:12px; display:flex; align-items:center; gap:8px;">
               <span style="width:10px; height:10px; border-radius:50%; background:${color};"></span>
               ${stageName}判定操作区
            </div>
            
            <div style="display:flex; gap:16px; margin-bottom:16px;">
               <label style="flex:1; cursor:pointer;">
                  <input type="radio" name="reviewDecision" value="pass" checked hidden>
                  <div class="decisionCard pass" style="padding:16px; border:2px solid #ddd; border-radius:8px; text-align:center; transition:all 0.2s;">
                     <div style="font-size:20px;">✅</div>
                     <div style="font-weight:600; margin-top:4px;">${stageName}通过</div>
                     <div style="font-size:11px; color:#666; margin-top:4px;">${isFirst ? '提交至二审' : '提交至待归档'}</div>
                  </div>
               </label>
               <label style="flex:1; cursor:pointer;">
                  <input type="radio" name="reviewDecision" value="reject" hidden>
                  <div class="decisionCard reject" style="padding:16px; border:2px solid #ddd; border-radius:8px; text-align:center; transition:all 0.2s;">
                     <div style="font-size:20px;">❌</div>
                     <div style="font-weight:600; margin-top:4px;">${stageName}打回</div>
                     <div style="font-size:11px; color:#666; margin-top:4px;">退回质检员整改</div>
                  </div>
               </label>
            </div>
            
            <div id="rejectForm" style="display:none; padding:16px; background:#FFF5F5; border:1px solid #FECACA; border-radius:8px; animation:slideDown 0.3s ease;">
               <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                  <strong style="color:#C53030;">打回原因及整改要求</strong>
                  ${isSecond ? `<label style="font-size:12px; cursor:pointer;"><input type="checkbox" id="agreeOld"> 认同一审异议</label>` : ''}
               </div>
               <select id="rjType" style="width:100%; padding:8px; margin-bottom:8px; border:1px solid #ddd; border-radius:4px;">
                  <option value="">▼ 选择异议类型...</option>
                  <option>抽检比例不达标</option>
                  <option>评分依据引用错误</option>
                  <option>核心质量指标未达阈值</option>
                  <option>报告信息主要字段缺失</option>
                  <option>其他</option>
               </select>
               <textarea id="rjDesc" placeholder="请详细描述整改要求（必填）..." style="width:100%; height:80px; padding:8px; border:1px solid #ddd; border-radius:4px;"></textarea>
            </div>
            
            <div style="text-align:right; margin-top:12px;">
               <button class="btn btnPrimary" id="btnSubmitReview" style="background:${color}; width:200px; padding:10px;">
                  确认提交${stageName}结果
               </button>
            </div>
         </div>
       `;
    } else if (isArchive) {
      actionsHTML = `
         <div style="margin-top:auto; background:#fff; border-top:1px solid #e0e0e0; padding:16px 20px; text-align:right;">
            <button class="btn btnWarning" id="btnArchive">
               归档报告
            </button>
         </div>
       `;
    }

    detailHTML = `
      <div style="height:100%; display:flex; flex-direction:column; overflow:hidden;">
        ${topInfo}
        <div style="flex:1; overflow:auto; padding:20px;">
           ${firstReviewHTML}
           ${reportContent}
        </div>
        ${actionsHTML}
      </div>
    `;
  }

  // Final Layout
  return `
    <div style="display:flex; flex-direction:column; height:100%; background:#f5f5f5;">
       <!-- Top Filter Bar -->
       <div style="background:#fff; border-bottom:1px solid #e0e0e0; padding:12px 20px; display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:12px;">
             <h2 style="font-size:16px; font-weight:700; color:#1E293B; margin:0;">审核任务中心</h2>
             <span class="badge" style="background:#F0F9FF; color:#2F80ED;">双重全流程审核</span>
          </div>
          <div style="display:flex; gap:12px;">
             <select id="rwFilter" style="padding:6px 12px; border:1px solid #ddd; border-radius:4px; font-size:13px; cursor:pointer;">
                <option value="todo" ${state.reportsView.filterStatus === 'todo' ? 'selected' : ''}>我的待办 tasks</option>
                <option value="archive" ${state.reportsView.filterStatus === 'archive' ? 'selected' : ''}>待归档 requests</option>
                <option value="all" ${state.reportsView.filterStatus === 'all' ? 'selected' : ''}>全部 record</option>
             </select>
             <div style="position:relative;">
                <input placeholder="搜索任务ID..." style="padding:6px 12px; border:1px solid #ddd; border-radius:4px; font-size:13px; padding-right:24px;">
             </div>
          </div>
       </div>
       
       <!-- Main Content -->
       <div style="flex:1; display:flex; overflow:hidden;">
          <div style="width:320px; background:#fcfcfc; border-right:1px solid #e0e0e0; display:flex; flex-direction:column;">
             <div style="padding:12px; border-bottom:1px solid #eee; font-size:12px; color:#666;">
                共找到 ${filtered.length} 个任务
             </div>
             <div style="flex:1; overflow:auto; padding:12px;">
                ${listHTML}
             </div>
          </div>
          <div style="flex:1; background:#fff; overflow:hidden;">
             ${detailHTML}
          </div>
       </div>
    </div>
    <style>
      .decisionCard.pass { border-color:#27AE60; background:#f0fff4; color:#27AE60; }
      .decisionCard.reject { border-color:#E53E3E; background:#fff5f5; color:#E53E3E; }
      
      input[value="pass"]:checked + .decisionCard { box-shadow:0 0 0 2px #27AE60; transform:scale(1.02); }
      input[value="reject"]:checked + .decisionCard { box-shadow:0 0 0 2px #E53E3E; transform:scale(1.02); }
      
      input[value="pass"]:not(:checked) + .decisionCard { opacity:0.6; filter:grayscale(1); }
      input[value="reject"]:not(:checked) + .decisionCard { opacity:0.6; filter:grayscale(1); }
      
      .sectionTitle { font-weight:700; color:#1E293B; margin-bottom:12px; border-left:4px solid #2F80ED; padding-left:10px; font-size:14px; }
      @keyframes slideDown { from {opacity:0; transform:translateY(-10px);} to {opacity:1; transform:translateY(0);} }
    </style>
  `;
}

function wireReviewerReportsPage() {
  // Filter Change
  $('#rwFilter')?.addEventListener('change', (e) => {
    state.reportsView.filterStatus = e.target.value;
    renderCenterFlow();
  });

  // Card Select
  $$('.reportCard').forEach(card => card.addEventListener('click', () => {
    state.reportsView.activeReportId = card.getAttribute('data-id');
    renderCenterFlow();
  }));

  // Decision Logic
  const radios = document.getElementsByName('reviewDecision');
  radios.forEach(r => r.addEventListener('change', () => {
    const val = r.value;
    const form = $('#rejectForm');
    if (form) form.style.display = val === 'reject' ? 'block' : 'none';

    // Update style classes manually if needed (CSS :checked handles it)
  }));

  // Submit Review
  $('#btnSubmitReview')?.addEventListener('click', () => {
    const decision = Array.from(radios).find(r => r.checked)?.value;
    if (!decision) return toast('error', '请选择判定结果');

    // Detect stage from text content or ID
    const isSecond = document.body.innerHTML.includes('二审判定操作区');
    const stage = isSecond ? '二审' : '一审';

    if (decision === 'reject') {
      const type = $('#rjType')?.value;
      const desc = $('#rjDesc')?.value;
      if (!type || !desc) return toast('error', '请填写完整打回信息', '异议类型和描述必填');

      toast('success', `${stage}已打回`, '任务已退回至质检员整改');
      // In real app: update mock status to pending_rectification
      openPlatformModal({
        title: '操作完成',
        desc: `已提交${stage}打回意见，任务已流转。`,
        bodyHTML: '<div style="padding:20px; text-align:center;"><button class="btn btnPrimary" onclick="$(\'.modalOverlay\').remove();">确定</button></div>'
      });
    } else {
      toast('success', `${stage}通过`, isSecond ? '已进入待归档' : '已提交至二审审核');
      openPlatformModal({
        title: '操作完成',
        desc: `已提交${stage}通过结论。`,
        bodyHTML: '<div style="padding:20px; text-align:center;"><button class="btn btnPrimary" onclick="$(\'.modalOverlay\').remove();">确定</button></div>'
      });
    }
  });

  // Archive Button
  $('#btnArchive')?.addEventListener('click', () => {
    openPlatformModal({
      title: '归档发布',
      desc: '确认归档此质检报告？',
      bodyHTML: '<div style="padding:20px; text-align:right;"><button class="btn btnSuccess" onclick="toast(\'success\',\'已归档\'); $(\'.modalOverlay\').remove();">确认归档</button></div>'
    });
  });
}

// --- Rectification Module (For Inspector) ---
function buildRectificationHTML() {
  // Mock Rectification Data
  const mockTask = {
    id: 'RF-20260101-001',
    sourceId: 'SH-001',
    stage: '二审打回',
    auditor: '李工程师 (二审)',
    objections: [
      { type: '评分依据缺失', desc: '评分项3.2未关联GB/T 42755-2023' },
      { type: '抽检比例不足', desc: '实际8% < 要求10% (差2%样本)' }
    ]
  };

  return `
     <div style="display:flex; flex-direction:column; height:100%; background:#f5f5f5;">
        <div style="background:#fff; border-bottom:1px solid #e0e0e0; padding:16px 20px;">
           <h2 style="font-size:18px; font-weight:700; color:#1E293B; margin:0;">
              整改任务 · ${mockTask.sourceId}
              <span class="badge danger" style="font-size:12px; margin-left:8px;">${mockTask.stage}</span>
           </h2>
        </div>
        
        <div style="flex:1; padding:20px; overflow:auto;">
           <div class="card">
              <div class="cardHead">
                 <div class="cardTitle">打回信息</div>
                 <div class="cardDesc">审核员：${mockTask.auditor}</div>
              </div>
              <div style="margin-top:12px;">
                 <div style="font-weight:600; margin-bottom:10px; color:#C53030;">异议项清单：</div>
                 ${mockTask.objections.map((o, i) => `
                    <div style="padding:12px; background:#FFF5F5; border:1px solid #FECACA; border-radius:6px; margin-bottom:8px;">
                       <div style="font-weight:600; font-size:13px; color:#9B2C2C;">${i + 1}. ${o.type}</div>
                       <div style="font-size:13px; color:#333; margin-top:4px;">整改要求：${o.desc}</div>
                    </div>
                 `).join('')}
              </div>
           </div>
           
           <div class="card">
              <div class="cardHead">
                 <div class="cardTitle">整改操作</div>
              </div>
              <div style="display:flex; gap:12px; margin-top:12px;">
                 <button class="btn btnSecondary">上传补充抽检材料</button>
                 <button class="btn btnSecondary">修正评分数据</button>
              </div>
              <div class="field" style="margin-top:16px;">
                 <label>整改说明</label>
                 <textarea placeholder="请描述整改完成情况..." style="width:100%; height:100px; padding:10px; border:1px solid #ddd; border-radius:6px;"></textarea>
              </div>
           </div>
        </div>
        
        <div style="background:#fff; border-top:1px solid #e0e0e0; padding:16px 20px; text-align:right;">
           <button class="btn btnPrimary" onclick="toast('success','整改报告已提交','任务已重新提交至审核员'); renderCenterFlow();">
              提交整改报告
           </button>
        </div>
     </div>
   `;
}

function wireRectificationPage() {
  // Simple interactions embedded in onclick for prototype
}
