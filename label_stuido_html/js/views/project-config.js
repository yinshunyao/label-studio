// Project Configuration Module - Task Center Integration
// Supports: Project Settings, Member Management, Review Workflow, Quality Control, Task Rules

// ==================== STATE INITIALIZATION ====================
function ensureProjectConfigState() {
  if (!state.projectConfigStore) {
    state.projectConfigStore = {
      // Current active tab
      activeTab: 'basic',

      // Current project context
      currentProject: 'project_a',

      // Mock Projects Data
      projects: {
        'project_a': {
          id: 'project_a',
          name: '项目A',
          description: 'BIM商业楼数据集建设项目',
          status: 'active',
          estimatedDate: '2024-06-30',
          datasetGroups: ['BIM类数据集'],
          dataStandard: 'BIM构件分类标准',
          qualityBenchmark: '优秀基准数据集',
          members: [
            { id: 'u_001', name: '李四', role: 'project_lead', email: 'lisi@example.com' },
            { id: 'u_002', name: '张三', role: 'annotator', email: 'zhangsan@example.com' },
            { id: 'u_003', name: '王五', role: 'annotator', email: 'wangwu@example.com' },
            { id: 'u_004', name: '赵六', role: 'reviewer', email: 'zhaoliu@example.com' }
          ],
          reviewWorkflow: {
            // Module 1: Basic
            mode: 'sequential', // 'sequential' | 'parallel'
            minReviewers: 2,
            requireApproval: true,
            autoAssign: true,

            // Module 2: Completion
            completionLogic: 'at_least_one', // 'at_least_one' | 'all_pass' | 'sampling'
            samplingRate: 20, // percent

            // Module 3: Rejection
            rejectAction: 'return_to_annotator', // 'return_to_annotator' | 'remove' | 'manual'
            maxCorrections: '2', // '1' | '2' | 'unlimited'
            requireRejectReason: true,

            // Module 4: Scope & Sort
            scopeManualOnly: false,
            scopeCompletedOnly: true,
            sortMode: 'random', // 'id_asc' | 'random'

            // Module 5: Aids
            showConsistency: true,
            showStandardRef: true
          },
          qualityControl: {
            // Module 1: Basic
            minScore: 80,
            samplingRate: 20,
            autoReject: true,
            enableRealTimeCheck: true,

            // Module 2: Overlap (Process)
            overlapCount: 2, // 1 | 2 | 3
            calcConsistency: true,
            consistencyThreshold: 70,

            // Module 3: Benchmark (Capability)
            enableBenchmark: false,
            benchmarkThreshold: 80,
            benchmarkFailAction: 'reduce_task', // 'suspend' | 'reduce_task'

            // Module 4: Weights (Detail)
            weights: {
              'bim_label': 100,
              'dimension': 80,
              'comment': 20
            },

            // Module 5: Low Quality Strategy
            lowQualityAction: 'reassign', // 'reassign' | 'return' | 'manual_review'
            lqReturnLimit: '2', // '1' | '2'

            // Module 6: Workload
            limitWorkload: true,
            maxDailyTasks: 50,
            autoSuspend: true
          },
          taskRules: {
            // Module 1: Basic
            maxTasksPerAnnotator: 10,
            autoDistribute: true,
            allowReassign: true,

            // Module 2: Allocation Strategy
            allocationMode: 'load', // 'load' | 'skill' | 'hybrid'
            allowClaim: false,

            // Module 3: Locking & Timeout
            lockDuration: '6h', // '1h' | '6h' | '24h' | 'custom'
            timeoutAction: 'remind', // 'unlock' | 'remind'
            timeoutThreshold: 24,

            // Module 4: Execution Constraints
            allowSkip: true,
            skipReasonRequired: true,
            allowEmpty: false,
            emptyReasonRequired: false,
            preventModify: true,

            // Module 5: Priority & Skills
            priorityMode: 'fifo', // 'fifo' | 'urgent' | 'complex'
            enableSkillMatch: false,
            defaultSkill: ''
          }
        },
        'project_b': {
          id: 'project_b',
          name: '项目B',
          description: '施工安全隐患识别数据集',
          status: 'active',
          estimatedDate: '2024-08-15',
          datasetGroups: ['施工安全类'],
          dataStandard: '施工安全标签标准',
          qualityBenchmark: '良好基准数据集',
          members: [
            { id: 'u_001', name: '李四', role: 'project_lead', email: 'lisi@example.com' },
            { id: 'u_005', name: '孙七', role: 'annotator', email: 'sunqi@example.com' }
          ],
          reviewWorkflow: {
            mode: 'parallel',
            minReviewers: 1,
            requireApproval: false,
            autoAssign: false,
            completionLogic: 'at_least_one',
            samplingRate: 100,
            rejectAction: 'manual',
            maxCorrections: '1',
            requireRejectReason: false,
            scopeManualOnly: false,
            scopeCompletedOnly: true,
            sortMode: 'id_asc',
            showConsistency: false,
            showStandardRef: true
          },
          qualityControl: {
            minScore: 85,
            autoReject: false,
            samplingRate: 30,
            enableRealTimeCheck: false
          },
          taskRules: {
            maxTasksPerAnnotator: 5,
            autoDistribute: false,
            priorityMode: 'priority',
            allowReassign: false
          }
        }
      }
    };
  }
}

// ==================== MAIN BUILD FUNCTION ====================
function buildProjectConfigHTML() {
  ensureProjectConfigState();
  const store = state.projectConfigStore;
  const project = store.projects[store.currentProject];
  const role = state.currentUser?.role || 'annotator';
  const isProjectLead = role === 'admin' || role === 'qc' || role === 'project_lead';

  if (!isProjectLead) {
    return `
      <div style="display:flex;align-items:center;justify-content:center;height:400px;flex-direction:column;gap:16px;">
        <div style="font-size:48px;opacity:0.3;">🔒</div>
        <div style="font-size:18px;font-weight:600;color:#64748B;">无项目配置权限</div>
        <div style="font-size:14px;color:#94A3B8;">仅项目负责人可访问此页面</div>
        <button class="btn btnPrimary" onclick="state.flow='tasks';state.tasksTab='list';setDirty(true);renderAll()">返回任务列表</button>
      </div>
    `;
  }

  const tabTitles = {
    'basic': '基础信息',
    'members': '成员管理',
    'workflow': '审核流程配置',
    'quality': '质量管控',
    'rules': '任务规则配置'
  };

  return `
    <div class="projectConfigPage" style="height:100%;display:flex;flex-direction:column;background:#F8FAFC;">
      <!-- Page Header with Operation Buttons -->
      <div style="background:#fff;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h2 style="margin:0 0 8px;font-size:24px;font-weight:700;color:#1E293B;">
              ${tabTitles[store.activeTab] || '项目配置'}
            </h2>
            <p style="margin:0;font-size:14px;color:#64748B;">${project.name} · ${project.description}</p>
          </div>
          <div style="display:flex;gap:12px;align-items:center;">
            <button class="btn btnPrimary" onclick="saveProjectConfig()">保存配置</button>
            <button class="btn btnSecondary" onclick="resetProjectConfig()">重置配置</button>
            <button class="btn btnSecondary" onclick="previewProjectRules()">预览规则</button>
            <button class="btn btnSecondary" onclick="exportProjectConfig()">导出配置模板</button>
            <button class="btn btnSecondary" onclick="importProjectConfig()">导入配置</button>
          </div>
        </div>
      </div>

      <!-- Tab Content -->
      <div style="flex:1;overflow-y:auto;padding:24px;">
        ${buildTabContent(store.activeTab, project)}
      </div>
    </div>
  `;
}

// ==================== TAB CONTENT BUILDERS ====================
function buildTabContent(tab, project) {
  switch (tab) {
    case 'basic':
      return buildBasicInfoTab(project);
    case 'members':
      return buildMembersTab(project);
    case 'workflow':
      return buildWorkflowTab(project);
    case 'quality':
      return buildQualityTab(project);
    case 'rules':
      return buildRulesTab(project);
    default:
      return '<div>未知标签页</div>';
  }
}

// Tab 1: Basic Info
function buildBasicInfoTab(project) {
  return `
    <div class="configSection">
      <h3 style="margin:0 0 20px;font-size:16px;font-weight:700;color:#1E293B;">1. 项目基本信息</h3>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;margin-bottom:32px;">
        <div>
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">项目名称</label>
          <input type="text" value="${project.name}" disabled style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;background:#F8FAFC;color:#94A3B8;" />
        </div>
        <div>
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">项目状态</label>
          <select id="projectStatus" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;">
            <option value="preparing" ${project.status === 'preparing' ? 'selected' : ''}>筹备中</option>
            <option value="active" ${project.status === 'active' ? 'selected' : ''}>执行中</option>
            <option value="paused" ${project.status === 'paused' ? 'selected' : ''}>暂停</option>
            <option value="completed" ${project.status === 'completed' ? 'selected' : ''}>已完成</option>
          </select>
        </div>
        <div style="grid-column:1/3;">
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">项目描述</label>
          <textarea id="projectDesc" rows="3" placeholder="填写项目核心目标、数据类型等信息" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;resize:vertical;">${project.description}</textarea>
        </div>
        <div>
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">预计完成时间</label>
          <input type="date" id="projectEstimatedDate" value="${project.estimatedDate}" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;" />
        </div>
      </div>

      <h3 style="margin:32px 0 20px;font-size:16px;font-weight:700;color:#1E293B;">2. 关联资源（从数据资产模块复用）</h3>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;">
        <div>
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">关联数据集分组</label>
          <select id="projectDatasetGroups" multiple style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;min-height:100px;">
            <option value="BIM类数据集" ${project.datasetGroups.includes('BIM类数据集') ? 'selected' : ''}>BIM类数据集</option>
            <option value="施工安全类" ${project.datasetGroups.includes('施工安全类') ? 'selected' : ''}>施工安全类</option>
            <option value="通用类" ${project.datasetGroups.includes('通用类') ? 'selected' : ''}>通用类</option>
          </select>
          <div style="font-size:12px;color:#94A3B8;margin-top:4px;">按住Ctrl/Cmd可多选</div>
        </div>
        <div>
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">关联数据标准</label>
          <select id="projectDataStandard" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;">
            <option value="BIM构件分类标准" ${project.dataStandard === 'BIM构件分类标准' ? 'selected' : ''}>BIM构件分类标准</option>
            <option value="施工安全标签标准" ${project.dataStandard === '施工安全标签标准' ? 'selected' : ''}>施工安全标签标准</option>
            <option value="数据格式规范标准" ${project.dataStandard === '数据格式规范标准' ? 'selected' : ''}>数据格式规范标准</option>
          </select>
        </div>
        <div style="grid-column:1/3;">
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">关联质量基准</label>
          <select id="projectQualityBenchmark" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;">
            <option value="优秀基准数据集" ${project.qualityBenchmark === '优秀基准数据集' ? 'selected' : ''}>优秀基准数据集（质量分≥90）</option>
            <option value="良好基准数据集" ${project.qualityBenchmark === '良好基准数据集' ? 'selected' : ''}>良好基准数据集（质量分80-89）</option>
            <option value="标准基准数据集" ${project.qualityBenchmark === '标准基准数据集' ? 'selected' : ''}>标准基准数据集（质量分70-79）</option>
          </select>
        </div>
      </div>
    </div>
  `;
}

// Tab 2: Members
function buildMembersTab(project) {
  const roleMap = {
    'project_lead': '项目负责人',
    'annotator': '标注员',
    'reviewer': '审核员',
    'qc': '质检员'
  };

  const rows = project.members.map(m => `
    <tr>
      <td><input type="checkbox" /></td>
      <td>
        <div style="font-weight:600;color:#1E293B;">${m.name}</div>
        <div style="font-size:12px;color:#94A3B8;">${m.email}</div>
      </td>
      <td><span class="badge" style="background:#EBF5FF;color:#2F80ED;padding:4px 10px;border-radius:6px;font-size:12px;">${roleMap[m.role]}</span></td>
      <td>${m.id}</td>
      <td>
        <div style="display:flex;gap:12px;">
          <button class="btnLink" onclick="editProjectMember('${m.id}')">编辑</button>
          <button class="btnLink" onclick="removeProjectMember('${m.id}')" style="color:#E53E3E;">移除</button>
        </div>
      </td>
    </tr>
  `).join('');

  return `
    <div class="configSection">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <h3 style="margin:0;font-size:16px;font-weight:700;color:#1E293B;">项目成员列表</h3>
        <button class="btn btnPrimary" onclick="addProjectMember()">添加成员</button>
      </div>
      
      <table class="table">
        <thead>
          <tr>
            <th style="width:40px;"><input type="checkbox" /></th>
            <th>成员信息</th>
            <th>角色</th>
            <th>用户ID</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="margin-top:24px;padding:16px;background:#F8FAFC;border-radius:6px;border:1px solid #E2E8F0;">
        <h4 style="margin:0 0 12px;font-size:14px;font-weight:600;color:#1E293B;">角色权限说明</h4>
        <ul style="margin:0;padding-left:20px;font-size:13px;color:#64748B;line-height:1.8;">
          <li><strong>项目负责人</strong>：完整配置权限，可管理成员、审核流程、质量规则</li>
          <li><strong>标注员</strong>：执行标注任务，无配置权限</li>
          <li><strong>审核员</strong>：执行审核任务，可查看质量报告</li>
          <li><strong>质检员</strong>：执行质量检查，可查看所有任务数据</li>
        </ul>
      </div>
    </div>
  `;
}

// Tab 3: Workflow
function buildWorkflowTab(project) {
  const wf = project.reviewWorkflow;

  // Helpers for checking state
  const isSampling = wf.completionLogic === 'sampling';
  const isReturn = wf.rejectAction === 'return_to_annotator';

  return `
    <div class="configSection">
      <!-- Module 1: Basic Rules -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          1. 审核基础规则
        </h3>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;">
          <div>
            <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">审核模式</label>
            <select id="wf_mode" class="formSelect" onchange="updateWorkflowHint()">
              <option value="sequential" ${wf.mode === 'sequential' ? 'selected' : ''}>顺序审核（一个审核员完成后进入下一个）</option>
              <option value="parallel" ${wf.mode === 'parallel' ? 'selected' : ''}>并行审核（多个审核员同时审核）</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">最少审核人数</label>
            <div style="display:flex;align-items:center;border:1px solid #E2E8F0;border-radius:4px;overflow:hidden;width:120px;">
              <button onclick="adjustInput('wf_minReviewers', -1)" style="border:none;background:#F8FAFC;padding:8px 12px;cursor:pointer;border-right:1px solid #E2E8F0;">-</button>
              <input type="number" id="wf_minReviewers" value="${wf.minReviewers}" min="1" max="10" style="border:none;flex:1;text-align:center;font-size:13px;outline:none;" onchange="validateMinReviewers(this)"/>
              <button onclick="adjustInput('wf_minReviewers', 1)" style="border:none;background:#F8FAFC;padding:8px 12px;cursor:pointer;border-left:1px solid #E2E8F0;">+</button>
            </div>
          </div>
          <div style="grid-column:1/3;display:flex;gap:24px;">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" id="wf_requireApproval" ${wf.requireApproval ? 'checked' : ''} style="accent-color:#2F80ED;" />
              <span style="font-size:13px;color:#475569;">需要项目负责人最终批准</span>
            </label>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" id="wf_autoAssign" ${wf.autoAssign ? 'checked' : ''} style="accent-color:#2F80ED;" />
              <span style="font-size:13px;color:#475569;">自动分配审核员</span>
            </label>
          </div>
        </div>
      </div>
      
      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 2: Completion Conditions -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          2. 审核完成条件
        </h3>
        <div style="display:flex;flex-direction:column;gap:12px;">
           <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="radio" name="wf_completion" value="at_least_one" ${wf.completionLogic === 'at_least_one' ? 'checked' : ''} onchange="toggleSamplingInput(false)" style="accent-color:#2F80ED;" />
              <span style="font-size:13px;color:#1E293B;">满足最少审核人数且至少1个标注通过即完成（默认）</span>
            </label>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="radio" name="wf_completion" value="all_pass" ${wf.completionLogic === 'all_pass' ? 'checked' : ''} onchange="toggleSamplingInput(false)" style="accent-color:#2F80ED;" />
              <span style="font-size:13px;color:#1E293B;">所有标注均通过审核才完成 <span style="color:#64748B;font-size:12px;">（适合高严格度场景）</span></span>
            </label>
            <div style="display:flex;align-items:center;gap:8px;">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="radio" name="wf_completion" value="sampling" ${wf.completionLogic === 'sampling' ? 'checked' : ''} onchange="toggleSamplingInput(true)" style="accent-color:#2F80ED;" />
                <span style="font-size:13px;color:#1E293B;">按比例抽检审核</span>
              </label>
              <div id="wf_samplingContainer" style="display:${isSampling ? 'flex' : 'none'};align-items:center;gap:6px;margin-left:8px;">
                 <span style="font-size:13px;color:#64748B;white-space:nowrap;">抽检</span>
                 <input type="number" id="wf_samplingRate" value="${wf.samplingRate}" min="1" max="100" style="width:50px;padding:4px;text-align:center;border:1px solid #E2E8F0;border-radius:4px;font-size:13px;" />
                 <span style="font-size:13px;color:#64748B;white-space:nowrap;">% 任务</span>
              </div>
            </div>
        </div>
      </div>

      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 3: Rejection/Correction Strategy -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          3. 拒绝/整改策略
        </h3>
        <div style="margin-bottom:16px;">
          <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">审核不通过后处理</label>
          <div style="display:flex;gap:16px;align-items:center;">
            <select id="wf_rejectAction" class="formSelect" onchange="toggleCorrectionLimit(this.value)" style="width:240px;">
              <option value="return_to_annotator" ${wf.rejectAction === 'return_to_annotator' ? 'selected' : ''}>打回原标注员整改</option>
              <option value="remove" ${wf.rejectAction === 'remove' ? 'selected' : ''}>从标注队列移除（标记不通过）</option>
              <option value="manual" ${wf.rejectAction === 'manual' ? 'selected' : ''}>审核员自主选择</option>
            </select>
            
            <div id="wf_correctionLimit" style="display:${isReturn ? 'flex' : 'none'};align-items:center;gap:8px;">
               <label style="font-size:13px;color:#64748B;white-space:nowrap;">整改次数限制：</label>
               <select id="wf_maxCorrections" style="padding:6px;border:1px solid #E2E8F0;border-radius:4px;font-size:13px;">
                  <option value="1" ${wf.maxCorrections === '1' ? 'selected' : ''}>1次</option>
                  <option value="2" ${wf.maxCorrections === '2' ? 'selected' : ''}>2次</option>
                  <option value="unlimited" ${wf.maxCorrections === 'unlimited' ? 'selected' : ''}>不限</option>
               </select>
            </div>
          </div>
        </div>
        <div>
           <label style="display:flex;align-items:center;gap:8px;cursor:pointer;" title="审核员拒绝标注时，需填写具体整改依据，便于标注员修正">
             <input type="checkbox" id="wf_requireRejectReason" ${wf.requireRejectReason ? 'checked' : ''} style="accent-color:#2F80ED;" />
             <span style="font-size:13px;color:#475569;">拒绝时必须填写整改原因 <span style="font-size:12px;color:#94A3B8;">（强制约束）</span></span>
           </label>
        </div>
      </div>
      
      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 4 & 5: Scope & Aids (Grid Layout) -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;">
        <!-- Module 4 -->
        <div>
           <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
            <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
            4. 审核任务范围与排序
          </h3>
          <div style="margin-bottom:12px;">
             <div style="font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">审核任务范围</div>
             <div style="display:flex;flex-direction:column;gap:8px;">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                  <input type="checkbox" ${wf.scopeManualOnly ? 'checked' : ''} style="accent-color:#2F80ED;" />
                  <span style="font-size:13px;">仅审核手动分配的任务</span>
                </label>
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                  <input type="checkbox" ${wf.scopeCompletedOnly ? 'checked' : ''} style="accent-color:#2F80ED;" />
                  <span style="font-size:13px;">仅审核已完成标注的任务</span>
                </label>
             </div>
          </div>
          <div>
             <div style="font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">审核任务排序</div>
             <div style="display:flex;gap:16px;">
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="radio" name="wf_sort" value="id_asc" ${wf.sortMode === 'id_asc' ? 'checked' : ''} style="accent-color:#2F80ED;" />
                  <span style="font-size:13px;">按任务ID升序</span>
                </label>
                <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="radio" name="wf_sort" value="random" ${wf.sortMode === 'random' ? 'checked' : ''} style="accent-color:#2F80ED;" />
                  <span style="font-size:13px;">随机排序</span>
                </label>
             </div>
          </div>
        </div>
        
        <!-- Module 5 -->
        <div>
           <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
            <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
            5. 审核辅助参考
          </h3>
           <div style="display:flex;flex-direction:column;gap:10px;">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" ${wf.showConsistency ? 'checked' : ''} style="accent-color:#2F80ED;" />
                <span style="font-size:13px;">显示多标注员的一致性差异</span>
              </label>
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" ${wf.showStandardRef ? 'checked' : ''} style="accent-color:#2F80ED;" />
                <span style="font-size:13px;">显示数据标准参考示例</span>
              </label>
           </div>
        </div>
      </div>

      <!-- Hint Area -->
      <div id="wf_hintArea" style="margin-top:32px;padding:16px;background:#F1F5F9;border-radius:6px;border-left:4px solid #2F80ED;transition:all 0.2s ease;">
        <h4 style="margin:0 0 6px;font-size:13px;font-weight:700;color:#334155;">💡 配置建议</h4>
        <p id="wf_hintText" style="margin:0;font-size:13px;color:#64748B;line-height:1.6;"></p>
      </div>
    </div>
    
    <style>
    .formSelect {
        padding: 8px 12px;
        border: 1px solid #E2E8F0;
        border-radius: 4px;
        font-size: 13px;
        color: #1E293B;
        background: #fff;
        width: 100%;
        outline: none;
    }
    .formSelect:hover { border-color: #CBD5E1; }
    .formSelect:focus { border-color: #2F80ED; }
    </style>
  `;
}

// Tab 4: Quality Control
function buildQualityTab(project) {
  const qc = project.qualityControl;

  // Helpers
  const weights = qc.weights || { 'label': 100 };
  const isBenchmarkEnabled = qc.enableBenchmark;
  const isLowQualityReassign = qc.lowQualityAction === 'reassign' || qc.lowQualityAction === 'return';

  return `
    <div class="configSection">
      <!-- Module 1: Basic Quality Rules -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          1. 基础质量规则
        </h3>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;">
          <div>
            <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">最低质量分数</label>
            <input type="number" id="qc_minScore" value="${qc.minScore}" min="0" max="100" class="formInput" />
            <div style="font-size:12px;color:#94A3B8;margin-top:4px;">低于此分数的任务将被标记为不合格</div>
          </div>
          <div>
            <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">抽样检查比例</label>
            <div style="display:flex;align-items:center;gap:6px;">
                <input type="number" id="qc_samplingRate" value="${qc.samplingRate}" min="0" max="100" class="formInput" style="width:80px;" />
                <span style="font-size:13px;color:#64748B;">%</span>
            </div>
            <div style="font-size:12px;color:#94A3B8;margin-top:4px;">随机抽取的任务比例进行质量检查</div>
          </div>
        </div>
      </div>

      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 2: Annotation Overlap (Process) -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          2. 标注重叠配置
        </h3>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;">
           <div>
              <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">单个任务分配标注员数量</label>
              <select id="qc_overlapCount" class="formSelect">
                  <option value="1" ${qc.overlapCount === 1 ? 'selected' : ''}>1人</option>
                  <option value="2" ${qc.overlapCount === 2 ? 'selected' : ''}>2人</option>
                  <option value="3" ${qc.overlapCount === 3 ? 'selected' : ''}>3人</option>
              </select>
           </div>
           
           <div style="grid-column:1/3;">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:12px;">
                 <input type="checkbox" id="qc_calcConsistency" ${qc.calcConsistency ? 'checked' : ''} style="accent-color:#2F80ED;" onchange="toggleConsistency(this.checked)" />
                 <span style="font-size:13px;color:#1E293B;">计算标注一致性 <span style="color:#64748B;font-size:12px;">（如BIM构件标注重叠度、标签匹配度）</span></span>
              </label>
              
              <div id="qc_consistencyContainer" style="display:${qc.calcConsistency ? 'block' : 'none'};padding-left:24px;">
                  <div style="display:flex;align-items:center;gap:8px;">
                     <span style="font-size:13px;color:#64748B;white-space:nowrap;">一致性阈值：</span>
                     <input type="number" id="qc_consistencyThreshold" value="${qc.consistencyThreshold}" min="0" max="100" class="formInput" style="width:80px;" oninput="validateRange(this)"/>
                     <span style="font-size:13px;color:#64748B;">%</span>
                  </div>
                  <div style="font-size:12px;color:#94A3B8;margin-top:4px;">低于该值标记为“低一致性任务”</div>
              </div>
           </div>
        </div>
      </div>
      
      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 3: Benchmark Evaluation (Capability) -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          3. 标注员基准评估
        </h3>
        <div>
           <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:12px;">
              <input type="checkbox" id="qc_enableBenchmark" ${isBenchmarkEnabled ? 'checked' : ''} style="accent-color:#2F80ED;" onchange="toggleBenchmark(this.checked)" />
              <span style="font-size:13px;color:#1E293B;">启用基准评估 <span style="color:#64748B;font-size:12px;">（需先在「基础信息」关联质量基准库）</span></span>
           </label>
           
           <div id="qc_benchmarkContainer" style="display:${isBenchmarkEnabled ? 'grid' : 'none'};grid-template-columns:repeat(2,1fr);gap:20px;padding-left:24px;">
               <div>
                  <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">基准达标阈值</label>
                  <div style="display:flex;align-items:center;gap:6px;">
                      <input type="number" value="${qc.benchmarkThreshold}" min="0" max="100" class="formInput" style="width:80px;" oninput="validateRange(this)"/>
                      <span style="font-size:13px;color:#64748B;">%</span>
                  </div>
               </div>
               <div>
                  <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">不达标处理</label>
                  <div style="display:flex;gap:12px;">
                      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;" title="标注员基准评估不达标后，将无法接收新任务">
                          <input type="radio" name="qc_benchmarkAction" value="suspend" ${qc.benchmarkFailAction === 'suspend' ? 'checked' : ''} />
                          <span style="font-size:13px;">暂停标注权限</span>
                      </label>
                      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                          <input type="radio" name="qc_benchmarkAction" value="reduce_task" ${qc.benchmarkFailAction === 'reduce_task' ? 'checked' : ''} />
                          <span style="font-size:13px;">减少任务分配量</span>
                      </label>
                  </div>
               </div>
           </div>
        </div>
      </div>

      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 4: Quality Weights (Detail) -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          4. 质量权重配置
        </h3>
        <p style="font-size:12px;color:#64748B;margin-bottom:12px;">设置各标注维度的质量评分权重（总和需为100%）</p>
        <div style="background:#F8FAFC;padding:16px;border-radius:6px;border:1px solid #E2E8F0;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:12px;">
                <div>
                   <label style="font-size:13px;color:#475569;margin-bottom:4px;display:block;">BIM构件标签</label>
                   <div style="position:relative;">
                       <input type="number" class="weightInput formInput" data-label="BIM构件标签" value="100" min="0" style="padding-right:24px;" oninput="calculateTotalWeight()" />
                       <span style="position:absolute;right:8px;top:8px;font-size:12px;color:#94A3B8;">%</span>
                   </div>
                </div>
                <div>
                   <label style="font-size:13px;color:#475569;margin-bottom:4px;display:block;">构件尺寸标注</label>
                   <div style="position:relative;">
                       <input type="number" class="weightInput formInput" data-label="构件尺寸标注" value="80" min="0" style="padding-right:24px;" oninput="calculateTotalWeight()" />
                       <span style="position:absolute;right:8px;top:8px;font-size:12px;color:#94A3B8;">%</span>
                   </div>
                </div>
                <div>
                   <label style="font-size:13px;color:#475569;margin-bottom:4px;display:block;">备注信息</label>
                   <div style="position:relative;">
                       <input type="number" class="weightInput formInput" data-label="备注" value="20" min="0" style="padding-right:24px;" oninput="calculateTotalWeight()" />
                       <span style="position:absolute;right:8px;top:8px;font-size:12px;color:#94A3B8;">%</span>
                   </div>
                </div>
            </div>
            <div id="qc_weightError" style="font-size:12px;color:#DC2626;display:none;">⚠️ 权重总和需为 100% (当前: <span id="qc_currentTotal">0</span>%)</div>
        </div>
      </div>

      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 5 & 6 -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;">
        <!-- Module 5: Low Quality Strategy -->
        <div>
           <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
            <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
            5. 低质量任务处理
          </h3>
           <div style="margin-bottom:12px;">
              <div style="font-size:13px;color:#64748B;margin-bottom:8px;">针对“低一致性/低于最低分数”的任务：</div>
              <div style="display:flex;flex-direction:column;gap:10px;">
                 <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="radio" name="qc_lqAction" value="reassign" ${qc.lowQualityAction === 'reassign' ? 'checked' : ''} />
                    <span style="font-size:13px;">自动分配额外标注员重新标注</span>
                 </label>
                 <div style="display:flex;align-items:center;gap:8px;">
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                        <input type="radio" name="qc_lqAction" value="return" ${qc.lowQualityAction === 'return' ? 'checked' : ''} />
                        <span style="font-size:13px;">打回原标注员整改</span>
                    </label>
                    <select style="padding:4px;border:1px solid #E2E8F0;border-radius:4px;font-size:12px;">
                        <option value="1">1次</option>
                        <option value="2" selected>2次</option>
                    </select>
                 </div>
                 <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                    <input type="radio" name="qc_lqAction" value="manual_review" ${qc.lowQualityAction === 'manual_review' ? 'checked' : ''} />
                    <span style="font-size:13px;">标记为“待人工复核”</span>
                 </label>
              </div>
           </div>
        </div>
        
        <!-- Module 6: Workload Limits -->
        <div>
           <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
            <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
            6. 标注员任务量限制
          </h3>
           <div>
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:12px;">
                 <input type="checkbox" id="qc_limitWorkload" ${qc.limitWorkload ? 'checked' : ''} style="accent-color:#2F80ED;" onchange="toggleWorkloadInput(this.checked)" />
                 <span style="font-size:13px;color:#1E293B;">限制单个标注员的任务量</span>
              </label>
              
              <div id="qc_workloadContainer" style="display:${qc.limitWorkload ? 'block' : 'none'};padding-left:24px;">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                     <span style="font-size:13px;color:#64748B;white-space:nowrap;">每日最多任务数：</span>
                     <input type="number" value="${qc.maxDailyTasks}" min="1" class="formInput" style="width:80px;" oninput="validateInt(this)"/>
                  </div>
                  <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                     <input type="checkbox" checked style="accent-color:#2F80ED;" />
                     <span style="font-size:13px;color:#64748B;">达限后自动暂停分配新任务</span>
                  </label>
              </div>
           </div>
        </div>
      </div>

      <!-- Hints -->
      <div style="margin-top:32px;padding:16px;background:#FEF2F2;border-radius:6px;border:1px solid #FCA5A5;">
        <h4 style="margin:0 0 8px;font-size:14px;font-weight:600;color:#DC2626;">⚠️ 重要提示</h4>
        <div style="font-size:13px;color:#991B1B;line-height:1.6;display:flex;flex-direction:column;gap:4px;">
           <div>• 质量管控规则将应用于该项目的所有任务。修改后，仅对新创建的任务生效。</div>
           <div>• 启用基准评估前，需先在「基础信息」中关联质量基准库。</div>
        </div>
      </div>
    </div>
    
    <style>
    .formInput {
        padding: 8px 12px;
        border: 1px solid #E2E8F0;
        border-radius: 4px;
        font-size: 13px;
        color: #1E293B;
        outline: none;
    }
    .formInput:focus { border-color: #2F80ED; }
    .formSelect {
        padding: 8px 12px;
        border: 1px solid #E2E8F0;
        border-radius: 4px;
        font-size: 13px;
        width: 100%;
        color: #1E293B;
        outline: none;
    }
    </style>
  `;
}

// Tab 5: Task Rules
function buildRulesTab(project) {
  const rules = project.taskRules;

  return `
    <div class="configSection">
      <!-- Module 1: Basic Rules -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          1. 基础任务规则
        </h3>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:20px;">
           <div>
              <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">单个标注员最大任务数</label>
              <input type="number" id="tr_maxTasks" value="${rules.maxTasksPerAnnotator}" min="1" max="100" class="formInput" />
              <div style="font-size:12px;color:#94A3B8;margin-top:4px;">防止任务过度集中</div>
           </div>
           <div style="display:flex;flex-direction:column;gap:12px;justify-content:center;">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                 <input type="checkbox" ${rules.autoDistribute ? 'checked' : ''} style="accent-color:#2F80ED;" />
                 <span style="font-size:13px;color:#1E293B;">自动分配任务</span>
              </label>
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                 <input type="checkbox" ${rules.allowReassign ? 'checked' : ''} style="accent-color:#2F80ED;" />
                 <span style="font-size:13px;color:#1E293B;">允许任务重新分配</span>
              </label>
           </div>
        </div>
      </div>
      
      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 2: Allocation Strategy -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          2. 任务分配策略
        </h3>
        <div style="display:flex;flex-direction:column;gap:10px;">
           <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="radio" name="tr_allocMode" value="load" ${rules.allocationMode === 'load' ? 'checked' : ''} />
              <span style="font-size:13px;color:#1E293B;">按标注员负载分配 <span style="color:#64748B;font-size:12px;">（优先分配给任务少的）</span></span>
           </label>
           <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="radio" name="tr_allocMode" value="skill" ${rules.allocationMode === 'skill' ? 'checked' : ''} />
              <span style="font-size:13px;color:#1E293B;">按技能标签匹配 <span style="color:#64748B;font-size:12px;">（仅分配给有对应技能的标注员）</span></span>
           </label>
           <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="radio" name="tr_allocMode" value="hybrid" ${rules.allocationMode === 'hybrid' ? 'checked' : ''} />
              <span style="font-size:13px;color:#1E293B;">手动+自动混合分配</span>
           </label>
           <div style="margin-top:8px;">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                 <input type="checkbox" ${rules.allowClaim ? 'checked' : ''} style="accent-color:#2F80ED;" />
                 <span style="font-size:13px;color:#1E293B;">允许标注员抢任务 <span style="color:#64748B;font-size:12px;">（开放任务池）</span></span>
              </label>
           </div>
        </div>
      </div>
      
      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 3: Locking & Timeout -->
      <div style="margin-bottom:24px;">
        <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
          <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
          3. 任务锁定与超时
        </h3>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:30px;">
           <div>
              <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">自动锁定时长</label>
              <select class="formSelect">
                  <option value="1h" ${rules.lockDuration === '1h' ? 'selected' : ''}>1小时</option>
                  <option value="6h" ${rules.lockDuration === '6h' ? 'selected' : ''}>6小时</option>
                  <option value="24h" ${rules.lockDuration === '24h' ? 'selected' : ''}>24小时</option>
                  <option value="custom">自定义</option>
              </select>
              <div style="font-size:12px;color:#94A3B8;margin-top:4px;">防止多标注员同时编辑</div>
           </div>
           
           <div>
              <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">超时处理</label>
              <div style="display:flex;gap:12px;margin-bottom:8px;">
                 <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                    <input type="radio" name="tr_timeout" value="unlock" ${rules.timeoutAction === 'unlock' ? 'checked' : ''} />
                    <span style="font-size:13px;">自动解锁重分</span>
                 </label>
                 <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                    <input type="radio" name="tr_timeout" value="remind" ${rules.timeoutAction === 'remind' ? 'checked' : ''} />
                    <span style="font-size:13px;">仅提醒</span>
                 </label>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                 <span style="font-size:13px;color:#64748B;">阈值：</span>
                 <input type="number" value="${rules.timeoutThreshold}" class="formInput" style="width:60px;" oninput="validateInt(this)" />
                 <span style="font-size:13px;color:#64748B;">小时</span>
              </div>
           </div>
        </div>
      </div>
      
      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 4: Constraints -->
      <div style="margin-bottom:24px;">
           <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
            <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
            4. 任务执行约束
          </h3>
           <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;max-width:500px;">
                 <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                    <input type="checkbox" id="tr_allowSkip" ${rules.allowSkip ? 'checked' : ''} onchange="toggleReasonInput('tr_skipReason', this.checked)" style="accent-color:#2F80ED;" />
                    <span style="font-size:13px;">允许跳过任务</span>
                 </label>
                 <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                    <input type="checkbox" id="tr_skipReason" ${rules.skipReasonRequired ? 'checked' : ''} ${!rules.allowSkip ? 'disabled' : ''} style="accent-color:#2F80ED;" />
                    <span style="font-size:13px;${!rules.allowSkip ? 'color:#CBD5E1' : ''}">填写理由</span>
                 </label>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;max-width:500px;">
                 <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                    <input type="checkbox" id="tr_allowEmpty" ${rules.allowEmpty ? 'checked' : ''} onchange="toggleReasonInput('tr_emptyReason', this.checked)" style="accent-color:#2F80ED;" />
                    <span style="font-size:13px;">允许空标注</span>
                 </label>
                 <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                    <input type="checkbox" id="tr_emptyReason" ${rules.emptyReasonRequired ? 'checked' : ''} ${!rules.allowEmpty ? 'disabled' : ''} style="accent-color:#2F80ED;" />
                    <span style="font-size:13px;${!rules.allowEmpty ? 'color:#CBD5E1' : ''}">填写理由</span>
                 </label>
              </div>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-top:8px;" title="提交后不可修改，需走审核流程">
                 <input type="checkbox" ${rules.preventModify ? 'checked' : ''} style="accent-color:#2F80ED;" />
                 <span style="font-size:13px;">禁止修改已提交的任务</span>
              </label>
           </div>
      </div>
      
      <div class="divider" style="height:1px;background:#E2E8F0;border-bottom:1px dashed #CBD5E1;margin:24px 0;"></div>

      <!-- Module 5: Skills & Priority -->
      <div>
           <h3 style="margin:0 0 16px;font-size:14px;font-weight:700;color:#1E293B;display:flex;align-items:center;">
            <span style="display:inline-block;width:4px;height:14px;background:#2F80ED;margin-right:8px;border-radius:2px;"></span>
            5. 优先级与技能
          </h3>
           <div style="margin-bottom:16px;max-width:500px;">
              <label style="display:block;font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">任务优先级</label>
              <select id="tr_priority" class="formSelect">
                  <option value="fifo" ${rules.priorityMode === 'fifo' ? 'selected' : ''}>先进先出 (FIFO)</option>
                  <option value="urgent" ${rules.priorityMode === 'urgent' ? 'selected' : ''}>按任务紧急度</option>
                  <option value="complex" ${rules.priorityMode === 'complex' ? 'selected' : ''}>按任务复杂度</option>
              </select>
           </div>
           <div>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-bottom:8px;">
                 <input type="checkbox" id="tr_enableSkill" ${rules.enableSkillMatch ? 'checked' : ''} onchange="toggleSkillInput(this.checked)" style="accent-color:#2F80ED;" />
                 <span style="font-size:13px;font-weight:600;color:#64748B;">启用技能标签匹配</span>
              </label>
              <div id="tr_skillContainer" style="display:${rules.enableSkillMatch ? 'block' : 'none'};padding-left:22px;max-width:500px;">
                 <input type="text" value="${rules.defaultSkill}" placeholder="如：BIM构件标注" class="formInput" style="width:100%;" onblur="validateSkillTag(this)" />
              </div>
           </div>
      </div>

      <!-- Hints -->
      <div style="margin-top:32px;padding:16px;background:#FEF2F2;border-radius:6px;border:1px solid #FCA5A5;">
        <h4 style="margin:0 0 8px;font-size:14px;font-weight:600;color:#DC2626;">⚠️ 重要提示</h4>
        <p style="margin:0;font-size:13px;color:#991B1B;line-height:1.6;">
           启用“技能标签匹配”前，需先在「成员管理」中给标注员配置对应技能标签。
        </p>
      </div>
    </div>
  `;
}



// ==================== WIRING ====================
// ==================== WIRING ====================
function wireProjectConfigPage() {
  // Initial Hint Update
  if (document.getElementById('wf_mode')) {
    updateWorkflowHint();
  }
}

// ==================== INTERACTIVE HELPERS ====================
window.toggleSamplingInput = function (show) {
  const container = document.getElementById('wf_samplingContainer');
  if (container) {
    container.style.display = show ? 'flex' : 'none';
    if (show) {
      const hint = document.getElementById('wf_hintText');
      if (hint) hint.innerHTML = '抽检模式下，仅需完成抽检任务的审核即可视为项目环节完成。适合快速流转场景。';
    } else {
      updateWorkflowHint();
    }
  }
};

window.toggleCorrectionLimit = function (val) {
  const el = document.getElementById('wf_correctionLimit');
  if (el) {
    el.style.display = (val === 'return_to_annotator') ? 'flex' : 'none';
  }
};

window.adjustInput = function (id, delta) {
  const input = document.getElementById(id);
  if (input) {
    let v = parseInt(input.value) || 0;
    v += delta;
    if (v < 1) v = 1;
    if (v > 10) v = 10;
    input.value = v;
  }
};

window.validateMinReviewers = function (input) {
  if (input.value < 1) {
    input.value = 1;
    alert('最少审核人数不能少于1');
  }
};

window.updateWorkflowHint = function () {
  const mode = document.getElementById('wf_mode') ? document.getElementById('wf_mode').value : 'sequential';
  const hintText = document.getElementById('wf_hintText');
  if (!hintText) return;

  if (mode === 'sequential') {
    hintText.innerHTML = '• 顺序审核适合需要多轮严格把关的场景<br/>• 建议搭配“所有标注均通过审核”条件使用，确保每一轮质量';
  } else {
    hintText.innerHTML = '• 并行审核可提高审核效率，适合标准明确的任务<br/>• 建议搭配“随机排序”提升审核客观性';
  }
};

// Quality Control Helpers
window.validateRange = function (input) {
  let v = parseInt(input.value) || 0;
  if (v < 0) v = 0;
  if (v > 100) v = 100;
  input.value = v;
};

window.validateInt = function (input) {
  let v = parseInt(input.value) || 1;
  if (v < 1) v = 1;
  input.value = v;
};

window.toggleConsistency = function (checked) {
  const el = document.getElementById('qc_consistencyContainer');
  if (el) el.style.display = checked ? 'block' : 'none';
};

window.toggleBenchmark = function (checked) {
  if (checked) {
    // Mock check for linked library
    // In a real app we would check state.projectConfigStore.projects[currentId].qualityBenchmark
    const currentProject = state.projectConfigStore.projects[state.projectConfigStore.currentProject];
    if (!currentProject || !currentProject.qualityBenchmark) {
      alert('请先在「基础信息」中关联质量基准库，再启用该功能');
      // Uncheck logic if needed, but for now we just jump
      setTimeout(() => switchProjectConfigTab('basic'), 500);
      return;
    }
  }
  const el = document.getElementById('qc_benchmarkContainer');
  if (el) el.style.display = checked ? 'grid' : 'none';
};

window.toggleWorkloadInput = function (checked) {
  const el = document.getElementById('qc_workloadContainer');
  if (el) el.style.display = checked ? 'block' : 'none';
};

window.calculateTotalWeight = function () {
  const inputs = document.querySelectorAll('.weightInput');
  let total = 0;
  inputs.forEach(input => {
    total += parseInt(input.value) || 0;
  });

  const errorEl = document.getElementById('qc_weightError');
  const totalEl = document.getElementById('qc_currentTotal');

  if (totalEl) totalEl.innerText = total;

  if (errorEl) {
    errorEl.style.display = (total !== 100) ? 'block' : 'none';
  }

  inputs.forEach(input => {
    input.style.borderColor = (total !== 100) ? '#DC2626' : '#E2E8F0';
  });
};

// Task Rules Helpers
window.toggleReasonInput = function (id, enabled) {
  const el = document.getElementById(id);
  if (el) {
    el.disabled = !enabled;
    el.parentElement.querySelector('span').style.color = enabled ? '#1E293B' : '#CBD5E1';
  }
};

window.toggleSkillInput = function (checked) {
  const el = document.getElementById('tr_skillContainer');
  if (el) el.style.display = checked ? 'block' : 'none';

  if (checked) {
    // Mock warning for UX
    // In production this would check actual skill config
  }
};

window.validateSkillTag = function (input) {
  if (input.value && !input.value.includes('BIM') && !input.value.includes('标注')) {
    alert('该技能标签未在成员管理中配置（模拟校验），请先添加');
  }
};

// ==================== GLOBAL FUNCTIONS ====================
window.switchProject = function (projectId) {
  state.projectConfigStore.currentProject = projectId;
  setDirty(true);
  renderCenterFlow();
};

window.switchProjectConfigTab = function (tab) {
  state.projectConfigStore.activeTab = tab;
  setDirty(true);
  renderCenterFlow();
};

window.saveProjectConfig = function () {
  const tab = state.projectConfigStore.activeTab;
  let title = '配置已保存';
  let msg = '配置将应用于该项目的所有新任务';

  if (tab === 'workflow') {
    msg = '审核流程配置已保存，将应用于当前项目所有未审核任务';
  } else if (tab === 'quality') {
    msg = '质量管控配置已保存，全链路管控规则已生效';
  } else if (tab === 'rules') {
    msg = '任务规则配置已生效，新任务将自动遵循该规则';
  }

  if (typeof toast === 'function') {
    toast('success', title, msg);
  } else {
    alert(`✅ ${title}\n\n${msg}`);
  }
};

window.resetProjectConfig = function () {
  if (confirm('确定要重置配置吗？所有未保存的更改将丢失。')) {
    alert('配置已重置');
    setDirty(true);
    renderCenterFlow();
  }
};

window.previewProjectRules = function () {
  alert('📋 规则预览\n\n当前配置的规则将在此展示...');
};

window.exportProjectConfig = function () {
  alert('📥 导出配置模板\n\n配置文件已生成，可用于其他项目导入');
};

window.importProjectConfig = function () {
  alert('📤 导入配置\n\n请选择配置文件...');
};

window.addProjectMember = function () {
  alert('➕ 添加项目成员\n\n打开成员选择对话框...');
};

window.editProjectMember = function (memberId) {
  alert(`✏️ 编辑成员：${memberId}`);
};

window.removeProjectMember = function (memberId) {
  if (confirm('确定要移除该成员吗？')) {
    alert(`✅ 成员 ${memberId} 已移除`);
  }
};
