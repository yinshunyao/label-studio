const state = {
    flow: 'tasks',
    module: 'cad',
    theme: 'light',
    currentUser: { id: 'u_zhang', name: '张工程师', avatar: '张', role: 'annotator' },
    users: [
        { id: 'u_zhang', name: '张工程师', role: 'annotator' },
        { id: 'u_li', name: '李工程师', role: 'annotator' },
        { id: 'u_qc', name: '质检员A', role: 'qc' },
        { id: 'u_rev', name: '审核员A', role: 'reviewer' },
        { id: 'u_admin', name: '管理员', role: 'admin' },
        { id: 'u_ext_a', name: '外部用户A', role: 'external' }
    ],
    notifications: [],
    rightCollapsed: false,
    leftCollapsed: false,
    dataAssetTab: 'source',
    hqDatasetTab: 'library',
    hqDatasetSubTab: 'all',
    settingsTab: 'users',
    dsToDatasetWizard: { open: false, dsId: '', step: 1, form: { biz: '', type: 'CAD', autoFilter: true, multi: 'current', format: 'dwg2018', dir: '分类标注-图纸', dedup: true, rename: true, building: '', component: '结构构件' }, progress: { pct: 0, stage: '' } },
    standardsStore: {
        tab: 'define',
        filter: 'all',
        filterCategory: 'all',
        standards: [],
        rules: []
    },
    dataSourceSelectedIds: [],
    hqAdminTab: 'list',
    hqExternalQuery: '',
    adminSyncing: { cfgPublish: false, dsSync: false, dsBatchGen: false, aiLink: false, aiBatch: false },
    datasetStore: null,
    locksByTask: {},
    worklist: { reworkOnly: false, qcView: 'pending' },
    annotateView: 'workspace',
    propFloatOpen: true,
    propFloatPos: { x: null, y: null },
    propFloatDragging: false,
    propFloatDragStart: { x: 0, y: 0, ox: 0, oy: 0 },
    cadMoreOpen: false,
    _draft: null,
    _workspacePickBound: false,
    _aiBound: false,
    ai: { candidates: [], selectedId: null, drag: null },
    activeTool: null,
    activeToolName: '',
    activeAnnoId: null,
    dirty: false,
    autosaveTimer: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    isPanning: false,
    panStart: { x: 0, y: 0, px: 0, py: 0 },
    history: [],
    redo: [],
    frame: 12,
    frameTotal: 150,
    playing: false,
    bimView: 'top',
    layers: { structure: true, plumbing: false, electrical: false },
    offline: false,
    pendingSwitch: null,
    propsDraft: {},
    activeTaskId: 'T-IMG-0001',
    tasksView: { q: '', status: 'all' },
    samplesView: { q: '', status: 'all', viewMode: 'thumbnail' },
    inspectorView: { q: '', status: 'all', activeTaskId: null, activeSampleId: null, rightPanelTab: 'judge' }, // judge, history
    reviewerView: { q: '', status: 'all' },
    tasks_inspector: [
        {
            id: 'QZ-001',
            name: '安全帽佩戴质检',
            relatedTask: 'T-IMG-0001',
            relatedTaskName: '图片分类-安全帽佩戴',
            dataset: '安全帽图片库 v1',
            samplingRate: '10%',
            status: '待质检',
            inputType: 'image',
            stats: { total: 1000, done: 0, pending: 1000 }
        },
        {
            id: 'QZ-002',
            name: 'CAD构件质检',
            relatedTask: 'T-CAD-0002',
            relatedTaskName: 'CAD构件识别-结构层',
            dataset: '结构图纸数据集 v1',
            samplingRate: '30%',
            status: '复检中',
            inputType: 'cad',
            stats: { total: 500, done: 300, pending: 200 }
        },
        {
            id: 'QZ-003',
            name: '裂缝标注质检',
            relatedTask: 'T-IMG-0003', // hypothetical
            relatedTaskName: '工程裂缝标注任务',
            dataset: '墙体数据集',
            samplingRate: '50%',
            status: '待质检',
            inputType: 'image',
            stats: { total: 800, done: 100, pending: 700 }
        },
        {
            id: 'QZ-004',
            name: 'BIM模型质检',
            relatedTask: 'T-BIM-0003',
            relatedTaskName: 'BIM模型质量检查',
            dataset: '建筑模型库 v2',
            samplingRate: '全检',
            status: '已完成',
            inputType: 'bim',
            stats: { total: 200, done: 200, pending: 0 }
        }
    ],
    tasks_reviewer: [
        {
            id: 'SH-001',
            name: '安全帽佩戴质检审核',
            relatedQcTask: '安全帽佩戴质检',
            dataset: '安全帽图片库v1',
            datasetType: 'general', // 通识
            status: 'todo', // 待审核
            inputType: 'image'
        },
        {
            id: 'SH-002',
            name: 'CAD构件质检审核',
            relatedQcTask: 'CAD构件识别质检',
            dataset: '结构图纸数据集v1',
            datasetType: 'industry_general', // 行业通识
            status: 'recheck', // 复核中
            inputType: 'cad'
        },
        {
            id: 'SH-003',
            name: '裂缝标注质检审核',
            relatedQcTask: '工程裂缝标注质检',
            dataset: '墙体数据集',
            datasetType: 'industry_special', // 行业专识
            status: 'todo', // 待审核
            inputType: 'image',
            isExpert: true
        },
        {
            id: 'SH-004',
            name: 'BIM模型质检审核',
            relatedQcTask: 'BIM模型质量质检',
            dataset: '建筑模型库v2',
            datasetType: 'industry_general',
            status: 'done', // 已完成
            inputType: 'bim'
        }
    ],
    // Mock details for reviewer workbench
    reviewer_mock_details: {
        compliance: {
            general: [
                { id: 1, name: '抽检比例合规性', req: '通识数据集≥10%', act: '10%', pass: true },
                { id: 2, name: '评分依据合规性', req: '符合GB/T 42755-2023', act: '符合', pass: true },
                { id: 3, name: '参与角色合规性', req: '普通质检员', act: '符合', pass: true }
            ],
            industry_general: [
                { id: 1, name: '抽检比例合规性', req: '行业通识数据集≥30%', act: '30%', pass: true },
                { id: 2, name: '评分依据合规性', req: '符合行业标准', act: '符合', pass: true },
                { id: 3, name: '参与角色合规性', req: '资深质检员', act: '符合', pass: true },
                { id: 4, name: '一致性核查合规性', req: '双人盲检一致性≥90%', act: '92%', pass: true }
            ],
            industry_special: [
                { id: 1, name: '抽检比例合规性', req: '行业专识数据集≥50%', act: '50%', pass: true },
                { id: 2, name: '评分依据合规性', req: '符合专项标准', act: '符合', pass: true },
                { id: 3, name: '参与角色合规性', req: '领域专家', act: '专家已介入', pass: true },
                { id: 4, name: '专家参与合规性', req: '专家复核率100%', act: '100%', pass: true }
            ]
        },
        reports: {
            general: {
                total: 6, passed: 5, rejected: 1,
                scores: { norm: 95, accuracy: 93 },
                conclusion: '符合通识数据集质量要求，评级：应用级',
                expert: null
            },
            industry_general: {
                total: 20, passed: 19, rejected: 1,
                scores: { norm: 96, accuracy: 95, consistency: 90 },
                conclusion: '符合行业通识数据集质量要求，评级：优秀级',
                expert: null
            },
            industry_special: {
                total: 6, passed: 6, rejected: 0,
                scores: { norm: 98, accuracy: 99 },
                conclusion: '符合行业专识数据集质量要求，评级：卓越级',
                expert: { name: '王教授', opinion: '标注专业性强，无明显逻辑错误，建议通过。' }
            }
        },
        recheck: {
            general: {
                issues: [
                    { id: 1, title: '抽检比例不足', req: '通识数据集≥10%', act: '8%（未达标）', status: 'fixed' },
                    { id: 2, title: '评分依据未标注', req: '需关联GB/T 42755-2023', act: '未关联', status: 'fixed' }
                ],
                diffs: {
                    1: {
                        before: { desc: '抽检样本数：8条（任务总量100条→8%）', record: '未补充抽检样本' },
                        after: { desc: '抽检样本数：10条（任务总量100条→10%）', samples: ['IMG-000009', 'IMG-000010'], record: '2条样本均判定通过' }
                    },
                    2: {
                        before: { desc: '评分依据：空', record: '无附件' },
                        after: { desc: '评分依据：GB/T 42755-2023', file: 'standard_v1.pdf', record: '已上传标准文档' }
                    }
                }
            },
            industry_general: {
                issues: [
                    { id: 1, title: '抽检比例不足', req: '行业通识数据集≥30%', act: '20%（未达标）', status: 'fixed' },
                    { id: 2, title: '一致性核查缺失', req: '需包含一致性评分', act: '无评分', status: 'fixed' }
                ],
                diffs: {
                    1: {
                        before: { desc: '抽检样本数：20条（任务总量100条→20%）', record: '未达标' },
                        after: { desc: '抽检样本数：30条（任务总量100条→30%）', samples: ['CAD-021', 'CAD-022', 'CAD-023'], record: '补充样本均符合要求' }
                    },
                    2: {
                        before: { desc: '一致性评分：未执行', record: '—' },
                        after: { desc: '一致性评分：92分（Kappa 0.88）', record: '双人盲检通过', extra: 'consistency' }
                    }
                }
            },
            industry_special: {
                issues: [
                    { id: 1, title: '专家复核意见未响应', req: '专家指出的构件分类错误需修正', act: '未修正', status: 'fixed' }
                ],
                diffs: {
                    1: {
                        before: { desc: '样本#L12分类：梁（实际为柱）', img: 'before_url' },
                        after: { desc: '样本#L12分类：柱', img: 'after_url', expertConfirm: true }
                    }
                }
            }
        }
    },
    // View state for reviewer workbench
    reviewerWorkbench: {
        auditResult: 'pass', // 'pass' or 'reject'
        rejectReason: '',
        comment: ''
    },

    hqStore: { datasets: [], requests: [] },
    queue: {
        q: '',
        status: 'todo',
        page: 1,
        pageSize: 200,
        focusId: null,
        selectedIds: [],
        keepSelection: true,
        selectedOnly: false,
        confMin: '',
        confMax: '',
        belowThrOnly: false,
        viewIds: [],
        scrollTop: 0,
        rowH: 78,
        useVirtual: false,
        groupCollapsed: { todo: false, review: false, done: false }
    },
    sampleDecisionsByTask: {},
    dispatchByTask: {},
    qcByTask: {},
    reviewByTask: {},
    importJobs: [],
    importWizard: { step: 1, source: '清单文件', total: 100000, sample: 50, status: 'idle' },
    _importTimers: {},
    cleanJobs: [],
    cleanWizard: { step: 1, template: '去重与命名规范', dryrun: true, status: 'idle' },
    _cleanTimers: {},
    tasks: [
        {
            id: 'T-IMG-0001',
            name: '图片分类-安全帽佩戴',
            status: '进行中',
            inputType: 'image',
            annotationType: '分类',
            module: 'video',
            stats: { total: 100000, done: 24530, passed: 23110, rejected: 1420 },
            workMode: 'review_prelabel',
            draft: {
                dataset: '安全帽图片库 v1',
                section: '1号楼-安全文明标段',
                scene: '安全帽佩戴检测',
                types: ['video'],
                step: 'scene',
                spec: { lib: '住建多模态规范库', name: '安全帽分类标注规范', version: 'v1.0', template: 'LabelStudio-图片分类模板' },
                label: { mode: '安全帽佩戴', hierarchy: '类别→置信度→备注', confidenceThreshold: 0.92, syncToLabelStudio: true },
                production: { assignMode: '按用户名分配', annotators: ['张三', '李四', '王五', '赵六'], reviewers1: ['审核员A'], reviewers2: ['质检负责人'], reviewFlow: '一审+二审', deliveryDays: 7, qcPassRate: 0.92, incentiveEnabled: true, baselinePerHour: 120, settlement: '按有效条目', unitPrice: 0.25, sampleRate: 0.10, trapRate: 0.03, kpiQuality: 0.6, kpiEfficiency: 0.4 },
                schedule: { splitBy: '分片', unitSize: 500, priority: '高', rlhfPriority: false, resource: 'CPU×8', maxConcurrency: 8, queue: 'FIFO', pool: '标注资源池-A', slaHours: 24 },
                collab: { round: 1, roundsTotal: 2, queuePending: 120, queuePassed: 23110, queueRejected: 1420, trapAccuracy: 0.94, arbitrationPending: 6, pauseDispatch: false }
            }
        },
        {
            id: 'T-CAD-0002',
            name: 'CAD构件识别-结构层',
            status: '草稿',
            inputType: 'cad',
            annotationType: '分割',
            module: 'cad',
            stats: { total: 20000, done: 0, passed: 0, rejected: 0 },
            draft: {
                dataset: '结构图纸数据集 v1',
                section: '1号楼-结构标段',
                scene: '图纸构件识别',
                types: ['cad'],
                step: 'scene',
                anno: { annotationType: '分割', prelabelEnabled: false, prelabelModel: '' },
                spec: { lib: '住建多模态规范库', name: '图纸构件标注规范', version: 'v1.2', template: 'LabelStudio-结构构件模板' },
                label: { mode: '工程构件', hierarchy: '构件→属性→质量结论', confidenceThreshold: 0.95, syncToLabelStudio: true },
                production: { assignMode: '按用户名分配', annotators: ['张三', '李四'], reviewers1: ['审核员A'], reviewers2: [], reviewFlow: '一审', deliveryDays: 7, qcPassRate: 0.92, incentiveEnabled: true, baselinePerHour: 120, settlement: '按有效条目', unitPrice: 1.8, sampleRate: 0.10, trapRate: 0.03, kpiQuality: 0.6, kpiEfficiency: 0.4 },
                schedule: { splitBy: '数据类型/难度', unitSize: 200, priority: '高', rlhfPriority: true, resource: 'GPU×2 / CPU×8', maxConcurrency: 6, queue: '优先级+SLA', pool: '标注资源池-A', slaHours: 48 },
                collab: { round: 1, roundsTotal: 3, queuePending: 6, queuePassed: 18, queueRejected: 2, trapAccuracy: 0.92, arbitrationPending: 3, pauseDispatch: false }
            }
        },
        {
            id: 'T-BIM-0003',
            name: 'BIM模型质量检查',
            status: '进行中',
            inputType: 'bim',
            annotationType: '检测',
            module: 'bim',
            stats: { total: 5000, done: 3200, passed: 3050, rejected: 150 },
            draft: {
                dataset: 'BIM模型库 v2',
                section: '2号楼-BIM标段',
                scene: 'BIM质量检测',
                types: ['bim'],
                step: 'scene',
                spec: { lib: '住建多模态规范库', name: 'BIM质量检查规范', version: 'v2.0', template: 'LabelStudio-BIM检测模板' },
                production: { assignMode: '按用户名分配', annotators: ['张三', '李四', '王五'], reviewers1: ['审核员A'], reviewers2: [], reviewFlow: '一审', deliveryDays: 10, qcPassRate: 0.90, settlement: '按有效条目', unitPrice: 2.5, sampleRate: 0.12 }
            }
        },
        {
            id: 'T-TXT-0004',
            name: '工程文档实体识别',
            status: '进行中',
            inputType: 'text',
            annotationType: 'NER',
            module: 'text',
            stats: { total: 15000, done: 100, passed: 0, rejected: 0 },
            draft: {
                dataset: '工程文档库 v1',
                section: '项目文档标段',
                scene: '文档实体识别',
                types: ['text'],
                step: 'scene',
                spec: { lib: '住建多模态规范库', name: '工程文档NER规范', version: 'v1.0', template: 'LabelStudio-NER模板' },
                production: { assignMode: '按用户名分配', annotators: ['张三', '李四'], reviewers1: ['审核员A'], deliveryDays: 14, qcPassRate: 0.95, settlement: '按有效条目', unitPrice: 0.8, sampleRate: 0.08 }
            }
        },
        {
            id: 'T-IMG-0005',
            name: '施工现场安全检测',
            status: '进行中',
            inputType: 'image',
            annotationType: '目标检测',
            module: 'video',
            stats: { total: 80000, done: 65000, passed: 63500, rejected: 1500 },
            draft: { dataset: '施工现场图片库 v3', section: '安全监控标段', scene: '施工安全检测', types: ['video'], step: 'scene', spec: { lib: '住建多模态规范库', name: '施工安全检测规范', version: 'v2.1', template: 'LabelStudio-目标检测模板' }, production: { assignMode: '按用户名分配', annotators: ['张三', '李四', '王五', '赵六', '钱七'], reviewers1: ['审核员A', '审核员B'], deliveryDays: 5, qcPassRate: 0.94, settlement: '按有效条目', unitPrice: 0.15, sampleRate: 0.05 } }
        },
        {
            id: 'T-CAD-0006',
            name: '建筑平面图标注',
            status: '已完成',
            inputType: 'cad',
            annotationType: '分割',
            module: 'cad',
            stats: { total: 3000, done: 3000, passed: 2985, rejected: 15 },
            draft: { dataset: '建筑平面图集 v1', section: '建筑专业标段', scene: '平面图构件识别', types: ['cad'], step: 'scene', spec: { lib: '住建多模态规范库', name: '建筑平面图标注规范', version: 'v1.5', template: 'LabelStudio-建筑构件模板' }, production: { assignMode: '按用户名分配', annotators: ['张三', '李四'], reviewers1: ['审核员A'], deliveryDays: 7, qcPassRate: 0.98, settlement: '按有效条目', unitPrice: 2.2, sampleRate: 0.10 } }
        },
        {
            id: 'T-VIDEO-0007',
            name: '施工进度视频分析',
            status: '草稿',
            inputType: 'video',
            annotationType: '视频标注',
            module: 'video',
            stats: { total: 1200, done: 0, passed: 0, rejected: 0 },
            draft: { dataset: '施工视频库 v1', section: '进度管理标段', scene: '施工进度追踪', types: ['video'], step: 'scene', spec: { lib: '住建多模态规范库', name: '施工视频标注规范', version: 'v1.0', template: 'LabelStudio-视频标注模板' }, production: { assignMode: '按用户名分配', annotators: ['张三', '李四', '王五'], reviewers1: ['审核员A'], deliveryDays: 20, qcPassRate: 0.90, settlement: '按有效条目', unitPrice: 5.0, sampleRate: 0.15 } }
        },
        {
            id: 'T-IMG-0008',
            name: '建材缺陷识别',
            status: '进行中',
            inputType: 'image',
            annotationType: '分类',
            module: 'video',
            stats: { total: 50000, done: 12000, passed: 11500, rejected: 500 },
            draft: { dataset: '建材检测图片库 v2', section: '质量检测标段', scene: '建材缺陷识别', types: ['video'], step: 'scene', spec: { lib: '住建多模态规范库', name: '建材缺陷分类规范', version: 'v1.8', template: 'LabelStudio-缺陷分类模板' }, production: { assignMode: '按用户名分配', annotators: ['张三', '李四', '王五'], reviewers1: ['审核员A'], deliveryDays: 12, qcPassRate: 0.93, settlement: '按有效条目', unitPrice: 0.3, sampleRate: 0.08 } }
        }
    ],
    taskDraft: {
        dataset: '结构图纸数据集 v1',
        section: '1号楼-结构标段',
        scene: '图纸构件识别',
        inputType: 'cad',
        types: ['cad', 'video', 'text'],
        step: 'scene',
        dataSource: {
            id: 'ds_001',
            name: '结构图纸-清洗后样本集',
            cleanVersion: 'cv_2025_06_10',
            items: 1248
        },
        anno: {
            annotationType: '构件识别',
            prelabelEnabled: false,
            prelabelModel: ''
        },
        prelabel: {},
        ingest: {
            imported: false,
            parsed: false,
            items: 0,
            lastImportAt: null,
            lastParseAt: null
        },
        spec: {
            lib: '住建多模态规范库',
            name: '图纸构件标注规范',
            version: 'v1.2',
            template: 'LabelStudio-结构构件模板'
        },
        label: {
            mode: '工程构件',
            hierarchy: '构件→属性→质量结论',
            confidenceThreshold: 0.95,
            syncToLabelStudio: true
        },
        production: {
            assignMode: '按用户名分配',
            annotators: ['张三', '李四'],
            reviewers1: ['审核员A'],
            reviewers2: [],
            reviewFlow: '一审',
            deliveryDays: 7,
            qcPassRate: 0.92,
            incentiveEnabled: true,
            baselinePerHour: 120,
            settlement: '按有效条目',
            unitPrice: 1.8,
            sampleRate: 0.10,
            trapRate: 0.03,
            kpiQuality: 0.6,
            kpiEfficiency: 0.4
        },
        schedule: {
            splitBy: '数据类型/难度',
            unitSize: 200,
            priority: '高',
            rlhfPriority: true,
            resource: 'GPU×2 / CPU×8',
            maxConcurrency: 6,
            queue: '优先级+SLA',
            pool: '标注资源池-A',
            slaHours: 48
        },
        collab: {
            round: 1,
            roundsTotal: 3,
            queuePending: 6,
            queuePassed: 18,
            queueRejected: 2,
            trapAccuracy: 0.92,
            arbitrationPending: 3,
            pauseDispatch: false
        }
    }
};

const STORAGE_KEY = 'mm_proto_state_v1';
const STORAGE_VERSION = 1;
let _persistTimer = null;

function dumpState() {
    return {
        v: STORAGE_VERSION,
        ts: Date.now(),
        state: {
            flow: state.flow,
            module: state.module,
            theme: state.theme,
            currentUser: state.currentUser,
            users: state.users,
            notifications: state.notifications,
            rightCollapsed: state.rightCollapsed,
            leftCollapsed: state.leftCollapsed,
            dataAssetTab: state.dataAssetTab,
            worklist: state.worklist,
            annotateView: state.annotateView,
            propFloatOpen: state.propFloatOpen,
            propFloatPos: state.propFloatPos,
            cadMoreOpen: state.cadMoreOpen,
            zoom: state.zoom,
            panX: state.panX,
            panY: state.panY,
            frame: state.frame,
            frameTotal: state.frameTotal,
            playing: state.playing,
            bimView: state.bimView,
            layers: state.layers,
            offline: state.offline,
            activeTaskId: state.activeTaskId,
            tasksView: state.tasksView,
            queue: state.queue,
            sampleDecisionsByTask: state.sampleDecisionsByTask,
            dispatchByTask: state.dispatchByTask,
            qcByTask: state.qcByTask,
            importJobs: state.importJobs,
            cleanJobs: state.cleanJobs,
            tasks: state.tasks,
            taskDraft: state.taskDraft
        }
    };
}

function applyDumpedState(next) {
    const s = next && next.state;
    if (!s || typeof s !== 'object') return;
    Object.keys(s).forEach(k => {
        try { state[k] = s[k]; } catch { }
    });
}

function persistState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(dumpState()));
    } catch { }
}

function schedulePersistState() {
    try {
        if (_persistTimer) clearTimeout(_persistTimer);
        _persistTimer = setTimeout(() => {
            _persistTimer = null;
            persistState();
        }, 450);
    } catch { }
}

function hydrateState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return;
        applyDumpedState(parsed);
    } catch { }
}

function getBootParams() {
    const o = (typeof window !== 'undefined' && window.BOOT_OVERRIDES && typeof window.BOOT_OVERRIDES === 'object') ? window.BOOT_OVERRIDES : {};
    const q = (() => {
        try {
            const sp = new URLSearchParams(location.search);
            const obj = {};
            ['flow', 'taskId', 'role', 'step'].forEach(k => {
                const v = sp.get(k);
                if (v) obj[k] = v;
            });
            return obj;
        } catch { return {}; }
    })();
    return Object.assign({}, o, q);
}

function applyBootParams(p) {
    const bp = p || {};
    if (bp.role) {
        const role = String(bp.role || '').trim();
        if (role) state.currentUser.role = role;
    }
    if (bp.taskId) {
        const id = String(bp.taskId || '').trim();
        if (id) state.activeTaskId = id;
    }
    if (bp.flow) {
        const f = String(bp.flow || '').trim();
        if (f) state.flow = f;
    }
    if (bp.step) {
        if (!state.taskDraft) state.taskDraft = {};
        state.taskDraft.step = String(bp.step || '').trim();
    }

    const r = String(state.currentUser?.role || '').trim();
    if (r === 'external') {
        state.currentUser.id = 'u_ext_a';
        state.currentUser.name = '外部用户A';
        state.currentUser.avatar = '外';
        state.flow = 'hq_ext';
    }
}

function activeTask() {
    return state.tasks.find(t => t.id === state.activeTaskId) || state.tasks[0];
}

function ensureTaskStores(taskId) {
    if (!state.sampleDecisionsByTask[taskId]) state.sampleDecisionsByTask[taskId] = {};
    if (!state.qcByTask[taskId]) {
        state.qcByTask[taskId] = {
            rfs: [],
            arbitrations: [],
            messages: [],
            exports: [],
            releaseArtifacts: [],
            _seeded: false,
            _seeding: false
        };
    }
    if (!state.locksByTask[taskId]) state.locksByTask[taskId] = {};

    try {
        seedQcMockData(taskId);
        seedSampleMockData(taskId);
    } catch { }
}

function locksStore() {
    const t = activeTask();
    if (!t) return {};
    ensureTaskStores(t.id);
    return state.locksByTask[t.id];
}

function releaseLock(sampleId) {
    const sid = String(sampleId || '');
    if (!sid) return;
    const store = locksStore();
    const cur = store[sid];
    if (cur && cur.userId === state.currentUser?.id) {
        delete store[sid];
    }
}

function acquireLock(sampleId) {
    const sid = String(sampleId || '');
    if (!sid) return false;
    const store = locksStore();
    const now = Date.now();
    const cur = store[sid];
    if (cur && cur.expiresAt > now && cur.userId !== state.currentUser?.id) {
        toast('error', '无法进入', `该样本正在由 ${cur.userName || '他人'} 处理`);
        return false;
    }
    store[sid] = {
        userId: state.currentUser?.id,
        userName: state.currentUser?.name,
        role: state.currentUser?.role,
        lockedAt: now,
        expiresAt: now + 3 * 60 * 1000
    };
    return true;
}

function moveFocusWithLock(fromSampleId, toSampleId) {
    const from = String(fromSampleId || '');
    const to = String(toSampleId || '');
    if (!to) return false;
    if (!acquireLock(to)) return false;
    if (from) releaseLock(from);
    state.queue.focusId = to;
    return true;
}

function decisions() {
    const t = activeTask();
    if (!t) return {};
    ensureTaskStores(t.id);
    return state.sampleDecisionsByTask[t.id];
}

function dispatchStore() {
    const t = activeTask();
    if (!t) return {};
    if (!state.dispatchByTask[t.id]) state.dispatchByTask[t.id] = {};
    return state.dispatchByTask[t.id];
}

function applyDispatch(sampleId, assignee) {
    const t = activeTask();
    if (!t || !sampleId || !assignee) return;
    const store = dispatchStore();
    store[sampleId] = { assignee, time: Date.now() };
}

function usersByRole(role) {
    const r = String(role || '').trim();
    return (state.users || []).filter(u => String(u.role || '') === r).map(u => u.name);
}

function queueEstimatePending(total, done) {
    const t = activeTask();
    if (!t || t.workMode !== 'review_prelabel') {
        return { review: 0, low: 0, todo: Math.max(0, total - done) };
    }
    const pending = Math.max(0, total - done);
    const sampleN = Math.min(2000, pending);
    if (sampleN <= 0) return { review: 0, low: 0, todo: 0 };

    let low = 0;
    let review = 0;
    for (let k = 1; k <= sampleN; k++) {
        const it = queueItemAt(done + k);
        if (it.status === 'low') low += 1;
        if (it.status === 'review') review += 1;
    }
    const ratioLow = low / sampleN;
    const ratioReview = review / sampleN;
    return {
        low: Math.round(ratioLow * pending),
        review: Math.round(ratioReview * pending),
        todo: Math.max(0, pending - Math.round(ratioLow * pending) - Math.round(ratioReview * pending))
    };
}

function peekLock(sampleId) {
    try {
        const sid = String(sampleId || '');
        if (!sid) return null;
        const t = activeTask();
        if (!t) return null;
        ensureTaskStores(t.id);
        const store = locksStore();
        const cur = store[sid];
        if (!cur) return null;
        const now = Date.now();
        if (cur.expiresAt && cur.expiresAt <= now) return null;
        return cur;
    } catch { return null; }
}

function sampleStatus(sampleId) {
    const sid = String(sampleId || '');
    if (!sid) return '';
    const d = decisions()[sid];
    if (d && d.status) return String(d.status);
    const it = queueItemById(sid);
    return String(it?.status || 'todo');
}

function checkAction(actionKey, ctx) {
    const k = String(actionKey || '');
    const o = ctx || {};
    const role = String(state.currentUser?.role || 'annotator');
    const sid = String(o.sampleId || state.queue?.focusId || '');
    const st = sid ? sampleStatus(sid) : '';
    const now = Date.now();

    const deny = (title, desc) => ({ ok: false, title: String(title || '操作受限'), desc: String(desc || '') });
    const ok = () => ({ ok: true, title: '', desc: '' });

    if (k === 'anno_save') {
        if (state.flow !== 'annotate') return deny('无法保存', '仅在“标注执行”工作台可保存');
        if (!(role === 'annotator' || role === 'admin')) return deny('权限不足', '仅标注员可保存标注');
        if (!sid) return deny('无法保存', '未选择样本');
        if (state.offline) return deny('保存失败', '当前处于离线状态，请恢复在线或使用离线标注同步');
        if (st === 'submitted') return deny('状态不允许', '该样本已提交质检，需打回后才能修改');
        if (st === 'passed') return deny('状态不允许', '该样本已通过质检并锁定版本，需走再标注/变更流程');
        const lock = peekLock(sid);
        if (lock && lock.userId && lock.userId !== state.currentUser?.id) {
            return deny('无法保存', `该样本正在由 ${lock.userName || '他人'} 处理`);
        }
        return ok();
    }

    if (k === 'anno_submit') {
        if (state.flow !== 'annotate') return deny('无法提交', '仅在“标注执行”工作台可提交');
        if (!(role === 'annotator' || role === 'admin')) return deny('权限不足', '仅标注员可提交质检');
        if (!sid) return deny('无法提交', '未选择样本');
        if (state.offline) return deny('提交失败', '离线状态下无法提交质检');
        if (state.dirty) return deny('提交失败', '存在未保存修改，请先保存后再提交');
        if (st === 'todo' || st === 'review' || st === 'low') return deny('无法提交', '请先保存标注后再提交质检');
        if (st === 'rejected') {
            try {
                const t = activeTask();
                if (!t) return deny('无法提交', '未找到任务');
                ensureTaskStores(t.id);
                const qc = qcState();
                const rf = (qc.rfs || []).slice().reverse().find(x => x && x.sampleId === sid && x.status === 'waiting');
                if (!rf) return deny('无法提交', '该样本处于打回状态：未找到待整改整改单');
            } catch {
                return deny('无法提交', '该样本处于打回状态：未找到待整改整改单');
            }
            return ok();
        }
        if (st === 'submitted') return deny('无需重复提交', '该样本已在质检队列');
        if (st === 'passed') return deny('无需提交', '该样本已通过质检');
        return ok();
    }

    if (k === 'anno_batch_pass' || k === 'anno_batch_reject') {
        if (state.flow !== 'annotate') return deny('无法执行', '仅在“标注执行”工作台可操作');
        if (role !== 'admin') return deny('权限不足', '该操作属于质检环节，仅管理员可用于演示快速调整');
        const ids = Array.isArray(o.sampleIds) ? o.sampleIds : [];
        if (!ids.length) return deny('未选择', '请先在队列中勾选条目');
        return ok();
    }

    if (k === 'anno_export') {
        if (state.flow !== 'annotate') return deny('无法导出', '仅在“标注执行”工作台可导出');
        const ids = Array.isArray(o.sampleIds) ? o.sampleIds : [];
        if (!ids.length) return deny('未选择', '请先在队列中勾选要导出的条目');
        return ok();
    }

    if (k === 'qc_pass' || k === 'qc_reject') {
        if (state.flow !== 'collab') return deny('无法执行', '仅在“质检审核”工作台可操作');
        if (!(role === 'qc' || role === 'admin')) return deny('权限不足', '仅质检员可操作抽检结果');
        const ids = Array.isArray(o.sampleIds) ? o.sampleIds : [];
        if (!ids.length) return deny('未选择', '请勾选待审项');
        const allowFrom = new Set(['submitted', 'review', 'low']);
        for (const id of ids) {
            const s = sampleStatus(id);
            if (!allowFrom.has(s)) return deny('状态不允许', `存在不可操作样本：${id}（当前状态：${s}）`);
        }
        return ok();
    }

    if (k === 'qc_evaluate') {
        if (state.flow !== 'collab') return deny('无法判定', '仅在“质检审核”工作台可判定');
        if (!(role === 'qc' || role === 'admin')) return deny('权限不足', '仅质检员可进行阈值判定');
        if (String(state.taskDraft.step || '') !== 'queue') return deny('无法判定', '请在“抽检队列”中进行判定');
        const sampled = $$('.chkReview').filter(x => x.getAttribute('data-sample') === '1');
        if (!sampled.length) return deny('无法判定', '当前列表没有抽检样本');
        const undecided = sampled.filter(el => {
            const id = el.getAttribute('data-sid');
            const s = sampleStatus(id);
            return !(s === 'passed' || s === 'rejected');
        });
        if (undecided.length) return deny('无法判定', '存在未处理的抽检样本，请先完成通过/打回');
        return ok();
    }

    if (k === 'qc_fix_create' || k === 'qc_fix_recheck') {
        if (state.flow !== 'collab') return deny('无法操作', '仅在“质检审核”工作台可操作');
        if (!(role === 'qc' || role === 'admin')) return deny('权限不足', '仅质检员可操作整改单/复检');
        return ok();
    }

    if (k === 'review_to_arbit') {
        if (state.flow !== 'collab') return deny('无法提交', '仅在“审核发布”工作台可提交仲裁');
        if (!(role === 'reviewer' || role === 'admin')) return deny('权限不足', '仅审核员可发起/处理仲裁');
        const ids = Array.isArray(o.sampleIds) ? o.sampleIds : [];
        if (!ids.length) return deny('未选择', '请勾选待审项后再提交仲裁');
        return ok();
    }

    if (k === 'review_arbit_decide') {
        if (state.flow !== 'collab') return deny('无法裁决', '仅在“审核发布”工作台可裁决');
        if (!(role === 'reviewer' || role === 'admin')) return deny('权限不足', '仅审核员可裁决仲裁');
        const qc = qcState();
        const lastOpen = [...(qc.arbitrations || [])].reverse().find(x => x.status === 'open');
        if (!lastOpen) return deny('无需裁决', '当前没有待裁决仲裁单');
        return ok();
    }

    if (k === 'review_freeze') {
        if (state.flow !== 'collab') return deny('无法冻结', '仅在“审核发布”工作台可冻结发布');
        if (!(role === 'reviewer' || role === 'admin')) return deny('权限不足', '仅审核员可冻结发布并入库');
        if (String(state.taskDraft.step || '') !== 'release') return deny('无法冻结', '请在“冻结发布”阶段执行入库');
        return ok();
    }

    return ok();
}

function loadTask(taskId) {
    const prev = state.tasks.find(x => x.id === state.activeTaskId);
    if (prev) {
        ensureTaskStores(prev.id);
        prev.draft = JSON.parse(JSON.stringify(state.taskDraft));
        prev.module = state.module;
        if (prev.workMode !== 'review_prelabel' && (state.queue.status === 'review' || state.queue.status === 'low')) {
            state.queue.status = 'todo';
        }
        if (state.queue.selectedOnly) {
            state.queue.selectedOnly = false;
        }
    }
    const t = state.tasks.find(x => x.id === taskId);
    if (!t) return;

    ensureTaskStores(taskId);
    state.activeTaskId = taskId;
    state.taskDraft = JSON.parse(JSON.stringify(t.draft));
    if (!state.taskDraft.inputType) {
        if (state.taskDraft.types && state.taskDraft.types.length) {
            state.taskDraft.inputType = normalizeInputType(state.taskDraft.types[0]);
        } else {
            state.taskDraft.inputType = normalizeInputType(t.inputType);
        }
    } else {
        state.taskDraft.inputType = normalizeInputType(state.taskDraft.inputType);
    }

    if (!state.taskDraft.anno) {
        state.taskDraft.anno = {
            annotationType: t.annotationType || '分类',
            prelabelEnabled: (t.workMode === 'review_prelabel'),
            prelabelModel: ''
        };
    } else {
        if (!state.taskDraft.anno.annotationType) state.taskDraft.anno.annotationType = t.annotationType || '分类';
        state.taskDraft.anno.prelabelEnabled = (t.workMode === 'review_prelabel');
    }

    syncPrelabelAuto();

    if (!state.taskDraft.ingest) {
        state.taskDraft.ingest = {
            imported: false,
            parsed: false,
            items: 0,
            lastImportAt: null,
            lastParseAt: null
        };
    } else {
        if (typeof state.taskDraft.ingest.imported !== 'boolean') state.taskDraft.ingest.imported = false;
        if (typeof state.taskDraft.ingest.parsed !== 'boolean') state.taskDraft.ingest.parsed = false;
        if (typeof state.taskDraft.ingest.items !== 'number') state.taskDraft.ingest.items = 0;
        if (!('lastImportAt' in state.taskDraft.ingest)) state.taskDraft.ingest.lastImportAt = null;
        if (!('lastParseAt' in state.taskDraft.ingest)) state.taskDraft.ingest.lastParseAt = null;
    }

    if (state.taskDraft.types && Array.isArray(state.taskDraft.types)) {
        state.taskDraft.types = [state.taskDraft.inputType];
    }
    state.module = t.module;
    state.queue.page = 1;
    state.queue.focusId = null;
    state.queue.selectedIds = [];
    state.queue.scrollTop = 0;
    if (state.queue.selectedOnly) state.queue.selectedOnly = false;
    if (t.workMode !== 'review_prelabel' && (state.queue.status === 'review' || state.queue.status === 'low')) {
        state.queue.status = 'todo';
    }
    syncTaskHeader();

    const meta = FLOW_META[state.flow] || FLOW_META.tasks;
    const role = String(state.currentUser?.role || '');
    const title = (state.flow === 'collab' && role === 'reviewer') ? '审核发布' : meta.title;
    $('#dataType').textContent = title;
    $('#progressLabel').textContent = meta.label;
    $('#progressText').textContent = meta.value;

    if (state.flow === 'annotate') {
        setModule(state.module);
    }

    renderLeftFlow();
    renderCenterFlow();
    renderRightFlow();
}

function isMultiPage() {
    try {
        if (window.BOOT_OVERRIDES && window.BOOT_OVERRIDES.multiPage) return true;
        const p = String(location.pathname || '').toLowerCase();
        return p.endsWith('/index.html') || p.endsWith('task-config.html') || p.endsWith('task-annotate.html') || p.endsWith('task-qc.html') || p.endsWith('task-review.html');
    } catch { return false; }
}

function isPreviewMode() {
    try {
        if (window.BOOT_OVERRIDES && window.BOOT_OVERRIDES.preview) return true;
        const sp = new URLSearchParams(location.search);
        const v = String(sp.get('preview') || '').toLowerCase();
        return v === '1' || v === 'true' || v === 'yes';
    } catch { return false; }
}

function currentPageKey() {
    try {
        const p = String(location.pathname || '').toLowerCase();
        if (p.endsWith('/index.html') || p.endsWith('index.html')) return 'index';
        if (p.endsWith('hq-external.html')) return 'hq_ext';
        if (p.endsWith('task-config.html')) return 'config';
        if (p.endsWith('task-annotate.html')) return 'annotate';
        if (p.endsWith('task-qc.html')) return 'qc';
        if (p.endsWith('task-review.html')) return 'review';
        return 'single';
    } catch { return 'single'; }
}

function navTo(page, params) {
    try { persistState(); } catch { }
    try {
        const sp = new URLSearchParams();
        const o = params || {};
        Object.keys(o).forEach(k => {
            const v = o[k];
            if (v === undefined || v === null || v === '') return;
            sp.set(k, String(v));
        });
        const qs = sp.toString();
        location.href = `${page}${qs ? ('?' + qs) : ''}`;
    } catch { }
}

function queueTotal() {
    const t = activeTask();
    return t?.stats?.total || 0;
}

function queueDone() {
    const t = activeTask();
    return t?.stats?.done || 0;
}

function queueItemAt(index) {
    const t = activeTask();
    const mod = t?.module || state.module;
    const prefix = (mod === 'cad') ? 'CAD' : (mod === 'bim') ? 'BIM' : (mod === 'text') ? 'TXT' : 'IMG';
    const num = String(index).padStart(6, '0');
    const id = `${prefix}-${num}`;
    const decided = decisions()[id];
    const disp = dispatchStore()[id];
    const baseDone = t?.stats?.done || 0;
    const baselineDone = index <= baseDone;
    const pseudo = Math.round((0.55 + (Math.sin(index * 0.31) + 1) * 0.225) * 100) / 100;
    const thr = t?.draft?.label?.confidenceThreshold || state.taskDraft.label.confidenceThreshold || 0.95;
    const prelabelEnabled = (t && t.workMode === 'review_prelabel');
    const status = decided ? decided.status
        : baselineDone ? 'done'
            : prelabelEnabled ? ((pseudo < thr) ? 'low' : 'review')
                : 'todo';
    const dispText = disp?.assignee ? ` · 已派单：${disp.assignee}` : '';
    const decidedText = decided
        ? (decided.status === 'passed' ? `已通过 · ${decided.label || '—'}`
            : decided.status === 'submitted' ? '已提交 · 等待质检'
                : decided.status === 'done' ? '已保存'
                    : decided.status === 'rejected' ? `已驳回 · ${decided.reason || '需复核'}`
                        : `已处理 · ${decided.label || '—'}`)
        : '';
    return {
        id,
        title: (mod === 'text') ? `文本片段 #${index}` : (mod === 'cad') ? `图纸页/块 #${index}` : `图片样本 #${index}`,
        confidence: pseudo,
        threshold: thr,
        status,
        assignee: disp?.assignee || '',
        sub: decided ? decidedText
            : (status === 'low') ? `低置信度：${Math.round(pseudo * 100)}%（建议复核）`
                : (status === 'review') ? `待审核：预标注候选（${Math.round(pseudo * 100)}%）`
                    : (status === 'done') ? '已标注'
                        : '未标注'
                        + dispText
    };
}

function queueItemById(sampleId) {
    const m = String(sampleId || '').match(/^(IMG|CAD|BIM|TXT)\-(\d{6})$/i);
    if (!m) return null;
    const idx = Number(m[2]);
    if (!idx) return null;
    return queueItemAt(idx);
}

function setDirty(v) {
    state.dirty = v;
    schedulePersistState();
}

function guardedSwitch(action, reasonText) {
    if (!state.dirty) {
        action();
        return Promise.resolve(true);
    }
    state.pendingSwitch = action;
    $('#confirmBody').textContent = `检测到未保存修改：${reasonText}。是否先保存再继续？`;
    $('#confirmMask').style.display = 'flex';
    return new Promise(resolve => {
        const cancel = $('#btnCancelSwitch');
        const save = $('#btnSaveAndSwitch');

        const clean = () => {
            $('#confirmMask').style.display = 'none';
            cancel.removeEventListener('click', onCancel);
            save.removeEventListener('click', onSave);
        };

        const onCancel = () => {
            clean();
            state.dirty = false;
            const fn = state.pendingSwitch;
            state.pendingSwitch = null;
            if (fn) fn();
            resolve(true);
        };

        const onSave = () => {
            doSave();
            clean();
            const fn = state.pendingSwitch;
            state.pendingSwitch = null;
            if (fn) fn();
            resolve(true);
        };

        cancel.addEventListener('click', onCancel);
        save.addEventListener('click', onSave);
    });
}

function seedSampleMockData(taskId) {
    if (!taskId) return;
    ensureTaskStores(taskId);
    const dec = state.sampleDecisionsByTask[taskId];
    if (!state.dispatchByTask[taskId]) state.dispatchByTask[taskId] = {};
    const disp = state.dispatchByTask[taskId];

    const task = state.tasks.find(t => t.id === taskId);
    const mod = task?.module || task?.inputType || 'image';
    const prefix = (mod === 'cad') ? 'CAD' : (mod === 'bim') ? 'BIM' : (mod === 'text') ? 'TXT' : 'IMG';

    // Seed some "done" and "rejected" (draft) items if empty
    if (Object.keys(dec).length === 0) {
        // Entries 1-5: Already Done
        for (let i = 1; i <= 5; i++) {
            const sid = `${prefix}-${String(i).padStart(6, '0')}`;
            dec[sid] = {
                status: 'done',
                label: '已标注',
                time: Date.now() - (86400000 * i / 5),
                annotator: '张工程师'
            };
        }
        // Entries 6-10: Rejected (Drafts / Need rework)
        for (let i = 6; i <= 10; i++) {
            const sid = `${prefix}-${String(i).padStart(6, '0')}`;
            dec[sid] = {
                status: 'rejected',
                reason: i % 2 === 0 ? '标签分类不准确' : '构件边界提取不完整',
                time: Date.now() - (3600000 * i),
                annotator: '张工程师'
            };
        }
        // Entries 11-15: Dispatched to current user but not started (Todo but assigned)
        for (let i = 11; i <= 15; i++) {
            const sid = `${prefix}-${String(i).padStart(6, '0')}`;
            disp[sid] = {
                assignee: '张工程师',
                time: Date.now() - 1800000
            };
        }
        // Entries 16-20: Dispatched to another user
        for (let i = 16; i <= 20; i++) {
            const sid = `${prefix}-${String(i).padStart(6, '0')}`;
            disp[sid] = {
                assignee: '李工程师',
                time: Date.now() - 3600000
            };
        }
    }
}

function seedMockNotifications() {
    // Seed samples for all tasks first
    state.tasks.forEach(task => seedSampleMockData(task.id));

    if (Array.isArray(state.notifications) && state.notifications.length) return;

    const t = activeTask();
    const taskId = t?.id || state.activeTaskId || 'T-0000';

    const taskName = t?.name || '';
    const now = Date.now();
    const mk = (i, deltaMin, type, title, desc, users, readBy) => ({
        id: `NTF-MOCK-${i}`,
        time: now - Math.max(0, Number(deltaMin) || 0) * 60 * 1000,
        type: String(type || 'info'),
        title: String(title || ''),
        desc: String(desc || ''),
        taskId,
        users: Array.isArray(users) ? users : [],
        readBy: Array.isArray(readBy) ? readBy : []
    });

    state.notifications = [
        mk(1, 6, 'dispatch', '派单通知', `已派发 500 条到：张工程师（${taskId}）`, ['张工程师'], []),
        mk(2, 18, 'remind', '任务提醒', `请按分配范围推进，注意截止时间（${taskName || taskId}）`, ['张工程师', '李工程师'], []),
        mk(3, 45, 'qc', '质检抽检结果', '抽检准确率 93%（≥阈值）— 可继续推进', ['质检员A', '审核员A'], ['审核员A']),
        mk(4, 120, 'publish', '任务已发布', `任务：${taskName || taskId} · 已进入执行阶段`, ['张工程师', '质检员A', '审核员A'], ['张工程师']),
        mk(5, 240, 'overdue', '逾期预警', '拆分范围存在逾期风险，建议触发提醒或调整分配', [], []),
        mk(6, 480, 'system', '标准变更提示', '关联标准版本更新，建议评估对质检规则与导出的一致性影响', ['审核员A'], ['审核员A'])
    ];
}

