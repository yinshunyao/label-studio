const FLOW_META = {
  tasks: { title: '任务中心', desc: '任务列表、状态与全局配置', label: '任务', value: '-' },
  data: { title: '数据资产', desc: '数据源/数据集/治理与安全/高质量数据集' },
  config: { title: '任务配置', desc: '任务配置向导（规则、成员、发布）' },
  annotate: { title: '标注执行', desc: '标注工作台（工具箱+队列+属性', label: '进度', value: '-' },
  collab: { title: '质检审核', desc: '抽检/准确率阈值判定/打回整改/冻结发布', label: '状态', value: '-' },
  ai: { title: 'AI提效', desc: '预标注、批量算子与快捷键' },
  samples: { title: '样本列表', desc: '单个任务下的样本管理、筛选与快速进入', label: '任务', value: '-' },
  hq_ext: { title: '高质量数据集资源库', desc: '外部用户：检索可用HQ数据集并发起申请' }
};

const LIFECYCLE_STAGES = [
  { id: 'data', t: '数据接入/资产', flow: 'data' },
  { id: 'dataset', t: '数据集版本', flow: 'data' },
  { id: 'config', t: '任务配置', flow: 'config' },
  { id: 'annotate', t: '标注执行', flow: 'annotate' },
  { id: 'qa', t: '质检审核', flow: 'collab' },
  { id: 'feedback', t: '回流复用', flow: 'data' }
];

const MODULE_META = {
  cad: { dataset: '结构图纸数据集 v1', type: 'CAD图纸-结构层', progress: '3/20张' },
  bim: { dataset: 'BIM模型数据集 v1', type: 'BIM模型-管线工程', progress: '8/15个碰撞点' },
  video: { dataset: '安全巡检视频库 v1', type: '施工视频-安全巡检', progress: '12/30帧' },
  text: { dataset: '工程文档数据集 v1', type: '工程文本-验收报告', progress: '5/8条标注' }
};

const PLATFORM_DATA_SOURCES = [
  {
    id: 'ds_001',
    name: '结构图纸-清洗后样本集',
    dataset: '结构图纸数据集 v1',
    source: { project: '1号楼项目', phase: '设计阶段', type: 'CAD' },
    cleanJobId: 'clean_job_12031',
    cleanVersions: ['cv_2025_06_10', 'cv_2025_06_01'],
    sceneTags: ['设计阶段-构件标注', '结构专业'],
    slices: ['1号楼/结构/1-10层', '1号楼/结构/地下室', '地下车库/结构'],
    items: 1248,
    publish: {
      visibleTo: '项目组-结构专业/标注组A',
      timeWindow: '2025-06-01 ~ 2025-07-01',
      frozen: true,
      frozenReason: '发布后冻结清洗版本与切片，确保任务可追溯'
    }
  },
  {
    id: 'ds_002',
    name: '安全帽-清洗后图片集',
    dataset: '安全帽图片库 v1',
    source: { project: '1号楼项目', phase: '施工阶段', type: '图像' },
    cleanJobId: 'clean_job_9821',
    cleanVersions: ['cv_2025_05_20'],
    sceneTags: ['施工阶段-隐患识别', '安全文明'],
    slices: ['全量', '夜间场景抽样'],
    items: 100000,
    publish: {
      visibleTo: '安全组/标注组B',
      timeWindow: '长期有效',
      frozen: true,
      frozenReason: '数据源已发布到多个任务，变更需走再发布流程'
    }
  },
  {
    id: 'ds_003',
    name: 'BIM-碰撞点样本集',
    dataset: 'BIM模型数据集 v1',
    source: { project: '地下车库项目', phase: '施工阶段', type: 'BIM' },
    cleanJobId: 'clean_job_22007',
    cleanVersions: ['cv_2025_06_08'],
    sceneTags: ['施工阶段-碰撞复核', '机电管综'],
    slices: ['1号楼/机电/管综', '地下车库/管线'],
    items: 15320,
    publish: {
      visibleTo: '机电组/审核组',
      timeWindow: '2025-06-01 ~ 2025-08-31',
      frozen: false,
      frozenReason: '当前允许追加切片，但已发布任务仍引用旧版本'
    }
  }
];

const PLATFORM_STANDARDS = [
  {
    id: 'std_001',
    lib: '住建多模态规范库',
    name: '图纸构件标注规范',
    sceneTags: ['设计阶段-构件标注'],
    versions: [
      {
        version: 'v1.2',
        template: 'LabelStudio-结构构件模板',
        templateJson: {
          task: 'cad_component',
          labels: [
            { key: 'component_type', title: '构件类型', values: ['梁', '柱', '板', '墙', '门窗'] },
            { key: 'material', title: '材质', values: ['C30', 'C35', 'C40', '钢'] },
            { key: 'quality', title: '质量结论', values: ['合格', '不合格', '待确认'] }
          ],
          rules: [
            { id: 'r1', title: '几何闭合', level: 'must' },
            { id: 'r2', title: '构件类别必填', level: 'must' },
            { id: 'r3', title: '同层一致性≥95%', level: 'should' }
          ],
          acceptance: { precision: '≤5px', completeness: '≥98%', consistency: '≥95%' }
        },
        impact: { latest: true, msg: '最新版本：新增“质量结论”字段与一致性检查口径；历史任务不强制迁移，仅提示。' }
      },
      {
        version: 'v1.1',
        template: 'LabelStudio-结构构件模板',
        templateJson: {
          task: 'cad_component',
          labels: [
            { key: 'component_type', title: '构件类型', values: ['梁', '柱', '板', '墙'] },
            { key: 'material', title: '材质', values: ['C30', 'C35', 'C40'] }
          ],
          rules: [{ id: 'r1', title: '几何闭合', level: 'must' }, { id: 'r2', title: '构件类别必填', level: 'must' }],
          acceptance: { precision: '≤5px', completeness: '≥98%' }
        },
        impact: { latest: false, msg: '较旧版本：缺少“质量结论”字段；模板兼容但质检项较少。' }
      }
    ]
  },
  {
    id: 'std_002',
    lib: '住建多模态规范库',
    name: '施工安全隐患标注规范',
    sceneTags: ['施工阶段-隐患识别'],
    versions: [
      {
        version: 'v1.0',
        template: 'LabelStudio-安全隐患模板',
        templateJson: {
          task: 'site_safety',
          labels: [
            { key: 'hazard_type', title: '隐患类型', values: ['未戴安全帽', '未系安全带', '临边无防护', '违规用电'] },
            { key: 'level', title: '隐患等级', values: ['一般', '较大', '重大'] }
          ],
          rules: [{ id: 'r1', title: '同帧同人不重复', level: 'should' }],
          acceptance: { precision: '≤10px', completeness: '≥97%' }
        },
        impact: { latest: true, msg: '当前仅一个版本：如后续升级将提示字段新增/口径变化。' }
      }
    ]
  }
];

const PLATFORM_PRELABEL_MODELS = [
  {
    id: 'pm_001',
    name: '通用预标注',
    source: '自研',
    modalities: ['cad', 'bim', 'video', 'img', 'text'],
    sceneTags: ['设计阶段-构件标注', '施工阶段-隐患识别'],
    ioSchema: { input: '解析后的多模态样本', output: '候选标签/几何/置信度' },
    versions: ['v1', 'v2'],
    strategies: [
      { name: '默认策略', threshold: 0.95, topK: 5, lowConfToReview: true },
      { name: '高召回', threshold: 0.85, topK: 10, lowConfToReview: true },
      { name: '高精度', threshold: 0.97, topK: 3, lowConfToReview: false }
    ],
    runtime: { calls: 128430, avgLatencyMs: 180, failRate: 0.004 }
  },
  {
    id: 'pm_002',
    name: 'SafetyHatNet',
    source: '第三方',
    modalities: ['img', 'video'],
    sceneTags: ['施工阶段-隐患识别'],
    ioSchema: { input: '图片/视频关键帧', output: '安全帽佩戴类别/置信度' },
    versions: ['v2'],
    strategies: [
      { name: '默认策略', threshold: 0.90, topK: 3, lowConfToReview: true },
      { name: '高召回', threshold: 0.80, topK: 5, lowConfToReview: true }
    ],
    runtime: { calls: 542100, avgLatencyMs: 95, failRate: 0.012 }
  },
  {
    id: 'pm_003',
    name: 'OCR-FieldExtract',
    source: '自研',
    modalities: ['text', 'img'],
    sceneTags: ['工程文档抽取'],
    ioSchema: { input: 'PDF/图片/文本', output: '字段抽取JSON/置信度' },
    versions: ['v3'],
    strategies: [
      { name: '默认策略', threshold: 0.92, topK: 8, lowConfToReview: true },
      { name: '高精度', threshold: 0.97, topK: 3, lowConfToReview: false }
    ],
    runtime: { calls: 12080, avgLatencyMs: 420, failRate: 0.021 }
  }
];

const TOOLBOX = {
  cad: [
    {
      group: '基础标注', items: [
        { id: 'cad_rect', name: '矩形框', hint: 'Ctrl+R', kbd: 'Ctrl+R', icon: 'rect' },
        { id: 'cad_poly', name: '多边形', hint: '点勾轮廓', kbd: 'Ctrl+P', icon: 'poly' },
        { id: 'cad_line', name: '线条', hint: '辅助线/边界', kbd: '', icon: 'line' },
        { id: 'cad_text', name: '文本注释', hint: 'Ctrl+T', kbd: 'Ctrl+T', icon: 'text' }
      ]
    },
    {
      group: '工程专属', items: [
        { id: 'cad_component', name: '构件标注', hint: '构件库联动', kbd: '', icon: 'cube' },
        { id: 'cad_dim', name: '尺寸标注', hint: '黄色尺寸线', kbd: '', icon: 'ruler' },
        { id: 'cad_layers', name: '图层筛选', hint: '结构/给排水/电气', kbd: '', icon: 'layers', expandable: true }
      ]
    },
    {
      group: '批量操作', items: [
        { id: 'cad_copy', name: '复制标注', hint: '批量复制', kbd: '', icon: 'copy' },
        { id: 'cad_delete', name: '删除标注', hint: '批量删除', kbd: '', icon: 'trash', danger: true }
      ]
    }
  ],
  bim: [
    {
      group: 'BIM(3D)', items: [
        { id: 'bim_box', name: '3D立方体框选', hint: '框选构件', kbd: '', icon: 'cube' },
        { id: 'bim_poly', name: '3D点集轮廓', hint: '点勾轮廓', kbd: '', icon: 'wire' },
        { id: 'bim_layers', name: 'BIM分层显示', hint: '构件/系统分层', kbd: '', icon: 'layers', expandable: true }
      ]
    }
  ],
  video: [
    {
      group: '视频/图像', items: [
        { id: 'vid_seq', name: '时序框选', hint: '跨帧目标', kbd: 'Ctrl+R', icon: 'rect' },
        { id: 'vid_poly', name: '轮廓分割', hint: '点勾轮廓', kbd: 'Ctrl+P', icon: 'poly' },
        { id: 'vid_copy', name: '帧关联复制', hint: '复制到相邻帧', kbd: '', icon: 'copy' },
        { id: 'vid_play', name: '播放/暂停', hint: '当前暂停', kbd: '', icon: 'play' }
      ]
    }
  ],
  text: [
    {
      group: '基础标注', items: [
        { id: 'txt_entity', name: '实体标注', hint: '选中即标注', kbd: '', icon: 'highlight' },
        { id: 'txt_class', name: '分类标注', hint: '结果分类', kbd: '', icon: 'tag' }
      ]
    },
    {
      group: '工程专属', items: [
        { id: 'txt_change', name: '变更标注', hint: '变更部位', kbd: '', icon: 'edit' },
        { id: 'txt_accept', name: '验收标注', hint: '验收结论', kbd: '', icon: 'check' },
        { id: 'txt_kw', name: '关键词提取', hint: 'AI候选', kbd: '', icon: 'spark' }
      ]
    }
  ]
};

const ICONS = {
  rect: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="6" width="14" height="12" rx="2" /></svg>',
  poly: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7l6-2 8 6-3 8-9 2-2-8z" /></svg>',
  line: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18 20 6" /></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5h16v2"/><path d="M10 19h4"/><path d="M12 5v14"/></svg>',
  cube: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73L13 2.27a2 2 0 0 0-2 0L4 6.27A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.73z"/><path d="M12 22V12"/></svg>',
  ruler: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17 17 4l3 3L7 20H4v-3z"/><path d="M13 8l3 3"/><path d="M10 11l3 3"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="M2 12l10 5 10-5"/><path d="M2 17l10 5 10-5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><rect x="2" y="2" width="13" height="13" rx="2"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M4 21h16"/><path d="M19 6l-1 16H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
  wire: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10v10H7z"/><path d="M12 7v10"/><path d="M7 12h10"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-4.5 7-11a7 7 0 0 0-14 0c0 6.5 7 11 7 11z"/><path d="M12 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>',
  delta: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 3 20h18L12 3z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>',
  node: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="9" y="15" width="6" height="6" rx="1"/><path d="M9 6h6"/><path d="M6 9l6 6"/><path d="M18 9l-6 6"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3.4-7"/><path d="M21 3v6h-6"/></svg>',
  hand: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V6a2 2 0 1 1 4 0v6"/><path d="M12 12V5a2 2 0 1 1 4 0v8"/><path d="M16 10V7a2 2 0 1 1 4 0v9a5 5 0 0 1-5 5H9a4 4 0 0 1-4-4v-3a2 2 0 1 1 3 0v1"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>',
  circle: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/></svg>',
  task: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  track: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h6v6H4z"/><path d="M14 11h6v6h-6z"/><path d="M10 10l4 4"/><path d="M10 14l4-4"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5v14l11-7z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v16"/><path d="M18 6l-10 6 10 6z"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M18 4v16"/><path d="M6 6l10 6-10 6z"/></svg>',
  highlight: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l6-6 4 4-6 6"/><path d="M7 13l-2 8 8-2"/><path d="M14 7l3 3"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12V7a2 2 0 0 0-2-2h-5L4 14l6 6 9-9v-1"/><path d="M7 17l4 4"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8L12 2z"/><path d="M5 14l.9 2.6L8.5 17l-2.6.9L5 20l-.9-2.1L1.5 17l2.6-.4L5 14z"/></svg>'
  , more: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h.01"/><path d="M12 12h.01"/><path d="M19 12h.01"/></svg>'
};

function taskAnnoType(task) {
  const t = task || activeTask();
  return String(t?.annotationType || t?.draft?.anno?.annotationType || state.taskDraft?.anno?.annotationType || '');
}

function taskTypeKey(task) {
  const anno = taskAnnoType(task);
  if (anno.includes('分类')) return 'classification';
  if (anno.includes('分割')) return 'segmentation';
  return 'other';
}

function roleLabel(r) {
  return ({ annotator: '标注员', qc: '质检员', reviewer: '审核员', admin: '管理员', external: '外部用户' }[String(r || '')] || '标注员');
}

function isRoleAllowed(act) {
  const r = String(state.currentUser?.role || 'annotator');
  if (act === 'hq_approve') return r === 'reviewer' || r === 'admin';
  return true;
}

function typeLabel(t) {
  return ({
    cad: '图纸 CAD/IFC',
    bim: 'BIM模型',
    video: '施工视频',
    img: '监控图像/图片',
    text: '工程文本',
    pointcloud: '点云/3D',
    timeseries: '时序/传感'
  }[t] || t);
}

function inferInputTypeFromDataset(name) {
  const s = String(name || '');
  if (s.includes('图纸') || s.includes('结构')) return 'cad';
  if (s.includes('BIM') || s.includes('模型') || s.includes('IFC')) return 'bim';
  if (s.includes('文档') || s.includes('文本') || s.includes('报告')) return 'text';
  if (s.includes('视频')) return 'video';
  return 'img';
}

function normalizeInputType(v) {
  const s = String(v || '').toLowerCase();
  if (['img', 'image', '图片'].includes(s)) return 'img';
  if (['video', '视频'].includes(s)) return 'video';
  if (['text', 'txt', '文本'].includes(s)) return 'text';
  if (['cad', 'dwg', '图纸'].includes(s)) return 'cad';
  if (['bim', 'ifc', '模型'].includes(s)) return 'bim';
  if (['pointcloud', 'pcd', 'las', '点云', '3d'].includes(s)) return 'pointcloud';
  if (['timeseries', 'ts', '时序'].includes(s)) return 'timeseries';
  return 'img';
}

function moduleFromInputType(inputType) {
  const t = normalizeInputType(inputType);
  if (t === 'cad') return 'cad';
  if (t === 'bim') return 'bim';
  if (t === 'text') return 'text';
  return 'video';
}

function taskTypeText(task) {
  const input = normalizeInputType(task?.inputType || task?.draft?.inputType || state.taskDraft.inputType);
  const anno = task?.annotationType || task?.draft?.anno?.annotationType || state.taskDraft.anno?.annotationType || '—';
  return `${typeLabel(input)} · ${anno}`;
}

