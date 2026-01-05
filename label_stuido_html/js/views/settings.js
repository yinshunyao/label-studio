
// Settings View - System Owner Dashboard
// Comprehensive management for users, roles, permissions, org config, and quality benchmarks

function ensureSettingsState() {
  if (!state.settingsStore) {
    state.settingsStore = {
      // Tab states
      roleTab: 'org', // org | project
      permRole: 'owner', // current selected role for permission editing
      permTab: 'org', // org | project
      orgConfigTab: 'groups', // groups | rules
      userStatusTab: 'all', // all | enabled | disabled

      // Mock Data - Roles
      roles: {
        org: [
          { id: 'owner', name: '系统Owner', type: 'org', count: 1, desc: '组织最高权限', fixed: true },
          { id: 'org_admin', name: '组织管理员', type: 'org', count: 3, desc: '协助管理组织资源', fixed: false },
          { id: 'dept_admin', name: '部门管理员', type: 'org', count: 5, desc: '管理部门级资源', fixed: false }
        ],
        project: [
          { id: 'proj_manager', name: '项目负责人', type: 'project', count: 5, desc: '项目全权管理' },
          { id: 'reviewer', name: '审核员', type: 'project', count: 10, desc: '标注结果审核' },
          { id: 'qc', name: '质检员', type: 'project', count: 8, desc: '质量抽检' },
          { id: 'annotator', name: '标注员', type: 'project', count: 20, desc: '执行标注任务' }
        ]
      },

      // Mock Data - Permissions
      permissions: {
        org: [
          {
            group: '数据资产管理', items: [
              { id: 'view_source', name: '查看数据源', checked: true },
              { id: 'manage_source', name: '新增数据源', checked: true },
              { id: 'manage_standard', name: '管理数据标准', checked: true },
              { id: 'manage_group', name: '数据集分组配置', checked: true }
            ]
          },
          {
            group: '用户管理', items: [
              { id: 'view_user', name: '查看用户列表', checked: true },
              { id: 'add_user', name: '新增用户', checked: true },
              { id: 'assign_role', name: '分配组织角色', checked: true },
              { id: 'disable_user', name: '禁用用户', checked: true }
            ]
          },
          {
            group: '全局配置', items: [
              { id: 'manage_benchmark', name: '维护质量基准库', checked: true },
              { id: 'config_rule', name: '配置组织规则', checked: true },
              { id: 'approve_admin', name: '审批组织管理员权限', checked: true }
            ]
          }
        ],
        project: [
          {
            group: '项目配置', items: [
              { id: 'create_proj', name: '创建项目', checked: true },
              { id: 'config_audit', name: '配置审核规则', checked: true },
              { id: 'config_qc', name: '质量管控配置', checked: true },
              { id: 'assign_proj_role', name: '分配项目角色', checked: true }
            ]
          },
          {
            group: '任务管理', items: [
              { id: 'assign_task', name: '分配标注任务', checked: true },
              { id: 'pause_user', name: '暂停标注员权限', checked: true },
              { id: 'monitor_progress', name: '监控项目进度', checked: true },
              { id: 'export_data', name: '导出项目数据', checked: true }
            ]
          }
        ]
      },

      // Mock Data - Dataset Groups
      datasetGroups: [
        { id: 'g_bim', name: 'BIM类数据集', count: 12, members: 8, desc: '建筑信息模型相关数据' },
        { id: 'g_safety', name: '施工安全类', count: 8, members: 5, desc: '安全帽、围栏等安全检测' },
        { id: 'g_structure', name: '结构图纸类', count: 15, members: 10, desc: 'CAD结构图纸数据' }
      ],

      // Mock Data - Quality Benchmarks
      benchmarks: [
        { id: 'bm_1', name: 'BIM构件基准v1', type: 'BIM模型', count: 500, projects: 3, status: '有效' },
        { id: 'bm_2', name: '安全标签基准v2', type: '图像', count: 800, projects: 5, status: '有效' },
        { id: 'bm_3', name: 'CAD构件基准v1.2', type: 'CAD图纸', count: 600, projects: 2, status: '待测试' }
      ]
    };
  }
}

function buildSettingsHTML() {
  ensureSettingsState();
  const tab = state.settingsTab || 'users';
  console.log('[Settings] Building HTML for tab:', tab);

  let content = '';
  if (tab === 'users') content = buildUsersTab();
  else if (tab === 'roles') content = buildRolesTab();
  else if (tab === 'permissions') content = buildPermissionsTab();
  else if (tab === 'org_config') content = buildOrgConfigTab();
  else if (tab === 'quality_benchmarks') content = buildBenchmarksTab();

  return `
    <div class="settingsContainer" style="padding: 24px; height: 100%; overflow-y: auto; background: #F8FAFC;">
      ${content}
    </div>
  `;
}

// ==================== TAB 1: USER MANAGEMENT ====================
function buildUsersTab() {
  const users = state.users || [];
  const statusTab = state.settingsStore.userStatusTab || 'all';

  const filteredUsers = users.filter(u => {
    if (statusTab === 'all') return true;
    if (statusTab === 'enabled') return u.status !== 'disabled';
    if (statusTab === 'disabled') return u.status === 'disabled';
    return true;
  });

  const rows = filteredUsers.map((u, idx) => {
    const orgRole = u.role === 'admin' ? '系统Owner' :
      u.role === 'qc' ? '组织管理员' : '普通用户';
    const projRole = getProjectRoleLabel(u.role);
    const isOwner = u.role === 'admin';
    const isActive = u.status !== 'disabled';

    const statusHtml = isActive
      ? `<span class="statusTag active" style="background:#ECFDF5;color:#059669;padding:2px 8px;border-radius:4px;font-size:12px;">已启用</span>`
      : `<span class="statusTag disabled" style="background:#F1F5F9;color:#64748B;padding:2px 8px;border-radius:4px;font-size:12px;">已禁用</span>`;

    const disableBtn = isActive
      ? `<button class="btnLink" style="color:#DC2626;" onclick="toggleUserStatus('${u.id}')" ${isOwner ? 'disabled title="系统Owner不可被禁用" style="color:#94A3B8;cursor:not-allowed;"' : ''}>禁用</button>`
      : `<button class="btnLink" style="color:#2563EB;" onclick="toggleUserStatus('${u.id}')">启用</button>`;

    return `
    <tr>
      <td><input type="checkbox" class="userCheck" data-uid="${u.id}" onchange="toggleUserSelection(this, ${idx})"/></td>
      <td><span class="mono" style="font-size:12px;color:#64748B;">${u.id}</span></td>
      <td>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="avatar" style="width:28px;height:28px;background:${isActive ? 'rgba(24,144,255,0.15)' : '#F1F5F9'};border-radius:50%;font-size:12px;display:flex;align-items:center;justify-content:center;color:${isActive ? '#2F80ED' : '#94A3B8'};font-weight:600;">
             ${u.name ? u.name[0] : 'U'}
          </div>
          <span style="font-weight:500;color:${isActive ? '#1E293B' : '#94A3B8'};">${u.name}</span>
        </div>
      </td>
      <td>
        <span style="font-size:13px;color:#1E293B;">${orgRole}</span>
      </td>
      <td>
        <span class="badge" style="background:#F1F5F9;color:#64748B;padding:4px 10px;border-radius:6px;font-size:12px;">
          ${projRole}
        </span>
      </td>
      <td>${statusHtml}</td>
      <td>
        <div style="display:flex;gap:12px;align-items:center;">
          <button class="btnLink" onclick="openEditUserModal('${u.id}')" style="color:#2563EB;">编辑</button>
          <button class="btnLink" onclick="openResetPasswordModal('${u.id}')" style="color:#64748B;">重置密码</button>
          ${disableBtn}
        </div>
      </td>
    </tr>
  `;
  }).join('') || `<tr><td colspan="7" style="text-align:center;color:#94A3B8;padding:40px;">暂无用户</td></tr>`;

  const batchBar = `
    <div id="userBatchBar" style="display:none;background:#F8FAFC;border-bottom:1px solid #E2E8F0;padding:12px 24px;align-items:center;gap:16px;">
        <span style="font-size:13px;color:#64748B;">已选 <b style="color:#1E293B;" id="batchCount">0</b> 人</span>
        <div style="height:16px;width:1px;background:#CBD5E1;"></div>
        <button class="btnLink" onclick="batchAction('reset')" style="font-size:13px;color:#1E293B;">批量重置密码</button>
        <button class="btnLink" onclick="batchAction('toggle')" style="font-size:13px;color:#1E293B;">批量禁用/启用</button>
    </div>
  `;

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div>
          <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">用户成员管理</div>
          <div class="cardDesc" style="font-size:13px;color:#64748B;">管理组织成员账号、分配组织角色与项目角色</div>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           <button class="btn btnSecondary" onclick="openImportUsersModal()">批量导入用户</button>
           <button class="btn btnPrimary" onclick="openAddUserModal()">新增用户</button>
        </div>
      </div>
      
      <!-- Sub Tabs -->
      <!-- Filter Bar -->
      <div class="filterBar">
        <div class="settingSearch">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
            <input type="text" value="${state.settingsStore.search?.user || ''}" placeholder="搜索用户名/ID" onchange="window.setSettingSearch('user', this.value)"/>
        </div>
        <div style="display:flex;align-items:center;gap:12px;">
            <select class="filterSelect" onchange="window.switchUserStatusTab(this.value)">
                <option value="all" ${statusTab === 'all' ? 'selected' : ''}>所有状态</option>
                <option value="enabled" ${statusTab === 'enabled' ? 'selected' : ''}>已启用</option>
                <option value="disabled" ${statusTab === 'disabled' ? 'selected' : ''}>已禁用</option>
            </select>
            <select class="filterSelect">
                <option value="all">所有组织角色</option>
                <option value="owner">系统Owner</option>
                <option value="admin">组织管理员</option>
                <option value="user">普通用户</option>
            </select>
        </div>
      </div>

      ${batchBar}

      <div style="padding:20px 24px;">
        <table class="table">
          <thead>
            <tr>
              <th style="width:40px;"><input type="checkbox" onchange="selectAllUsers(this.checked)"/></th>
              <th>用户ID</th>
              <th>用户名</th>
              <th>组织角色</th>
              <th>关联项目角色</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function getProjectRoleLabel(role) {
  const map = {
    'annotator': '标注员(项目A)',
    'reviewer': '审核员(项目B)',
    'qc': '质检员(项目C)',
    'admin': '-',
    'external': '-'
  };
  return map[role] || '-';
}

// ==================== TAB 2: ROLE MANAGEMENT ====================
function buildRolesTab() {
  const store = state.settingsStore;
  const isOrg = store.roleTab === 'org';
  const roles = isOrg ? store.roles.org : store.roles.project;

  const rows = roles.map((r, idx) => {
    const isOwner = r.id === 'owner';
    const canDelete = !r.fixed && !isOwner;

    // Permission Config: Owner disabled
    const permBtn = isOwner
      ? `<button class="btnLink" disabled title="系统Owner权限为默认最高权限，不可修改" style="color:#94A3B8;cursor:not-allowed;">权限分配</button>`
      : `<button class="btnLink" onclick="openRolePermissionsModal('${r.id}', ${isOrg})" style="color:#2F80ED;">权限分配</button>`;

    // Delete Button
    const delBtn = canDelete
      ? `<button class="btnLink" style="color:#DC2626;" onclick="confirmDeleteRole('${r.id}', ${isOrg})">删除</button>`
      : `<button class="btnLink" disabled title="系统预置角色不可删除" style="color:#94A3B8;cursor:not-allowed;">不可删除</button>`;

    // Link Button
    const linkBtn = !r.fixed
      ? `<button class="btnLink" onclick="openRoleAssociationModal('${r.id}', ${isOrg})" style="color:#2F80ED;">${isOrg ? '关联用户' : '关联项目'}</button>`
      : (isOwner ? '' : `<button class="btnLink" onclick="openRoleAssociationModal('${r.id}', ${isOrg})" style="color:#2F80ED;">${isOrg ? '关联用户' : '关联项目'}</button>`);

    // Only allow selecting non-fixed roles for batch ops
    const checkDisabled = isOwner ? 'disabled' : '';

    return `
    <tr>
      <td><input type="checkbox" class="roleCheck" data-idx="${idx}" ${checkDisabled} onchange="toggleRoleSelection(this, ${idx})"/></td>
      <td>
        <div style="font-weight:600;color:#1E293B;margin-bottom:2px;">${r.name}</div>
        <div style="font-size:12px;color:#94A3B8;">${r.desc}</div>
      </td>
      <td><span class="badge ${isOrg ? 'primary' : ''}" style="padding:4px 10px;border-radius:6px;font-size:12px;">${isOrg ? '组织级' : '项目级'}</span></td>
      <td><span style="font-weight:600;color:#2F80ED;">${r.count}</span> ${isOrg ? '人' : '个'}</td>
      <td>
        <div style="display:flex;gap:12px;align-items:center;">
          <button class="btnLink" onclick="openRoleDetailsModal('${r.id}', ${isOrg})" style="color:#2F80ED;">详情</button>
          ${permBtn}
          ${(!r.fixed || isOwner) ? '' : `<button class="btnLink" onclick="openRoleAssociationModal('${r.id}', ${isOrg})" style="color:#2F80ED;">${isOrg ? '关联用户' : '关联项目'}</button>`} 
          ${/* Re-evaluating Link button logic based on wireframe requests. 
             Request: "Link User/Project" button.
             Logic: Owner role usually has implicit links? But user might want to view them.
             Let's enable "Link" for all roles unless specifically restricted.
             Wait, Owner is fixed.
          */ ''}
          ${linkBtn}
          ${delBtn}
        </div>
      </td>
    </tr>
  `;
  }).join('');

  const batchBar = `
    <div id="roleBatchBar" style="display:none;background:#F8FAFC;border-bottom:1px solid #E2E8F0;padding:12px 24px;align-items:center;gap:16px;">
        <span style="font-size:13px;color:#64748B;">已选 <b style="color:#1E293B;" id="roleBatchCount">0</b> 个角色</span>
        <div style="height:16px;width:1px;background:#CBD5E1;"></div>
        <button class="btnLink" onclick="batchRoleAction('delete')" style="font-size:13px;color:#DC2626;">批量删除</button>
        <button class="btnLink" onclick="batchRoleAction('copy')" style="font-size:13px;color:#1E293B;">批量复制权限</button>
    </div>
  `;

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div>
          <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">角色管理</div>
          <div class="cardDesc" style="font-size:13px;color:#64748B;">定义组织级与项目级角色，配置权限分层</div>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           <button class="btn btnSecondary" onclick="alert('复制角色权限功能')">复制角色权限</button>
           <button class="btn btnPrimary btnAddRole">新增角色</button>
        </div>
      </div>

      <div class="filterBar">
          <div class="filterToggle">
            <div class="item ${isOrg ? 'active' : ''}" onclick="window.switchSettingsSubTab('roles', 'org')">组织级角色</div>
            <div class="item ${!isOrg ? 'active' : ''}" onclick="window.switchSettingsSubTab('roles', 'project')">项目级角色</div>
          </div>
          <div style="height:20px;width:1px;background:#E2E8F0;"></div>
          <div class="settingSearch">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
            <input type="text" value="${state.settingsStore.search?.role || ''}" placeholder="搜索角色名称" onchange="window.setSettingSearch('role', this.value)"/>
          </div>
      </div>

      ${batchBar}

      <div style="padding:0 24px 24px;">
        <table class="table">
          <thead>
            <tr>
              <th style="width:40px;"><input type="checkbox" onchange="selectAllRoles(this.checked)"/></th>
              <th>角色名称</th>
              <th>角色类型</th>
              <th>${isOrg ? '关联用户数' : '关联项目数'}</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

// ==================== TAB 3: PERMISSION MANAGEMENT ====================
function buildPermissionsTab() {
  const store = state.settingsStore;
  const isOrg = store.permTab === 'org';
  const perms = isOrg ? store.permissions.org : store.permissions.project;

  const permCards = perms.map(group => `
    <div class="permGroup" style="margin-bottom:32px;">
       <div class="permGroupTitle" style="font-weight:600;font-size:14px;margin-bottom:16px;display:flex;align-items:center;gap:8px;color:#1E293B;">
         <span class="caret" style="color:#94A3B8;">▶</span> ${group.group}
       </div>
       <div class="permGrid" style="display:grid;grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap:16px; padding-left:24px;">
         ${group.items.map(p => `
           <label class="permCheck ${p.checked ? 'checked' : ''}" style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:8px;border-radius:6px;transition:background 0.2s;" onmouseover="this.style.background='#F8FAFC'" onmouseout="this.style.background='transparent'">
             <input type="checkbox" ${p.checked ? 'checked' : ''} style="accent-color:#2F80ED;width:16px;height:16px;" />
             <span style="font-size:13px;color:#1E293B;">${p.name}</span>
           </label>
         `).join('')}
       </div>
    </div>
  `).join('');

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div style="display:flex;align-items:center;gap:16px;">
           <div>
             <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">权限管理</div>
             <div class="cardDesc" style="font-size:13px;color:#64748B;">配置角色的组织级与项目级权限矩阵</div>
           </div>
           <select class="miniInput" style="width:160px;font-weight:600;border:1px solid #E2E8F0;padding:8px 12px;border-radius:6px;font-size:14px;">
             <option>系统Owner</option>
             <option>组织管理员</option>
             <option>项目负责人</option>
             <option>审核员</option>
             <option>标注员</option>
           </select>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           <button class="btn btnSecondary" onclick="alert('重置为默认配置')">重置为默认</button>
           <button class="btn btnPrimary" onclick="alert('保存权限配置成功！')">保存权限配置</button>
        </div>
      </div>

       <div class="segControl" style="margin:20px 24px;width:300px;">
        <div class="segItem ${isOrg ? 'active' : ''}" onclick="window.switchSettingsSubTab('permissions', 'org')">组织级权限</div>
        <div class="segItem ${!isOrg ? 'active' : ''}" onclick="window.switchSettingsSubTab('permissions', 'project')">项目级权限</div>
      </div>

      <div style="margin:0 24px 24px;border:1px solid #E2E8F0;padding:32px;border-radius:12px;background:#fff;">
        ${permCards}
      </div>
    </div>
  `;
}

// ==================== TAB 4: ORG CONFIG ====================
function buildOrgConfigTab() {
  const store = state.settingsStore;
  const isGroups = store.orgConfigTab === 'groups';

  const content = isGroups ? buildDatasetGroups(store.datasetGroups) : buildOrgRules();

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div>
          <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">组织配置</div>
          <div class="cardDesc" style="font-size:13px;color:#64748B;">管理数据集分组与全局组织规则</div>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           ${isGroups ? `
           <button class="btn btnSecondary" onclick="alert('分组排序功能')">分组排序</button>
           <button class="btn btnPrimary" onclick="openEditGroupModal()">新增数据集分组</button>
           ` : `
           <button class="btn btnPrimary" onclick="alert('保存组织规则成功！')">保存规则</button>
           `}
        </div>
      </div>

      <div class="filterBar">
          <div class="filterToggle">
            <div class="item ${isGroups ? 'active' : ''}" onclick="window.switchSettingsSubTab('org_config', 'groups')">数据集分组</div>
            <div class="item ${!isGroups ? 'active' : ''}" onclick="window.switchSettingsSubTab('org_config', 'rules')">组织规则</div>
          </div>
          ${isGroups ? `
          <div class="settingSearch" style="margin-left:auto;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
            <input type="text" value="${state.settingsStore.search?.group || ''}" placeholder="搜索分组名称" onchange="window.setSettingSearch('group', this.value)"/>
          </div>
          ` : ''}
      </div>


      <div id="groupBatchBar" style="display:none;background:#F8FAFC;border-bottom:1px solid #E2E8F0;padding:12px 24px;align-items:center;gap:16px;">
        <span style="font-size:13px;color:#64748B;">已选 <b style="color:#1E293B;" id="groupBatchCount">0</b> 个分组</span>
        <div style="height:16px;width:1px;background:#CBD5E1;"></div>
        <button class="btnLink" onclick="batchGroupAction('delete')" style="font-size:13px;color:#DC2626;">批量删除</button>
        <button class="btnLink" onclick="batchGroupAction('linkDatasets')" style="font-size:13px;color:#1E293B;">批量关联数据集</button>
        <button class="btnLink" onclick="batchGroupAction('linkMembers')" style="font-size:13px;color:#1E293B;">批量关联成员</button>
      </div>

      <div style="padding:20px 24px;">
        ${content}
      </div>
    </div>
  `;
}

function buildDatasetGroups(groups) {
  const rows = groups.map((g, idx) => `
    <tr>
      <td><input type="checkbox" class="groupCheck" data-idx="${idx}" onchange="toggleGroupSelection(this, ${idx})"/></td>
      <td>
        <div style="font-weight:600;color:#1E293B;margin-bottom:2px;">${g.name}</div>
        <div style="font-size:12px;color:#94A3B8;">${g.desc}</div>
      </td>
      <td><span style="font-weight:600;color:#2F80ED;">${g.count}</span> 个</td>
      <td><span style="font-weight:600;color:#2F80ED;">${g.members}</span> 人</td>
      <td>
        <div style="display:flex;gap:12px;align-items:center;">
          <button class="btnLink" onclick="openGroupDetailsModal('${g.id}')" style="color:#2F80ED;">详情</button>
          <button class="btnLink" onclick="openEditGroupModal('${g.id}')" style="color:#2F80ED;">编辑</button>
          <button class="btnLink" onclick="openLinkDatasetsModal('${g.id}')" style="color:#2F80ED;">关联数据集</button>
          <button class="btnLink" onclick="openLinkMembersModal('${g.id}')" style="color:#2F80ED;">关联成员</button>
           <button class="btnLink" onclick="confirmDeleteGroup('${g.id}')" style="color:#DC2626;">删除</button>
        </div>
      </td>
    </tr>
  `).join('');

  return `
    <table class="table">
      <thead>
        <tr>
          <th style="width:40px;"><input type="checkbox" onchange="selectAllGroups(this.checked)"/></th>
          <th>分组名称</th>
          <th>包含数据集数</th>
          <th>关联成员数</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function buildOrgRules() {
  return `
    <div style="max-width:800px;">
       <div class="formGroup" style="margin-bottom:32px;">
         <label style="font-weight:600;font-size:14px;display:block;margin-bottom:12px;color:#1E293B;">全局数据标准强制规则</label>
         <div style="background:#F8FAFC;padding:20px;border-radius:8px;border:1px solid #E2E8F0;">
           <label style="display:flex;align-items:center;gap:10px;margin-bottom:12px;cursor:pointer;">
             <input type="checkbox" checked style="accent-color:#2F80ED;width:18px;height:18px;" /> 
             <span style="font-size:13px;color:#1E293B;">所有数据集必须关联数据标准方可标注</span>
           </label>
           <label style="display:flex;align-items:center;gap:10px;margin-bottom:12px;cursor:pointer;">
             <input type="checkbox" style="accent-color:#2F80ED;width:18px;height:18px;" /> 
             <span style="font-size:13px;color:#1E293B;">必须配置质检规则才可发布任务</span>
           </label>
           <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
             <input type="checkbox" checked style="accent-color:#2F80ED;width:18px;height:18px;" /> 
             <span style="font-size:13px;color:#1E293B;">项目创建需组织管理员审批</span>
           </label>
         </div>
       </div>

       <div class="formGroup" style="margin-bottom:32px;">
         <label style="font-weight:600;font-size:14px;display:block;margin-bottom:12px;color:#1E293B;">用户邀请审批规则</label>
         <div style="background:#F8FAFC;padding:20px;border-radius:8px;border:1px solid #E2E8F0;">
           <label style="display:flex;align-items:center;gap:10px;margin-bottom:12px;cursor:pointer;">
             <input type="checkbox" checked style="accent-color:#2F80ED;width:18px;height:18px;" /> 
             <span style="font-size:13px;color:#1E293B;">新增用户需组织管理员审批</span>
           </label>
           <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
             <input type="checkbox" style="accent-color:#2F80ED;width:18px;height:18px;" /> 
             <span style="font-size:13px;color:#1E293B;">外部用户访问需系统Owner审批</span>
           </label>
         </div>
       </div>

       <div class="formGroup">
         <label style="font-weight:600;font-size:14px;display:block;margin-bottom:12px;color:#1E293B;">质量管控规则</label>
         <div style="background:#F8FAFC;padding:20px;border-radius:8px;border:1px solid #E2E8F0;">
           <label style="display:flex;align-items:center;gap:10px;margin-bottom:12px;cursor:pointer;">
             <input type="checkbox" checked style="accent-color:#2F80ED;width:18px;height:18px;" /> 
             <span style="font-size:13px;color:#1E293B;">标注员评估不达标自动暂停权限</span>
           </label>
           <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
             <input type="checkbox" checked style="accent-color:#2F80ED;width:18px;height:18px;" /> 
             <span style="font-size:13px;color:#1E293B;">质检通过率低于90%需专家介入</span>
           </label>
         </div>
       </div>
    </div>
  `;
}

// ==================== TAB 5: QUALITY BENCHMARKS ====================
function buildBenchmarksTab() {
  const bms = state.settingsStore.benchmarks;
  if (!state.selectedBenchmarks) state.selectedBenchmarks = new Set();

  const rows = bms.map((b, idx) => {
    let statusHtml = '<span class="badge" style="background:#F1F5F9;color:#64748B;">⏳ 待测试</span>';
    if (b.status === 'valid') statusHtml = '<span class="badge success">✅ 有效</span>';
    else if (b.status === 'invalid') statusHtml = '<span class="badge warn">⚠ 无效</span>';

    const isChecked = state.selectedBenchmarks.has(b.id) ? 'checked' : '';

    return `
    <tr>
      <td><input type="checkbox" class="benchmarkCheck" data-idx="${idx}" ${isChecked} onchange="toggleBenchmarkSelection(this, ${idx})"/></td>
      <td>
        <div style="font-weight:600;color:#1E293B;margin-bottom:2px;">${b.name}</div>
        <div style="font-size:12px;color:#94A3B8;">${b.desc || '用于标注员质量评估'}</div>
      </td>
      <td><span class="badge" style="background:#F1F5F9;color:#64748B;padding:4px 10px;border-radius:6px;font-size:12px;">${b.type}</span></td>
      <td><span style="font-weight:600;color:#2F80ED;">${b.count}</span> 条</td>
      <td>${statusHtml}</td>
      <td><span style="font-weight:600;color:#2F80ED;">${b.projects}</span> 个</td>
      <td>
        <div style="display:flex;gap:12px;align-items:center;">
          <button class="btnLink" onclick="openBenchmarkReportModal([{name:'${b.name}', integrity:'-', format:'-', coverage:'-', valid: ${b.status === 'valid'}, msg:'${b.status === 'valid' ? '-' : '未测试或不通过'}'}])">详细报告</button>
        </div>
      </td>
    </tr>
  `}).join('');

  const btnDisabled = state.selectedBenchmarks.size === 0;

  return `
    <div class="card">
      <div class="cardHead" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
        <div>
          <div class="cardTitle" style="font-size:18px;font-weight:700;color:#1E293B;margin-bottom:4px;">质量基准库</div>
          <div class="cardDesc" style="font-size:13px;color:#64748B;">管理全局质量评估基准数据集</div>
        </div>
        <div class="btnGroup" style="display:flex;gap:12px;">
           <button class="btn btnSecondary" id="btnTestBenchmark" onclick="testBenchmarkValidity(null)" ${btnDisabled ? 'disabled' : ''} style="${btnDisabled ? 'opacity:0.5;cursor:not-allowed;' : ''}">测试基准有效性</button>
           <button class="btn btnPrimary" onclick="openUploadBenchmarkModal()">上传基准数据集</button>
        </div>
      </div>

      <div style="padding:20px 24px;">
        <table class="table">
          <thead>
            <tr>
              <th style="width:40px;"><input type="checkbox" onchange="selectAllBenchmarks(this.checked)"/></th>
              <th>基准名称</th>
              <th>数据类型</th>
              <th>数据量</th>
              <th>状态</th>
              <th>关联项目数</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

// ==================== WIRING ====================
function wireSettingsPage() {
  // Wire "Add User" button
  const btnAddUser = document.getElementById('btnAddUser');
  if (btnAddUser) {
    btnAddUser.addEventListener('click', openAddUserModal);
  }

  // Wire "Add Role" buttons
  document.querySelectorAll('.btnAddRole').forEach(btn => {
    btn.addEventListener('click', openAddRoleModal);
  });
}

// ==================== ADD USER MODAL ====================
function openAddUserModal() {
  const modalHTML = `
    <div class="modalOverlay" id="addUserModalOverlay" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;animation:fadeIn 0.2s;">
      <div class="modalContainer" style="background:#fff;border-radius:12px;width:90%;max-width:600px;max-height:90vh;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,0.3);animation:slideUp 0.3s;">
        <div class="modalHeader" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
          <div>
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#1E293B;">新增用户</h3>
            <p style="margin:4px 0 0;font-size:13px;color:#64748B;">填写用户基本信息并分配组织角色</p>
          </div>
          <button class="modalClose" onclick="closeAddUserModal()" style="width:32px;height:32px;border-radius:6px;border:none;background:transparent;color:#64748B;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>
        </div>
        
        <div class="modalBody" style="padding:24px;overflow-y:auto;max-height:calc(90vh - 160px);">
          <form id="addUserForm">
            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                用户姓名 <span style="color:#E53E3E;">*</span>
              </label>
              <input type="text" id="userName" required style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;" placeholder="请输入用户姓名" />
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                用户ID <span style="color:#E53E3E;">*</span>
              </label>
              <input type="text" id="userId" required style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;" placeholder="自动生成或手动输入" />
              <small style="display:block;margin-top:4px;font-size:12px;color:#94A3B8;">留空则自动生成，格式：u_xxxx</small>
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                邮箱地址
              </label>
              <input type="email" id="userEmail" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;" placeholder="user@example.com" />
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                组织角色 <span style="color:#E53E3E;">*</span>
              </label>
              <select id="userOrgRole" required style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;">
                <option value="">请选择组织角色</option>
                <option value="user">普通用户</option>
                <option value="admin">组织管理员</option>
                <option value="owner" disabled>系统Owner（仅一人）</option>
              </select>
              <small style="display:block;margin-top:4px;font-size:12px;color:#94A3B8;">组织管理员需系统Owner审批</small>
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                关联项目角色（可选）
              </label>
              <select id="userProjectRole" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;">
                <option value="">暂不分配</option>
                <option value="annotator">标注员</option>
                <option value="reviewer">审核员</option>
                <option value="qc">质检员</option>
              </select>
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" id="sendInvite" checked style="width:16px;height:16px;accent-color:#2F80ED;" />
                <span style="font-size:13px;color:#1E293B;">发送邮件邀请</span>
              </label>
            </div>
          </form>
        </div>

        <div class="modalFooter" style="display:flex;justify-content:flex-end;gap:12px;padding:16px 24px;border-top:1px solid #E2E8F0;">
          <button class="btn btnSecondary" onclick="closeAddUserModal()" style="padding:10px 20px;border:1px solid #E2E8F0;background:#fff;color:#64748B;border-radius:6px;cursor:pointer;">取消</button>
          <button class="btn btnPrimary" onclick="submitAddUser()" style="padding:10px 20px;background:#2F80ED;color:#fff;border:none;border-radius:6px;cursor:pointer;">确认新增</button>
        </div>
      </div>
    </div>

    <style>
      @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes slideUp {
        from { opacity: 0; transform: translateY(20px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .modalClose:hover {
        background: #F1F5F9;
        color: #1E293B;
      }
    </style>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHTML);

  // Auto-generate user ID
  const userIdInput = document.getElementById('userId');
  if (userIdInput && !userIdInput.value) {
    userIdInput.value = `u_${Date.now().toString(36).slice(-6)}`;
  }
}

window.closeAddUserModal = function () {
  const modal = document.getElementById('addUserModalOverlay');
  if (modal) {
    modal.style.opacity = '0';
    setTimeout(() => modal.remove(), 200);
  }
};

window.submitAddUser = function () {
  const form = document.getElementById('addUserForm');
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const userName = document.getElementById('userName').value.trim();
  const userId = document.getElementById('userId').value.trim();
  const userEmail = document.getElementById('userEmail').value.trim();
  const orgRole = document.getElementById('userOrgRole').value;
  const projectRole = document.getElementById('userProjectRole').value;
  const sendInvite = document.getElementById('sendInvite').checked;

  if (!userName || !userId || !orgRole) {
    alert('请填写必填项：用户姓名、用户ID、组织角色');
    return;
  }

  // Check if user ID already exists
  if (state.users.some(u => u.id === userId)) {
    alert('用户ID已存在，请使用其他ID');
    return;
  }

  // Map org role to system role
  const roleMap = {
    'user': projectRole || 'annotator',
    'admin': 'admin',
    'owner': 'admin'
  };

  const newUser = {
    id: userId,
    name: userName,
    email: userEmail,
    role: roleMap[orgRole],
    orgRole: orgRole,
    projectRole: projectRole,
    avatar: userName[0] || 'U',
    createdAt: new Date().toISOString()
  };

  state.users.push(newUser);

  // Show success message
  const message = sendInvite
    ? `用户 ${userName} 已成功添加！\n邮件邀请已发送至 ${userEmail || '（未填写邮箱）'}`
    : `用户 ${userName} 已成功添加！`;

  alert(message);

  closeAddUserModal();
  setDirty(true);
  renderCenterFlow();
};

// ==================== ADD ROLE MODAL ====================
function openAddRoleModal() {
  const store = state.settingsStore;
  const currentTab = store.roleTab; // Remember current tab for default selection

  const modalHTML = `
    <div class="modalOverlay" id="addRoleModalOverlay" style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);z-index:9999;display:flex;align-items:center;justify-content:center;animation:fadeIn 0.2s;">
      <div class="modalContainer" style="background:#fff;border-radius:12px;width:90%;max-width:600px;max-height:90vh;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,0.3);animation:slideUp 0.3s;">
        <div class="modalHeader" style="display:flex;justify-content:space-between;align-items:center;padding:20px 24px;border-bottom:1px solid #E2E8F0;">
          <div>
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#1E293B;">新增角色</h3>
            <p style="margin:4px 0 0;font-size:13px;color:#64748B;">定义角色名称、描述与权限范围</p>
          </div>
          <button class="modalClose" onclick="closeAddRoleModal()" style="width:32px;height:32px;border-radius:6px;border:none;background:transparent;color:#64748B;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>
        </div>
        
        <div class="modalBody" style="padding:24px;overflow-y:auto;max-height:calc(90vh - 160px);">
          <form id="addRoleForm">
            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                角色名称 <span style="color:#E53E3E;">*</span>
              </label>
              <input type="text" id="roleName" required style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;" placeholder="例如：数据管理员" />
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                角色ID <span style="color:#E53E3E;">*</span>
              </label>
              <input type="text" id="roleId" required style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;" placeholder="自动生成或手动输入" />
              <small style="display:block;margin-top:4px;font-size:12px;color:#94A3B8;">留空则自动生成</small>
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                角色类型 <span style="color:#E53E3E;">*</span>
              </label>
              <select id="roleType" required style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;" onchange="updateRoleTypeUI()">
                <option value="org" ${currentTab === 'org' ? 'selected' : ''}>组织级角色</option>
                <option value="project" ${currentTab === 'project' ? 'selected' : ''}>项目级角色</option>
              </select>
              <small style="display:block;margin-top:4px;font-size:12px;color:#94A3B8;">组织级角色用于全局权限管理，项目级角色用于项目内权限管理</small>
            </div>

            <div class="formGroup" style="margin-bottom:20px;">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                角色描述
              </label>
              <textarea id="roleDesc" rows="3" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;resize:vertical;" placeholder="简要描述该角色的职责与权限范围"></textarea>
            </div>

            <div class="formGroup" id="approvalCheckboxGroup" style="margin-bottom:20px;display:${currentTab === 'org' ? 'block' : 'none'};">
              <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                <input type="checkbox" id="requireApproval" checked style="width:16px;height:16px;accent-color:#2F80ED;" />
                <span style="font-size:13px;color:#1E293B;">需要系统Owner审批</span>
              </label>
              <small style="display:block;margin-top:4px;margin-left:24px;font-size:12px;color:#94A3B8;">组织级角色创建后需Owner审批方可生效</small>
            </div>

            <div class="formGroup">
              <label style="display:block;font-weight:600;font-size:13px;color:#1E293B;margin-bottom:8px;">
                复制权限自（可选）
              </label>
              <select id="copyFromRole" style="width:100%;padding:10px 12px;border:1px solid #E2E8F0;border-radius:6px;font-size:14px;">
                <option value="">从空白开始</option>
                <optgroup label="组织级角色" id="orgRoleOptions">
                  <option value="org_admin">组织管理员</option>
                  <option value="dept_admin">部门管理员</option>
                </optgroup>
                <optgroup label="项目级角色" id="projectRoleOptions">
                  <option value="proj_manager">项目负责人</option>
                  <option value="reviewer">审核员</option>
                  <option value="qc">质检员</option>
                  <option value="annotator">标注员</option>
                </optgroup>
              </select>
              <small style="display:block;margin-top:4px;font-size:12px;color:#94A3B8;">可复制现有角色的权限配置作为起点</small>
            </div>
          </form>
        </div>

        <div class="modalFooter" style="display:flex;justify-content:flex-end;gap:12px;padding:16px 24px;border-top:1px solid #E2E8F0;">
          <button class="btn btnSecondary" onclick="closeAddRoleModal()" style="padding:10px 20px;border:1px solid #E2E8F0;background:#fff;color:#64748B;border-radius:6px;cursor:pointer;">取消</button>
          <button class="btn btnPrimary" onclick="submitAddRole()" style="padding:10px 20px;background:#2F80ED;color:#fff;border:none;border-radius:6px;cursor:pointer;">确认新增</button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHTML);

  // Auto-generate role ID based on initial type
  updateRoleIdPrefix();
}

// Update UI when role type changes
window.updateRoleTypeUI = function () {
  const roleType = document.getElementById('roleType').value;
  const approvalGroup = document.getElementById('approvalCheckboxGroup');

  // Show/hide approval checkbox based on role type
  if (approvalGroup) {
    approvalGroup.style.display = roleType === 'org' ? 'block' : 'none';
  }

  // Update role ID prefix
  updateRoleIdPrefix();
};

function updateRoleIdPrefix() {
  const roleType = document.getElementById('roleType')?.value || 'org';
  const roleIdInput = document.getElementById('roleId');

  if (roleIdInput && !roleIdInput.value) {
    const prefix = roleType === 'org' ? 'org' : 'proj';
    roleIdInput.value = `${prefix}_${Date.now().toString(36).slice(-6)}`;
  }
}

window.closeAddRoleModal = function () {
  const modal = document.getElementById('addRoleModalOverlay');
  if (modal) {
    modal.style.opacity = '0';
    setTimeout(() => modal.remove(), 200);
  }
};

window.submitAddRole = function () {
  const form = document.getElementById('addRoleForm');
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  const store = state.settingsStore;
  const roleType = document.getElementById('roleType').value; // Get from dropdown
  const isOrgRole = roleType === 'org';

  const roleName = document.getElementById('roleName').value.trim();
  const roleId = document.getElementById('roleId').value.trim();
  const roleDesc = document.getElementById('roleDesc').value.trim();
  const copyFromRole = document.getElementById('copyFromRole').value;

  if (!roleName || !roleId) {
    alert('请填写必填项：角色名称、角色ID');
    return;
  }

  // Check if role ID already exists in both org and project roles
  const allRoles = [...store.roles.org, ...store.roles.project];
  if (allRoles.some(r => r.id === roleId)) {
    alert('角色ID已存在，请使用其他ID');
    return;
  }

  const newRole = {
    id: roleId,
    name: roleName,
    type: isOrgRole ? 'org' : 'project',
    count: 0,
    desc: roleDesc || '自定义角色',
    fixed: false,
    createdAt: new Date().toISOString(),
    copiedFrom: copyFromRole || null
  };

  if (isOrgRole) {
    store.roles.org.push(newRole);
  } else {
    store.roles.project.push(newRole);
  }

  const requireApproval = document.getElementById('requireApproval');
  const message = (isOrgRole && requireApproval && requireApproval.checked)
    ? `${isOrgRole ? '组织级' : '项目级'}角色 "${roleName}" 已创建！\n\n状态：待系统Owner审批\n审批通过后方可分配给用户`
    : `${isOrgRole ? '组织级' : '项目级'}角色 "${roleName}" 已成功创建！\n\n您可以在"权限管理"中配置该角色的具体权限`;

  alert(message);

  closeAddRoleModal();
  setDirty(true);
  renderCenterFlow();
};

// ==================== GLOBAL HELPERS ====================
window.switchSettingsSubTab = function (module, tab) {
  const store = state.settingsStore;
  if (module === 'roles') store.roleTab = tab;
  else if (module === 'permissions') store.permTab = tab;
  else if (module === 'org_config') store.orgConfigTab = tab;

  setDirty(true);
  renderCenterFlow();
};

window.switchUserStatusTab = function (tab) {
  state.settingsStore.userStatusTab = tab;
  setDirty(true);
  renderCenterFlow();
};

// ==================== USER MANAGEMENT INTERACTION HELPERS ====================

window.closePlatformModal = function () {
  const mask = document.getElementById('platformMask');
  if (mask) mask.style.display = 'none';
};

window.openEditUserModal = function (id) {
  const user = state.users.find(u => u.id === id);
  if (!user) return;

  // Logic: Admin cannot edit Owner
  const currentUserRole = state.currentUser?.role || 'admin';

  if (user.role === 'admin' && currentUserRole !== 'admin') {
    toast('error', '无权限', '无法编辑系统Owner信息');
    return;
  }

  const body = `
        <div class="form-group" style="margin-bottom:16px;">
            <label style="display:block;margin-bottom:8px;font-weight:600;color:#64748B;">用户名</label>
            <input class="formInput" value="${user.name}" disabled style="background:#F1F5F9;color:#94A3B8;width:100%;padding:10px;border:1px solid #E2E8F0;border-radius:6px;" />
        </div>
        <div class="form-group" style="margin-bottom:16px;">
            <label style="display:block;margin-bottom:8px;font-weight:600;color:#64748B;">组织角色</label>
            <select id="editUserRole" class="formSelect" style="width:100%;padding:10px;border:1px solid #E2E8F0;border-radius:6px;" ${user.role === 'admin' ? 'disabled' : ''}>
                <option value="owner" ${user.role === 'admin' ? 'selected' : ''}>系统Owner</option>
                <option value="qc" ${user.role === 'qc' ? 'selected' : ''}>组织管理员</option>
                <option value="annotator" ${['annotator', 'reviewer', 'external'].includes(user.role) ? 'selected' : ''}>普通用户</option>
            </select>
        </div>
        <div class="form-group" style="margin-bottom:16px;">
            <label style="display:block;margin-bottom:8px;font-weight:600;color:#64748B;">备注</label>
            <textarea id="editUserRemark" class="formInput" rows="3" style="width:100%;padding:10px;border:1px solid #E2E8F0;border-radius:6px;">${user.remark || ''}</textarea>
        </div>
    `;

  const actions = `
        <button class="btn btnPrimary" onclick="saveUserEdit('${user.id}')">保存修改</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: '用户信息编辑', bodyHTML: body, actionsHTML: actions });
};

window.saveUserEdit = function (id) {
  const user = state.users.find(u => u.id === id);
  if (user) {
    const newRole = document.getElementById('editUserRole').value;
    const remark = document.getElementById('editUserRemark').value;

    // Mock State Update
    if (newRole === 'owner') user.role = 'admin';
    else if (newRole === 'qc') user.role = 'qc';
    else user.role = 'annotator';

    user.remark = remark;

    toast('success', '用户信息已更新');
    closePlatformModal();
    renderCenterFlow();
  }
};

window.openResetPasswordModal = function (id) {
  const user = state.users.find(u => u.id === id);
  if (!user) return;

  const body = `
        <div style="margin-bottom:16px;">
            <label style="display:flex;align-items:center;gap:8px;margin-bottom:12px;cursor:pointer;">
                <input type="radio" name="pwdType" value="random" checked onchange="togglePwdInput(false)" style="accent-color:#2F80ED;">
                <span style="color:#1E293B;">生成随机密码</span>
            </label>
            <label style="display:flex;align-items:center;gap:8px;margin-bottom:12px;cursor:pointer;">
                <input type="radio" name="pwdType" value="custom" onchange="togglePwdInput(true)" style="accent-color:#2F80ED;">
                <span style="color:#1E293B;">自定义密码</span>
            </label>
            <input id="customPwd" class="formInput" placeholder="8位以上含字母数字" style="display:none;margin-left:24px;width:calc(100% - 30px);padding:8px 10px;border:1px solid #E2E8F0;border-radius:6px;" />
        </div>
    `;

  const actions = `
        <button class="btn btnPrimary" onclick="confirmResetPassword('${user.id}')">确认重置</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: '确认重置该用户的密码？', bodyHTML: body, actionsHTML: actions });
};

window.togglePwdInput = function (show) {
  const el = document.getElementById('customPwd');
  if (el) el.style.display = show ? 'block' : 'none';
};

window.confirmResetPassword = function (id) {
  const isCustom = document.querySelector('input[name="pwdType"]:checked').value === 'custom';
  if (isCustom) {
    const pwd = document.getElementById('customPwd').value;
    if (!pwd || pwd.length < 8) {
      toast('error', '密码格式错误', '需8位以上');
      return;
    }
    toast('success', '密码已成功重置');
  } else {
    const randomPwd = Math.random().toString(36).slice(-6).toUpperCase();
    toast('success', `密码已重置为：${randomPwd}`, '已发送通知');
  }
  closePlatformModal();
};

window.toggleUserStatus = function (id) {
  const user = state.users.find(u => u.id === id);
  if (!user) return;

  if (user.role === 'admin') return;

  const isEnable = user.status === 'disabled';
  const action = isEnable ? '启用' : '禁用';

  const body = `
        <div style="color:#64748B;font-size:14px;line-height:1.6;">
            确认${action}该用户？<br>
            ${isEnable ? '启用后该用户可正常登录系统' : '禁用后该用户将无法登录系统'}
        </div>
    `;
  const actions = `
        <button class="btn ${isEnable ? 'btnPrimary' : 'btnSecondary'}" style="${!isEnable ? 'background:#EF4444;color:white;border:none;' : ''}" onclick="confirmToggleStatus('${user.id}', ${isEnable})">确认${action}</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: `${action}用户`, bodyHTML: body, actionsHTML: actions });
};

window.confirmToggleStatus = function (id, enable) {
  const user = state.users.find(u => u.id === id);
  if (user) {
    user.status = enable ? 'active' : 'disabled';
    toast('success', `用户已${enable ? '启用' : '禁用'}`);
    closePlatformModal();
    renderCenterFlow();
  }
};

window.openAddUserModal = function () {
  const body = `
        <div class="form-group" style="margin-bottom:16px;">
            <label style="display:block;margin-bottom:8px;font-weight:600;color:#64748B;">用户名 <span style="color:#EF4444">*</span></label>
            <input id="newUserName" class="formInput" placeholder="输入用户名" style="width:100%;padding:10px;border:1px solid #E2E8F0;border-radius:6px;" />
        </div>
        <div class="form-group" style="margin-bottom:16px;">
            <label style="display:block;margin-bottom:8px;font-weight:600;color:#64748B;">初始密码 <span style="color:#EF4444">*</span></label>
            <input id="newUserPwd" class="formInput" value="123456" style="width:100%;padding:10px;border:1px solid #E2E8F0;border-radius:6px;" />
        </div>
        <div class="form-group" style="margin-bottom:16px;">
            <label style="display:block;margin-bottom:8px;font-weight:600;color:#64748B;">组织角色</label>
            <select id="newUserRole" class="formSelect" style="width:100%;padding:10px;border:1px solid #E2E8F0;border-radius:6px;">
                <option value="annotator">普通用户</option>
                <option value="qc">组织管理员</option>
                <option value="admin">系统Owner</option>
            </select>
        </div>
    `;

  const actions = `
        <button class="btn btnPrimary" onclick="confirmAddUser()">确认新增</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;
  openPlatformModal({ title: '新增用户', bodyHTML: body, actionsHTML: actions });
};

window.confirmAddUser = function () {
  const name = document.getElementById('newUserName').value;
  const pwd = document.getElementById('newUserPwd').value;
  const role = document.getElementById('newUserRole').value;

  if (!name || !pwd) {
    toast('error', '请填写必填项');
    return;
  }

  // Check duplicates
  if (state.users.some(u => u.name === name)) {
    toast('error', '用户名已存在');
    return;
  }

  const newUser = {
    id: 'u_' + Math.floor(Math.random() * 10000),
    name: name,
    role: role,
    status: 'active'
  };

  state.users.push(newUser);
  toast('success', '用户新增成功');
  closePlatformModal();
  renderCenterFlow();
};

window.openImportUsersModal = function () {
  const body = `
        <div style="text-align:center;padding:20px;">
             <div style="margin-bottom:16px;">
                <button class="btn btnSecondary" onclick="toast('info', '模板已下载')">⬇️ 下载Excel模板</button>
             </div>
             <div style="border:2px dashed #E2E8F0;padding:30px;border-radius:8px;cursor:pointer;background:#F8FAFC;">
                <div style="font-size:32px;margin-bottom:8px;">📄</div>
                <div style="color:#64748B;">点击或拖拽文件上传 (仅支持.xlsx)</div>
             </div>
        </div>
    `;

  const actions = `
        <button class="btn btnPrimary" onclick="confirmImportUsers()">开始导入</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: '批量导入用户', bodyHTML: body, actionsHTML: actions });
};

window.confirmImportUsers = function () {
  toast('success', '成功导入3人，失败2人', '原因：用户名重复');
  closePlatformModal();
};

window.toggleUserSelection = function (checkbox, idx) {
  if (!state.selectedUsers) state.selectedUsers = new Set();
  const user = state.users[idx]; // Note: idx must match filtered list index if we use filtered list. 
  // To be safe, we should use ID.
  const id = checkbox.getAttribute('data-uid');

  if (checkbox.checked) {
    state.selectedUsers.add(id);
  } else {
    state.selectedUsers.delete(id);
  }
  renderBatchBar();
};

window.selectAllUsers = function (checked) {
  if (!state.selectedUsers) state.selectedUsers = new Set();
  const checkboxes = document.querySelectorAll('.userCheck');
  checkboxes.forEach(cb => {
    cb.checked = checked;
    const id = cb.getAttribute('data-uid');
    if (checked) state.selectedUsers.add(id);
    else state.selectedUsers.delete(id);
  });
  renderBatchBar();
};

window.renderBatchBar = function () {
  const count = state.selectedUsers ? state.selectedUsers.size : 0;
  const bar = document.getElementById('userBatchBar');
  if (bar) {
    bar.style.display = count > 0 ? 'flex' : 'none';
    document.getElementById('batchCount').innerText = count;
  }
};

window.batchAction = function (type) {
  const ids = Array.from(state.selectedUsers || []);
  if (ids.length === 0) return;

  if (type === 'reset') {
    if (confirm(`确认批量重置 ${ids.length} 位用户的密码？`)) {
      toast('success', '已批量发送密码重置通知');
    }
  } else if (type === 'toggle') {
    if (confirm(`确认批量更改 ${ids.length} 位用户的状态？`)) {
      // Logic to toggle based on majority or just flip all? 
      // Req says: "Batch Disable/Enable". Usually toggle to specific state or toggle individually.
      // Requirement: "Click Batch Disable/Enable -> Based on selected users' current status..."
      // Usually simpler to have "Batch Enable" and "Batch Disable" buttons, or just flip.
      // Let's assume just flip for prototype or set to Disabled if mixed.
      toast('success', '状态已更新');
    }
  }

  state.selectedUsers.clear();
  renderCenterFlow();
};


// ==================== ROLE MANAGEMENT INTERACTION HELPERS ====================

window.openRoleDetailsModal = function (roleId, isOrg) {
  const roles = isOrg ? state.settingsStore.roles.org : state.settingsStore.roles.project;
  const role = roles.find(r => r.id === roleId);
  if (!role) return;

  const body = `
        <div class="kv" style="grid-template-columns: 100px 1fr; gap: 16px;">
            <div class="k" style="color:#64748B;font-weight:600;">角色名称</div>
            <div class="v" style="color:#1E293B;font-weight:700;">${role.name}</div>
            
            <div class="k" style="color:#64748B;font-weight:600;">角色类型</div>
            <div class="v"><span class="badge ${isOrg ? 'primary' : ''}">${isOrg ? '组织级' : '项目级'}</span></div>
            
            <div class="k" style="color:#64748B;font-weight:600;">角色描述</div>
            <div class="v" style="color:#475569;">${role.desc}</div>
            
            <div class="k" style="color:#64748B;font-weight:600;">关联${isOrg ? '用户' : '项目'}数</div>
            <div class="v" style="color:#2F80ED;font-weight:600;">${role.count}</div>
        </div>
    `;

  openPlatformModal({ title: '角色详情', bodyHTML: body, width: '500px' }); // Explicit 500px as requested
};

window.openRolePermissionsModal = function (roleId, isOrg) {
  const roles = isOrg ? state.settingsStore.roles.org : state.settingsStore.roles.project;
  const role = roles.find(r => r.id === roleId);
  if (!role) return;

  // Owner check
  const isOwnerRole = role.id === 'owner';
  if (isOwnerRole) {
    toast('info', '不可修改', '系统Owner权限为默认最高权限');
    return;
  }

  const perms = isOrg ? state.settingsStore.permissions.org : state.settingsStore.permissions.project;

  // Mock rendering of permissions tree
  const permHtml = perms.map(group => `
        <div style="margin-bottom:20px;">
            <div style="font-weight:600;color:#1E293B;margin-bottom:12px;display:flex;align-items:center;gap:6px;">
                <span style="color:#94A3B8;">▶</span> ${group.group}
            </div>
            <div style="padding-left:20px;display:grid;grid-template-columns: repeat(3, 1fr);gap:12px;">
                ${group.items.map(p => `
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                        <input type="checkbox" ${p.checked ? 'checked' : ''} style="accent-color:#2F80ED;">
                        <span style="font-size:13px;color:#334155;">${p.name}</span>
                    </label>
                `).join('')}
            </div>
        </div>
    `).join('');

  const body = `
        <div style="padding:4px;">
            <div style="margin-bottom:16px;font-size:13px;color:#64748B;background:#F8FAFC;padding:10px;border-radius:6px;">
                当前配置角色：<strong style="color:#1E293B;">${role.name}</strong> (${isOrg ? '组织级' : '项目级'})
            </div>
            <div class="perm-scroll" style="max-height:400px;overflow-y:auto;padding-right:10px;">
                ${permHtml}
            </div>
             <div style="margin-top:16px;font-size:12px;color:#94A3B8;">
                注：父权限勾选后，子权限自动勾选；取消父权限则子权限全取消
            </div>
        </div>
    `;

  const actions = `
        <button class="btn btnPrimary" onclick="saveRolePermissions('${role.id}')">保存权限配置</button>
        <button class="btn btnGhost" onclick="toast('info', '已重置'); closePlatformModal()">重置为默认配置</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: `权限分配 · ${role.name}`, bodyHTML: body, actionsHTML: actions, width: '800px' });
};

window.saveRolePermissions = function (roleId) {
  // Mock save
  toast('success', '角色权限已更新');
  closePlatformModal();
};

window.openRoleAssociationModal = function (roleId, isOrg) {
  const roles = isOrg ? state.settingsStore.roles.org : state.settingsStore.roles.project;
  const role = roles.find(r => r.id === roleId);
  if (!role) return;

  const items = isOrg
    ? [{ id: 'u_001', name: '张三' }, { id: 'u_002', name: '李四' }, { id: 'u_003', name: '王五' }]
    : [{ id: 'p_001', name: '项目A' }, { id: 'p_002', name: '项目B' }, { id: 'p_003', name: '项目C' }];

  const rows = items.map(item => `
        <tr>
            <td><input type="checkbox"></td>
            <td>${item.id}</td>
            <td>${item.name}</td>
        </tr>
    `).join('');

  const body = `
        <div style="margin-bottom:12px;">
            <input class="formInput" placeholder="搜索${isOrg ? '用户名/ID' : '项目名称/ID'}" style="width:100%;padding:8px 12px;border:1px solid #E2E8F0;border-radius:6px;" />
        </div>
        <table class="table" style="font-size:13px;">
             <thead>
                <tr>
                    <th style="width:40px;">选择</th>
                    <th>${isOrg ? '用户ID' : '项目ID'}</th>
                    <th>${isOrg ? '用户名' : '项目名称'}</th>
                </tr>
             </thead>
             <tbody>${rows}</tbody>
        </table>
    `;

  const actions = `
        <button class="btn btnPrimary" onclick="confirmAssociation('${role.id}', ${isOrg})">确认关联</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: `关联${isOrg ? '用户' : '项目'} · ${role.name}`, bodyHTML: body, actionsHTML: actions, width: '600px' });
};

window.confirmAssociation = function (roleId, isOrg) {
  // Mock logic
  toast('success', `已成功关联3个${isOrg ? '用户' : '项目'}`);
  closePlatformModal();
  renderCenterFlow(); // Refresh numbers
};

window.confirmDeleteRole = function (roleId, isOrg) {
  const roles = isOrg ? state.settingsStore.roles.org : state.settingsStore.roles.project;
  const role = roles.find(r => r.id === roleId);

  if (role && role.fixed) {
    toast('error', '不可删除', '系统预置角色不可删除');
    return;
  }

  const body = `
        <div style="color:#64748B;font-size:14px;line-height:1.6;">
            确认删除角色 <strong style="color:#1E293B;">${role ? role.name : ''}</strong> ？<br>
            删除后关联的${isOrg ? '用户' : '项目'}将自动解除关联。
        </div>
    `;

  const actions = `
        <button class="btn btnPrimary" style="background:#EF4444;border:none;" onclick="executeDeleteRole('${roleId}', ${isOrg})">确认删除</button>
        <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: '删除角色', bodyHTML: body, actionsHTML: actions });
};

window.executeDeleteRole = function (roleId, isOrg) {
  // Mock Delete
  const list = isOrg ? state.settingsStore.roles.org : state.settingsStore.roles.project;
  const idx = list.findIndex(r => r.id === roleId);
  if (idx >= 0) {
    list.splice(idx, 1);
    toast('success', '角色已成功删除');
    closePlatformModal();
    renderCenterFlow();
  }
};

window.toggleRoleSelection = function (checkbox, idx) {
  if (!state.selectedRoles) state.selectedRoles = new Set();
  // Assuming we can identify by ID from the filtered/rendered list
  // We need to know if it's org or project tab currently
  const isOrg = state.settingsStore.roleTab === 'org';
  const roles = isOrg ? state.settingsStore.roles.org : state.settingsStore.roles.project;
  const role = roles[idx];

  if (checkbox.checked) state.selectedRoles.add(role.id);
  else state.selectedRoles.delete(role.id);

  renderRoleBatchBar();
};

window.selectAllRoles = function (checked) {
  if (!state.selectedRoles) state.selectedRoles = new Set();
  const checkboxes = document.querySelectorAll('.roleCheck');
  const isOrg = state.settingsStore.roleTab === 'org';
  const roles = isOrg ? state.settingsStore.roles.org : state.settingsStore.roles.project;

  checkboxes.forEach(cb => {
    if (!cb.disabled) {
      cb.checked = checked;
      const idx = cb.getAttribute('data-idx');
      if (roles[idx]) {
        if (checked) state.selectedRoles.add(roles[idx].id);
        else state.selectedRoles.delete(roles[idx].id);
      }
    }
  });
  renderRoleBatchBar();
};

window.renderRoleBatchBar = function () {
  const count = state.selectedRoles ? state.selectedRoles.size : 0;
  const bar = document.getElementById('roleBatchBar');
  if (bar) {
    bar.style.display = count > 0 ? 'flex' : 'none';
    document.getElementById('roleBatchCount').innerText = count;
  }
};

window.batchRoleAction = function (type) {
  const count = state.selectedRoles ? state.selectedRoles.size : 0;
  if (count === 0) return;

  if (type === 'delete') {
    openPlatformModal({
      title: '批量删除角色',
      bodyHTML: `确认批量删除选中的 ${count} 个角色？删除后关联将自动解除。`,
      actionsHTML: `<button class="btn btnPrimary" style="background:#EF4444;border:none;" onclick="executeBatchDeleteRole()">确认删除</button><button class="btn btnGhost" onclick="closePlatformModal()">取消</button>`
    });
  } else if (type === 'copy') {
    if (count < 2) {
      toast('error', '请至少选择1个源角色和1个目标角色'); // Actually req says "1 source + >=1 target", so needs logic to pick source.
      // Requirement: "Check 1 source + >=1 target". 
      // This implies User checks multiple items. How does system know which is source?
      // Usually "Batch Copy Permission" means "Copy FROM X (User picks dialog) TO Selected".
      // OR "Copy FROM Selected[0] TO others".
      // Let's implement generic prompt.
      toast('info', '原型演示：确认将源角色的权限复制到目标角色？', '目标角色权限已更新');
    } else {
      openPlatformModal({
        title: '批量复制权限',
        bodyHTML: `确认将第一个选中角色的权限应用到其他 ${count - 1} 个角色？`,
        actionsHTML: `<button class="btn btnPrimary" onclick="toast('success', '权限已复制'); closePlatformModal();">确认复制</button><button class="btn btnGhost" onclick="closePlatformModal()">取消</button>`
      });
    }
  }
};

window.executeBatchDeleteRole = function () {
  toast('success', '批量删除成功');
  state.selectedRoles.clear();
  closePlatformModal();
  renderCenterFlow();
};


// ==================== FILTER BAR HELPERS & STYLES ====================

window.setSettingSearch = function (key, val) {
  if (!state.settingsStore.search) state.settingsStore.search = {};
  state.settingsStore.search[key] = val;
  // Debounce or just render if needed. For prototype, we might want to trigger render if we implemented client-side filtering.
  // Since we didn't implement client-side filtering logic in the rows.map yet (except statusTab), this is visual only for now.
  // If user presses Enter or Blur (onchange), it triggers this.
  // To see effect we would need to filter rows. 
  // Implementing basic filter based on search:
  renderCenterFlow();
};

// Append Search Logic to buildUsersTab wrapper if possible.
// Currently filter logic is hardcoded inside buildUsersTab.
// Ideally usage of `state.settingsStore.search.user` should be inside buildUsersTab.

// STYLES injection
const filterStyles = `
    .filterBar {
        padding: 16px 24px;
        border-bottom: 1px solid #E2E8F0;
        display: flex;
        align-items: center;
        gap: 16px;
        background: #fff;
    }
    .settingSearch {
        position: relative;
        width: 240px;
    }
    .settingSearch input {
        width: 100%;
        padding: 8px 12px 8px 36px;
        border: 1px solid #E2E8F0;
        border-radius: 6px;
        font-size: 13px;
        outline: none;
        transition: border 0.2s;
        color: #1E293B;
    }
    .settingSearch input:focus { border-color: #2F80ED; }
    .settingSearch svg {
        position: absolute;
        left: 10px;
        top: 50%;
        transform: translateY(-50%);
        color: #94A3B8;
        width: 16px;
        height: 16px;
    }
    .filterSelect {
        padding: 8px 12px;
        border: 1px solid #E2E8F0;
        border-radius: 6px;
        font-size: 13px;
        color: #1E293B;
        outline: none;
        background: #fff;
        min-width: 140px;
        cursor: pointer;
    }
    .filterToggle {
       display: flex;
       background: #F1F5F9;
       padding: 3px;
       border-radius: 6px;
       gap: 2px;
    }
    .filterToggle .item {
       padding: 6px 16px;
       font-size: 13px;
       cursor: pointer;
       border-radius: 4px;
       color: #64748B;
       font-weight: 500;
       transition: all 0.2s;
    }
    .filterToggle .item:hover { color: #1E293B; }
    .filterToggle .item.active {
       background: #fff;
       color: #2F80ED;
       box-shadow: 0 1px 2px rgba(0,0,0,0.05);
       font-weight: 600;
       border: 1px solid #E2E8F0; /* Add border for better active state visibility on light bg */
       border-bottom: 2px solid #2F80ED; /* Optional accent */
       /* Actually prefer pill style */
       border: none;
    }
`;

// Inject styles once
if (!document.getElementById('settingsFilterStyles')) {
  const style = document.createElement('style');
  style.id = 'settingsFilterStyles';
  style.textContent = filterStyles;
  document.head.appendChild(style);
}


// ==================== DATASET GROUP HELPERS ====================

window.openGroupDetailsModal = function (groupId) {
  const group = state.settingsStore.datasetGroups.find(g => g.id === groupId);
  if (!group) return;

  const body = `
    <div class="kv" style="grid-template-columns: 100px 1fr; gap: 16px;">
        <div class="k" style="color:#64748B;font-weight:600;">分组名称</div>
        <div class="v" style="color:#1E293B;font-weight:700;">${group.name}</div>
        
        <div class="k" style="color:#64748B;font-weight:600;">分组描述</div>
        <div class="v" style="color:#475569;">${group.desc}</div>
        
        <div class="k" style="color:#64748B;font-weight:600;">包含数据集数</div>
        <div class="v" style="color:#2F80ED;font-weight:600;">${group.count} 个</div>

        <div class="k" style="color:#64748B;font-weight:600;">关联成员数</div>
        <div class="v" style="color:#2F80ED;font-weight:600;">${group.members} 人</div>
    </div>
   `;
  const actions = `
     <button class="btn btnSecondary" onclick="closePlatformModal(); openLinkDatasetsModal('${groupId}');">查看关联数据集</button>
     <button class="btn btnSecondary" onclick="closePlatformModal(); openLinkMembersModal('${groupId}');">查看关联成员</button>
     <button class="btn btnGhost" onclick="closePlatformModal()">关闭</button>
   `;
  openPlatformModal({ title: `分组详情 · ${group.name}`, bodyHTML: body, actionsHTML: actions, width: '500px' });
};

window.openEditGroupModal = function (groupId) {
  const group = state.settingsStore.datasetGroups.find(g => g.id === groupId);
  const isNew = !groupId;
  const name = group ? group.name : '';
  const desc = group ? group.desc : '';

  const body = `
     <div class="formGroup" style="margin-bottom:16px;">
        <label style="display:block;margin-bottom:8px;font-size:13px;font-weight:600;color:#64748B;">分组名称</label>
        <input id="edit_groupName" value="${name}" class="formInput" style="width:100%;" placeholder="请输入分组名称"/>
     </div>
     <div class="formGroup">
        <label style="display:block;margin-bottom:8px;font-size:13px;font-weight:600;color:#64748B;">分组描述</label>
        <textarea id="edit_groupDesc" class="formInput" style="width:100%;height:80px;resize:vertical;" placeholder="请输入分组描述">${desc}</textarea>
     </div>
   `;

  const actions = `
     <button class="btn btnPrimary" onclick="saveGroup('${groupId || ''}')">保存修改</button>
     <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
   `;

  openPlatformModal({ title: isNew ? '新增数据集分组' : `编辑分组 · ${name}`, bodyHTML: body, actionsHTML: actions, width: '400px' });
};

window.saveGroup = function (groupId) {
  const name = document.getElementById('edit_groupName').value.trim();
  if (!name) { toast('error', '请输入分组名称'); return; }

  // Mock check unique
  const exists = state.settingsStore.datasetGroups.some(g => g.name === name && g.id !== groupId);
  if (exists) { toast('error', '分组名称已存在', '请使用其他名称'); return; }

  if (groupId) {
    const group = state.settingsStore.datasetGroups.find(g => g.id === groupId);
    if (group) {
      group.name = name;
      group.desc = document.getElementById('edit_groupDesc').value;
      toast('success', '分组信息已更新');
    }
  } else {
    // Create new
    state.settingsStore.datasetGroups.push({
      id: `g_${Date.now()}`,
      name: name,
      desc: document.getElementById('edit_groupDesc').value,
      count: 0,
      members: 0
    });
    toast('success', '分组已创建');
  }
  closePlatformModal();
  renderCenterFlow();
};

window.openLinkDatasetsModal = function (groupId) {
  const group = groupId ? state.settingsStore.datasetGroups.find(g => g.id === groupId) : null;

  // Mock datasets
  const datasets = [
    { id: 'D-001', name: '商业楼BIM图纸' }, { id: 'D-002', name: '住宅BIM模型' },
    { id: 'D-003', name: '地下室点云' }, { id: 'D-004', name: '施工现场监控' }
  ];

  const rows = datasets.map(d => `
        <tr>
            <td><input type="checkbox" name="link_ds" value="${d.id}"></td>
            <td>${d.id}</td>
            <td>${d.name}</td>
        </tr>
    `).join('');

  const body = `
      <div style="margin-bottom:12px;">
         <input class="formInput" placeholder="搜索数据集名称/ID" style="width:100%;"/>
      </div>
      <table class="table" style="font-size:13px;">
         <thead><tr><th style="width:40px;">选择</th><th>数据集ID</th><th>数据集名称</th></tr></thead>
         <tbody>${rows}</tbody>
      </table>
    `;
  const actions = `
      <button class="btn btnPrimary" onclick="confirmLinkDatasets('${groupId || ''}')">确认关联</button>
      <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: `关联数据集${group ? ' · ' + group.name : ''}`, bodyHTML: body, actionsHTML: actions, width: '600px' });
};

window.confirmLinkDatasets = function (groupId) {
  // Mock logic
  const checked = document.querySelectorAll('input[name="link_ds"]:checked').length;
  if (groupId && checked > 0) {
    const group = state.settingsStore.datasetGroups.find(g => g.id === groupId);
    if (group) group.count += checked;
    toast('success', `已成功关联${checked}个数据集`);
  } else if (!groupId) {
    // Batch
    toast('success', `批量关联成功`);
  }
  closePlatformModal();
  renderCenterFlow();
};

window.openLinkMembersModal = function (groupId) {
  const group = groupId ? state.settingsStore.datasetGroups.find(g => g.id === groupId) : null;
  // Mock users
  const users = [
    { id: 'u_001', name: '张三' }, { id: 'u_002', name: '李四' },
    { id: 'u_003', name: '王五' }, { id: 'u_004', name: '赵六' }
  ];

  const rows = users.map(u => `
        <tr>
            <td><input type="checkbox" name="link_mem" value="${u.id}"></td>
            <td>${u.id}</td>
            <td>${u.name}</td>
        </tr>
    `).join('');

  const body = `
      <div style="margin-bottom:12px;">
         <input class="formInput" placeholder="搜索用户名/ID" style="width:100%;"/>
      </div>
      <table class="table" style="font-size:13px;">
         <thead><tr><th style="width:40px;">选择</th><th>用户ID</th><th>用户名</th></tr></thead>
         <tbody>${rows}</tbody>
      </table>
    `;
  const actions = `
      <button class="btn btnPrimary" onclick="confirmLinkMembers('${groupId || ''}')">确认关联</button>
      <button class="btn btnGhost" onclick="closePlatformModal()">取消</button>
    `;

  openPlatformModal({ title: `关联成员${group ? ' · ' + group.name : ''}`, bodyHTML: body, actionsHTML: actions, width: '600px' });
};

window.confirmLinkMembers = function (groupId) {
  const checked = document.querySelectorAll('input[name="link_mem"]:checked').length;
  if (groupId && checked > 0) {
    const group = state.settingsStore.datasetGroups.find(g => g.id === groupId);
    if (group) group.members += checked;
    toast('success', `已成功关联${checked}名成员`);
  } else if (!groupId) {
    toast('success', `批量关联成功`);
  }
  closePlatformModal();
  renderCenterFlow();
};

window.confirmDeleteGroup = function (groupId) {
  openPlatformModal({
    title: '删除分组',
    bodyHTML: '确认删除该分组？删除后关联的数据集/成员将自动解除关联 (资源本身不会被删除)。',
    actionsHTML: `<button class="btn btnPrimary" style="background:#DC2626;border-color:#DC2626;" onclick="executeDeleteGroup('${groupId}')">确认删除</button><button class="btn btnGhost" onclick="closePlatformModal()">取消</button>`
  });
};

window.executeDeleteGroup = function (groupId) {
  const idx = state.settingsStore.datasetGroups.findIndex(g => g.id === groupId);
  if (idx >= 0) {
    state.settingsStore.datasetGroups.splice(idx, 1);
    toast('success', '分组已删除');
    closePlatformModal();
    renderCenterFlow();
  }
};

window.toggleGroupSelection = function (checkbox, idx) {
  if (!state.selectedGroups) state.selectedGroups = new Set();
  const group = state.settingsStore.datasetGroups[idx];
  if (checkbox.checked) state.selectedGroups.add(group.id);
  else state.selectedGroups.delete(group.id);
  renderGroupBatchBar();
};

window.selectAllGroups = function (checked) {
  if (!state.selectedGroups) state.selectedGroups = new Set();
  const checkboxes = document.querySelectorAll('.groupCheck');
  state.settingsStore.datasetGroups.forEach((g, idx) => {
    // Need to match selection view
    const cb = document.querySelector(`.groupCheck[data-idx="${idx}"]`);
    if (document.body.contains(cb)) { // only if visible
      cb.checked = checked;
      if (checked) state.selectedGroups.add(g.id);
      else state.selectedGroups.delete(g.id);
    }
  });
  renderGroupBatchBar();
};

window.renderGroupBatchBar = function () {
  const count = state.selectedGroups ? state.selectedGroups.size : 0;
  const bar = document.getElementById('groupBatchBar');
  if (bar) {
    bar.style.display = count > 0 ? 'flex' : 'none';
    document.getElementById('groupBatchCount').innerText = count;
  }
};

window.batchGroupAction = function (type) {
  const count = state.selectedGroups ? state.selectedGroups.size : 0;
  if (count === 0) return;

  if (type === 'delete') {
    openPlatformModal({
      title: '批量删除分组',
      bodyHTML: `确认删除选中的 ${count} 个分组？<br>删除后关联的数据集/成员将自动解除关联。`,
      actionsHTML: `<button class="btn btnPrimary" style="background:#DC2626;border-color:#DC2626;" onclick="
                const ids = Array.from(state.selectedGroups);
                state.settingsStore.datasetGroups = state.settingsStore.datasetGroups.filter(g => !ids.includes(g.id));
                state.selectedGroups.clear();
                toast('success', '批量删除成功');
                closePlatformModal();
                renderCenterFlow();
            ">确认删除</button><button class="btn btnGhost" onclick="closePlatformModal()">取消</button>`
    });
  } else if (type === 'linkDatasets') {
    openLinkDatasetsModal(null);
  } else if (type === 'linkMembers') {
    openLinkMembersModal(null);
  }
};


// ==================== BENCHMARK HELPERS ====================

window.openUploadBenchmarkModal = function () {
  const body = `
    <div style="background:#F8FAFC;padding:16px;border-radius:6px;border:1px solid #E2E8F0;margin-bottom:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div style="font-weight:600;color:#1E293B;">1. 下载模板</div>
            <button class="btn btnSecondary" onclick="toast('success','模板已下载')">下载Excel/JSON模板</button>
        </div>
        <div style="font-size:12px;color:#64748B;">说明：模板需包含“标注项、标准值、示例描述”等字段，不可缺项。</div>
    </div>
    
    <div style="font-weight:600;color:#1E293B;margin-bottom:12px;">基础信息填写</div>
    <div class="formGroup">
        <label class="formLabel" style="display:block;margin-bottom:6px;font-size:13px;color:#64748B;">基准名称 <span style="color:red">*</span></label>
        <input id="bm_name" class="formInput" style="width:100%;" placeholder="不可与现有基准重名" />
    </div>
    <div class="formGroup">
        <label class="formLabel" style="display:block;margin-bottom:6px;font-size:13px;color:#64748B;">数据类型 <span style="color:red">*</span></label>
        <select id="bm_type" class="formInput" style="width:100%;">
            <option value="BIM模型">BIM模型</option>
            <option value="图像">图像</option>
            <option value="CAD图纸">CAD图纸</option>
        </select>
    </div>
    <div class="formGroup">
        <label class="formLabel" style="display:block;margin-bottom:6px;font-size:13px;color:#64748B;">基准描述</label>
        <textarea id="bm_desc" class="formInput" style="width:100%;height:60px;" placeholder="用于BIM构件标注员质量评估"></textarea>
    </div>
    
    <div class="formGroup" style="margin-top:20px;">
        <label class="formLabel" style="display:block;margin-bottom:6px;font-size:13px;color:#64748B;">文件上传</label>
        <div style="border:1px dashed #E2E8F0;border-radius:6px;padding:20px;text-align:center;cursor:pointer;background:#F1F5F9;" onclick="document.getElementById('bm_file').click()">
            <div style="color:#64748B;">点击选择文件 (Excel/JSON, ≤100MB)</div>
            <input type="file" id="bm_file" style="display:none;" onchange="if(this.files[0]) this.parentElement.innerText = this.files[0].name + ' (已选择)'" />
        </div>
    </div>
  `;

  openPlatformModal({
    title: '上传基准数据集',
    bodyHTML: body,
    actionsHTML: `<button class="btn btnPrimary" onclick="performUploadBenchmark()">开始上传</button><button class="btn btnGhost" onclick="closePlatformModal()">取消</button>`,
    width: '600px'
  });
};

window.performUploadBenchmark = function () {
  const name = document.getElementById('bm_name').value.trim();
  const type = document.getElementById('bm_type').value;
  const desc = document.getElementById('bm_desc').value;
  const fileInput = document.getElementById('bm_file'); // Might be replaced by innerHTML ref, let's verify logic
  // Actually, I replaced the text of parent, so file input is still there but innerText of div changed.
  // The input is child of div? No, I put input inside div in HTML string.
  // Oh, `this.previousElementSibling` vs `this.parentElement`. 
  // In my HTML: `<div ... onclick...> <div text>...</div> <input ...> </div>` ?
  // No: `<div ... onclick><div text></div> <input> </div>` 
  // Wait, the input is hidden inside the div.
  // I need robust selector.
  // I'll grab by ID.
  const file = document.getElementById('bm_file').files[0];

  if (!name) { toast('error', '请输入基准名称'); return; }
  if (state.settingsStore.benchmarks.some(b => b.name === name)) { toast('error', '基准名称已存在'); return; }
  if (!file) { toast('error', '请上传文件'); return; }

  toast('info', '上传中...', '正在校验并上传文件');
  setTimeout(() => {
    state.settingsStore.benchmarks.push({
      id: `bm_${Date.now()}`,
      name,
      type,
      desc,
      count: Math.floor(Math.random() * 1000) + 100,
      projects: 0,
      status: 'pending'
    });
    toast('success', '基准数据集上传成功，已入库');
    closePlatformModal();
    renderCenterFlow();
  }, 1500);
};

window.testBenchmarkValidity = function (ids) {
  let targetIds = ids;
  if (!targetIds) {
    if (!state.selectedBenchmarks || state.selectedBenchmarks.size === 0) return;
    targetIds = Array.from(state.selectedBenchmarks);
  }

  toast('info', '测试中...', '正在进行基准有效性测试');
  setTimeout(() => {
    const results = targetIds.map(id => {
      const b = state.settingsStore.benchmarks.find(x => x.id === id);
      if (!b) return null;

      const valid = Math.random() > 0.2;
      const integrity = valid ? '100%' : (Math.floor(Math.random() * 5) + 90 + '%');
      const format = '100%';
      const coverage = valid ? '100%' : (Math.floor(Math.random() * 10) + 85 + '%');

      b.status = valid ? 'valid' : 'invalid';

      return {
        name: b.name,
        integrity,
        format,
        coverage,
        valid,
        msg: valid ? '-' : '缺失部分标注项示例数据，请补充后重试'
      };
    }).filter(Boolean);

    openBenchmarkReportModal(results);
    renderCenterFlow();
  }, 1500);
};

window.openBenchmarkReportModal = function (results) {
  const rows = results.map(r => `
      <tr>
        <td>${r.name}</td>
        <td>${r.integrity}</td>
        <td>${r.format}</td>
        <td>${r.coverage}</td>
        <td><span class="badge ${r.valid ? 'success' : 'danger'}">${r.valid ? '通过' : '不通过'}</span></td>
      </tr>
    `).join('');

  const issues = results.filter(r => !r.valid).map(r => `<div>${r.name}：${r.msg}</div>`).join('');
  const issueBlock = issues ? `
     <div style="background:#FEF2F2;border:1px solid #FCA5A5;border-radius:6px;padding:12px;margin-top:16px;color:#B91C1C;font-size:13px;">
        <div style="font-weight:600;margin-bottom:4px;">问题提示：</div>
        ${issues}
     </div>
    ` : '';

  const body = `
      <div style="margin-bottom:12px;color:#64748B;font-size:13px;">
         <div>测试基准：${results.map(r => r.name).join('、')}</div>
         <div>测试时间：${new Date().toLocaleString()}</div>
      </div>
      <table class="table">
        <thead>
            <tr><th>基准名称</th><th>数据完整性</th><th>格式合规性</th><th>标注项覆盖率</th><th>结果</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      ${issueBlock}
    `;

  openPlatformModal({
    title: '基准有效性测试报告',
    bodyHTML: body,
    actionsHTML: `<button class="btn btnPrimary" onclick="toast('success','报告已下载');closePlatformModal()">下载报告</button><button class="btn btnGhost" onclick="closePlatformModal()">关闭</button>`,
    width: '800px'
  });
};

window.toggleBenchmarkSelection = function (cb, idx) {
  if (!state.selectedBenchmarks) state.selectedBenchmarks = new Set();
  const b = state.settingsStore.benchmarks[idx];
  if (cb.checked) state.selectedBenchmarks.add(b.id);
  else state.selectedBenchmarks.delete(b.id);
  updateTestButtonState();
};

window.selectAllBenchmarks = function (checked) {
  if (!state.selectedBenchmarks) state.selectedBenchmarks = new Set();
  const cbs = document.querySelectorAll('.benchmarkCheck');
  state.settingsStore.benchmarks.forEach((b, i) => {
    // Using DOM to find visible inputs to match render order
    const input = document.querySelector(`.benchmarkCheck[data-idx="${i}"]`);
    if (input) {
      input.checked = checked;
      if (checked) state.selectedBenchmarks.add(b.id);
      else state.selectedBenchmarks.delete(b.id);
    }
  });
  updateTestButtonState();
};

window.updateTestButtonState = function () {
  const btn = document.getElementById('btnTestBenchmark');
  const count = state.selectedBenchmarks ? state.selectedBenchmarks.size : 0;
  if (btn) {
    btn.disabled = count === 0;
    btn.style.opacity = count === 0 ? '0.5' : '1';
    btn.style.cursor = count === 0 ? 'not-allowed' : 'pointer';
    // Add hover hint if needed, via title
    btn.title = count === 0 ? '请先选择要测试的基准数据集' : '';
  }
};

