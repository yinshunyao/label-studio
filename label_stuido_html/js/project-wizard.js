// Project Creation Wizard Logic
const wizard = {
  currentStep: 1,
  totalSteps: 6,
  formData: {}
};

// Step Templates
const stepTemplates = {
  1: () => `
    <h2 class="stepTitle">步骤1/6：项目基本信息</h2>
    <p class="stepDescription">完成项目基础信息录入，明确项目定位（*为必填项）</p>
    
    <div class="formSection">
      <h3 class="sectionTitle">1. 项目核心信息</h3>
      <div class="formRow">
        <div class="formGroup">
          <label>项目名称 <span class="required">*</span></label>
          <input type="text" id="projectName" placeholder="请输入项目名称（如"2026施工BIM标注项目"）" />
          <div class="formError hidden" id="projectNameError">⚠️ 请输入项目名称</div>
        </div>
        <div class="formGroup">
          <label>项目编号</label>
          <input type="text" id="projectCode" placeholder="可选，如"XM-20260105"" />
        </div>
      </div>
      <div class="formRow single">
        <div class="formGroup">
          <label>项目描述</label>
          <textarea id="projectDesc" placeholder="请简要描述项目目标、应用场景、标注范围等"></textarea>
        </div>
      </div>
    </div>

    <div class="formSection">
      <h3 class="sectionTitle">2. 项目时间配置</h3>
      <div class="formRow">
        <div class="formGroup">
          <label>计划启动时间 <span class="required">*</span></label>
          <input type="date" id="startDate" />
          <div class="formError hidden" id="startDateError">⚠️ 请选择启动时间</div>
        </div>
        <div class="formGroup">
          <label>计划完成时间 <span class="required">*</span></label>
          <input type="date" id="endDate" />
          <div class="formError hidden" id="endDateError">⚠️ 完成时间需晚于启动时间</div>
        </div>
      </div>
    </div>

    <div class="formSection">
      <h3 class="sectionTitle">3. 项目负责人</h3>
      <div class="formRow">
        <div class="formGroup">
          <label>负责人 <span class="required">*</span></label>
          <select id="projectManager">
            <option value="">请选择负责人</option>
            <option value="zhang">张工程师</option>
            <option value="li">李经理</option>
            <option value="wang">王主管</option>
          </select>
          <div class="formError hidden" id="managerError">⚠️ 请选择负责人</div>
        </div>
        <div class="formGroup">
          <label>联系电话</label>
          <input type="tel" id="managerPhone" placeholder="自动回显负责人手机号" />
        </div>
      </div>
    </div>
  `,

  2: () => `
    <h2 class="stepTitle">步骤2/6：数据集选择</h2>
    <p class="stepDescription">选择项目所需的数据集（*为必填项）</p>

    <div class="formSection">
      <div class="formRow single">
        <div class="formGroup">
          <label>数据集 <span class="required">*</span></label>
          <select id="dataset">
            <option value="">请选择数据集</option>
            <option value="ds1">BIM构件数据集 v1.0 (云存储)</option>
            <option value="ds2">施工安全标签数据集 v2.3</option>
            <option value="ds3">结构图纸数据集 v1.5</option>
            <option value="ds4">地下管廊点云数据</option>
            <option value="ds5">施工现场监控视频流数据</option>
          </select>
        </div>
      </div>
    </div>
  `,

  3: () => `
    <h2 class="stepTitle">步骤3/6：标注模板选择</h2>
    <p class="stepDescription">选择与数据集类型、标注需求匹配的预定义标注模板（*为必填项）</p>
    
    <div class="infoBox">
      <p>💡 提示：基于您选择的数据集及数据标准，推荐优先选择"Computer Vision"分类下的模板</p>
    </div>

    <div class="templateSelector">
      <!-- Left Category Sidebar -->
      <div class="categoryList" id="categoryList">
        <div class="categoryItem active" data-category="cv">
          <span class="categoryIcon">▶</span>
          <span class="categoryName">Computer Vision</span>
        </div>
        <div class="categoryItem" data-category="nlp">
          <span class="categoryIcon">▶</span>
          <span class="categoryName">Natural Language Processing</span>
        </div>
        <div class="categoryItem" data-category="audio">
          <span class="categoryIcon">▶</span>
          <span class="categoryName">Audio/Speech Processing</span>
        </div>
        <div class="categoryItem" data-category="conversational">
          <span class="categoryIcon">▶</span>
          <span class="categoryName">Conversational AI</span>
        </div>
        <div class="categoryItem" data-category="structured">
          <span class="categoryIcon">▶</span>
          <span class="categoryName">Structured Data Parsing</span>
        </div>
      </div>

      <!-- Right Template Cards -->
      <div class="templateCards" id="templateCards">
        <!-- Cards will be dynamically loaded -->
      </div>
    </div>

    <div class="formSection">
      <div class="formRow">
        <div class="formGroup">
          <button class="btn btnSecondary" id="btnPreview" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
            模板预览
          </button>
        </div>
      </div>
    </div>

    <style>
    .templateSelector {
      display: flex;
      gap: 24px;
      margin-bottom: 24px;
      min-height: 400px;
    }

    .categoryList {
      flex: 0 0 220px;
      background: #F8FAFC;
      border-radius: 8px;
      padding: 12px;
      border: 1px solid #E2E8F0;
    }

    .categoryItem {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.2s ease;
      margin-bottom: 4px;
      position: relative;
    }

    .categoryItem:hover {
      background: rgba(47, 128, 237, 0.08);
    }

    .categoryItem.active {
      background: rgba(47, 128, 237, 0.12);
      border-left: 3px solid #2F80ED;
      padding-left: 9px;
    }

    .categoryItem.active .categoryName {
      color: #2F80ED;
      font-weight: 600;
    }

    .categoryIcon {
      font-size: 10px;
      color: #94A3B8;
      transition: transform 0.2s ease;
    }

    .categoryItem.active .categoryIcon {
      transform: rotate(90deg);
    }

    .categoryName {
      font-size: 14px;
      color: #1E293B;
      flex: 1;
    }

    .templateCards {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      align-content: start;
    }

    .templateCard {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      overflow: hidden;
      cursor: pointer;
      transition: all 0.3s ease;
      position: relative;
    }

    .templateCard:hover {
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      transform: translateY(-2px);
    }

    .templateCard.selected {
      border: 2px solid #2F80ED;
      box-shadow: 0 4px 12px rgba(47, 128, 237, 0.2);
    }

    .templateCard.selected::after {
      content: '已选中';
      position: absolute;
      top: 8px;
      right: 8px;
      background: #2F80ED;
      color: #FFFFFF;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
    }

    .templateCard.recommended::before {
      content: '推荐';
      position: absolute;
      top: 8px;
      left: 8px;
      background: #F59E0B;
      color: #FFFFFF;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      z-index: 1;
    }

    .templateThumbnail {
      width: 100%;
      height: 140px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      color: #FFFFFF;
      font-size: 12px;
      text-align: center;
      padding: 12px;
    }

    .templateCard.recommended .templateThumbnail {
      filter: brightness(1.1);
    }

    .templateName {
      padding: 12px;
      font-size: 13px;
      font-weight: 600;
      color: #1E293B;
      text-align: center;
      line-height: 1.4;
    }

    .emptyTemplates {
      grid-column: 1 / -1;
      text-align: center;
      padding: 60px 20px;
      color: #94A3B8;
    }

    .emptyTemplates p {
      font-size: 14px;
      margin-bottom: 12px;
    }

    .emptyTemplates a {
      color: #2F80ED;
      text-decoration: underline;
      cursor: pointer;
    }

    @media (max-width: 1919px) and (min-width: 1366px) {
      .categoryList {
        flex: 0 0 200px;
      }
      .templateCards {
        grid-template-columns: repeat(2, 1fr);
      }
    }

    @media (max-width: 1365px) {
      .templateSelector {
        flex-direction: column;
      }
      .categoryList {
        flex: 0 0 auto;
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding: 8px;
      }
      .categoryItem {
        flex: 0 0 auto;
        white-space: nowrap;
      }
      .templateCards {
        grid-template-columns: 1fr;
      }
    }
    </style>
  `,

  4: () => `
    <h2 class="stepTitle">步骤4/6：标注与预标注配置</h2>
    <p class="stepDescription">配置标注操作规则与AI预标注辅助功能，提升标注效率（*为必填项）</p>
    
    <div class="formSection">
      <h3 class="sectionTitle">1. 预标注配置（AI辅助）</h3>
      <div class="checkboxGroup">
        <div class="checkboxItem">
          <input type="checkbox" id="enablePreAnnotation" />
          <label for="enablePreAnnotation">开启预标注</label>
        </div>
      </div>
      <div class="formRow" id="preAnnotationConfig" style="margin-top:16px;display:none;">
        <div class="formGroup">
          <label>预标注模型 <span class="required">*</span></label>
          <select id="preModel">
            <option value="">请选择预标注模型</option>
            <option value="bim-v3">BIM构件预标注模型v3.0</option>
            <option value="general">通用目标检测模型</option>
          </select>
        </div>
        <div class="formGroup">
          <label>置信度阈值 <span class="required">*</span></label>
          <input type="number" id="confidence" value="90" min="0" max="100" />
          <div class="formHint">置信度≥阈值的预标注结果可一键确认</div>
        </div>
      </div>
    </div>

    <div class="formSection">
      <h3 class="sectionTitle">2. 标注规则配置</h3>
      <div class="formRow">
        <div class="formGroup">
          <label>标注操作模式 <span class="required">*</span></label>
          <div class="radioGroup">
            <div class="radioItem">
              <input type="radio" name="annotationMode" value="single" id="modeSingle" checked />
              <label for="modeSingle">单标签标注</label>
            </div>
            <div class="radioItem">
              <input type="radio" name="annotationMode" value="multi" id="modeMulti" />
              <label for="modeMulti">多标签标注</label>
            </div>
          </div>
        </div>
        <div class="formGroup">
          <label>标注精度要求 <span class="required">*</span></label>
          <select id="precision">
            <option value="high">高精度（像素级）</option>
            <option value="normal">常规精度（边界级）</option>
          </select>
        </div>
      </div>
      <div class="formRow single">
        <div class="formGroup">
          <label>标签体系</label>
          <input type="text" value="梁/柱/墙/板/门窗" disabled />
          <div class="formHint">自动加载所选数据标准关联的标签集</div>
        </div>
      </div>
    </div>
  `,

  5: () => `
    <h2 class="stepTitle">步骤5/6：质检规则配置</h2>
    <p class="stepDescription">复用平台数据标准，配置项目级质检规则，确保标注成果合规（*为必填项）</p>
    
    <div class="infoBox">
      <p>💡 提示：当前质检规则基于您选择的数据标准自动生成，支持微调</p>
    </div>

    <div class="formSection">
      <h3 class="sectionTitle">核心质检项配置</h3>
      <table class="configTable">
        <thead>
          <tr>
            <th>质检项名称</th>
            <th>标准要求</th>
            <th>质检方式</th>
            <th>配置阈值</th>
            <th>是否启用</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>标签准确性</td>
            <td>无错误标注</td>
            <td>AI+人工抽检</td>
            <td><input type="number" value="100" min="0" max="100" />%</td>
            <td><input type="checkbox" checked /></td>
          </tr>
          <tr>
            <td>边界完整性</td>
            <td>边界贴合度≥95%</td>
            <td>AI质检</td>
            <td><input type="number" value="95" min="0" max="100" />%</td>
            <td><input type="checkbox" checked /></td>
          </tr>
          <tr>
            <td>格式规范性</td>
            <td>符合JSON格式</td>
            <td>系统校验</td>
            <td>-</td>
            <td><input type="checkbox" checked /></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="formSection">
      <h3 class="sectionTitle">抽检配置</h3>
      <div class="formRow">
        <div class="formGroup">
          <label>人工抽检比例 <span class="required">*</span></label>
          <input type="number" id="samplingRate" value="10" min="1" max="100" />
          <div class="formHint">抽检比例越高，质检精度越高</div>
        </div>
        <div class="formGroup">
          <label>抽检人员 <span class="required">*</span></label>
          <select id="qcPerson">
            <option value="">请选择质检人员</option>
            <option value="qc1">质检员A</option>
            <option value="qc2">质检员B</option>
          </select>
        </div>
      </div>
    </div>
  `,

  6: () => `
    <h2 class="stepTitle">步骤6/6：审核规则配置</h2>
    <p class="stepDescription">配置项目标注成果的审核流程、人员分工与异议处理规则（*为必填项）</p>
    
    <div class="formSection">
      <h3 class="sectionTitle">1. 审核流程配置</h3>
      <div class="formRow">
        <div class="formGroup">
          <label>审核模式 <span class="required">*</span></label>
          <div class="radioGroup">
            <div class="radioItem">
              <input type="radio" name="reviewMode" value="single" id="reviewSingle" checked />
              <label for="reviewSingle">一审模式</label>
            </div>
            <div class="radioItem">
              <input type="radio" name="reviewMode" value="double" id="reviewDouble" />
              <label for="reviewDouble">一审+二审模式</label>
            </div>
          </div>
        </div>
      </div>
      <div class="formRow">
        <div class="formGroup">
          <label>一审审核员 <span class="required">*</span></label>
          <select id="reviewer1">
            <option value="">请选择审核员</option>
            <option value="r1">审核员A</option>
            <option value="r2">审核员B</option>
          </select>
        </div>
        <div class="formGroup">
          <label>二审审核员</label>
          <select id="reviewer2" disabled>
            <option value="">请先选择一审+二审模式</option>
          </select>
        </div>
      </div>
    </div>

    <div class="formSection">
      <h3 class="sectionTitle">2. 标注人员分配</h3>
      <div class="formRow single">
        <div class="formGroup">
          <label>标注人员 <span class="required">*</span></label>
          <div class="checkboxGroup">
            <div class="checkboxItem">
              <input type="checkbox" value="a1" />
              <label>标注员A</label>
            </div>
            <div class="checkboxItem">
              <input type="checkbox" value="a2" />
              <label>标注员B</label>
            </div>
            <div class="checkboxItem">
              <input type="checkbox" value="a3" />
              <label>标注员C</label>
            </div>
          </div>
          <div class="formHint">至少选择1名标注人员</div>
        </div>
      </div>
    </div>

    <div class="formSection">
      <h3 class="sectionTitle">3. 异议处理规则</h3>
      <div class="formRow">
        <div class="formGroup">
          <label>异议判定标准 <span class="required">*</span></label>
          <select id="disputeRule">
            <option value="single">审核员单方判定</option>
            <option value="multi">多人仲裁判定</option>
          </select>
        </div>
        <div class="formGroup">
          <label>整改期限 <span class="required">*</span></label>
          <input type="number" id="rectifyDays" value="3" min="1" />
          <div class="formHint">工作日</div>
        </div>
      </div>
      <div class="formRow single">
        <div class="formGroup">
          <label>整改次数限制 <span class="required">*</span></label>
          <select id="rectifyLimit">
            <option value="1">1次</option>
            <option value="2">2次</option>
            <option value="unlimited">无限制</option>
          </select>
        </div>
      </div>
    </div>
  `
};

// Initialize
function init() {
  renderStep(1);
  wireEvents();
}

// Render Step
function renderStep(step) {
  wizard.currentStep = step;
  document.getElementById('wizardContent').innerHTML = stepTemplates[step]();
  updateProgress();
  updateButtons();
  wireStepEvents(step);
}

// Update Progress
function updateProgress() {
  document.querySelectorAll('.progressStep').forEach((el, idx) => {
    const stepNum = idx + 1;
    el.classList.remove('active', 'completed');
    if (stepNum < wizard.currentStep) {
      el.classList.add('completed');
    } else if (stepNum === wizard.currentStep) {
      el.classList.add('active');
    }
  });
}

// Update Buttons
function updateButtons() {
  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');

  btnPrev.disabled = wizard.currentStep === 1;

  if (wizard.currentStep === 6) {
    btnNext.innerHTML = '完成创建 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;"><path d="M5 13l4 4L19 7"/></svg>';
  } else {
    btnNext.innerHTML = '下一步 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';
  }
}

// Wire Events
function wireEvents() {
  document.getElementById('btnPrev').addEventListener('click', () => {
    if (wizard.currentStep > 1) {
      renderStep(wizard.currentStep - 1);
    }
  });

  document.getElementById('btnNext').addEventListener('click', () => {
    if (validateStep(wizard.currentStep)) {
      if (wizard.currentStep < 6) {
        renderStep(wizard.currentStep + 1);
      } else {
        completeWizard();
      }
    }
  });

  document.getElementById('btnSaveDraft').addEventListener('click', saveDraft);
}

// Wire Step-specific Events
function wireStepEvents(step) {
  if (step === 2) {
    // Dataset selection simplified - no cascade logic needed
  }

  if (step === 3) {
    // Template data by category
    const templateData = {
      cv: [
        { id: 'semantic-seg', name: 'Semantic Segmentation with Polygons', recommended: true },
        { id: 'object-detection', name: 'Object Detection with Bounding Boxes', recommended: true },
        { id: 'instance-seg', name: 'Instance Segmentation', recommended: false },
        { id: 'keypoint', name: 'Keypoint Detection', recommended: false },
        { id: 'image-classification', name: 'Image Classification', recommended: false },
        { id: 'video-tracking', name: 'Video Object Tracking', recommended: false }
      ],
      nlp: [
        { id: 'text-classification', name: 'Text Classification', recommended: false },
        { id: 'ner', name: 'Named Entity Recognition', recommended: false },
        { id: 'sentiment', name: 'Sentiment Analysis', recommended: false }
      ],
      audio: [
        { id: 'speech-recognition', name: 'Speech Recognition', recommended: false },
        { id: 'audio-classification', name: 'Audio Classification', recommended: false }
      ],
      conversational: [
        { id: 'dialogue', name: 'Dialogue Annotation', recommended: false },
        { id: 'intent', name: 'Intent Classification', recommended: false }
      ],
      structured: [
        { id: 'table-extraction', name: 'Table Data Extraction', recommended: false },
        { id: 'form-parsing', name: 'Form Parsing', recommended: false }
      ]
    };

    let selectedTemplate = null;

    // Load templates for category
    function loadTemplates(category) {
      const container = document.getElementById('templateCards');
      const templates = templateData[category] || [];

      if (templates.length === 0) {
        container.innerHTML = `
          <div class="emptyTemplates">
            <p>当前分类暂无可用模板，请选择其他分类</p>
            <a onclick="renderStep(2);">返回步骤2重新选择数据集</a>
          </div>
        `;
        return;
      }

      container.innerHTML = templates.map(t => `
        <div class="templateCard ${t.recommended ? 'recommended' : ''}" data-template="${t.id}">
          <div class="templateThumbnail">
            <span>${t.name}</span>
          </div>
          <div class="templateName">${t.name}</div>
        </div>
      `).join('');

      // Wire card click events
      document.querySelectorAll('.templateCard').forEach(card => {
        card.addEventListener('click', () => {
          // Remove previous selection
          document.querySelectorAll('.templateCard').forEach(c => c.classList.remove('selected'));
          // Add new selection
          card.classList.add('selected');
          selectedTemplate = card.dataset.template;

          // Enable buttons
          document.getElementById('btnPreview').disabled = false;

          // Card animation
          card.style.transform = 'scale(1.02)';
          setTimeout(() => {
            card.style.transform = '';
          }, 200);
        });
      });
    }

    // Category click events
    document.querySelectorAll('.categoryItem').forEach(item => {
      item.addEventListener('click', () => {
        const category = item.dataset.category;

        // Update active state
        document.querySelectorAll('.categoryItem').forEach(c => c.classList.remove('active'));
        item.classList.add('active');

        // Load templates with fade effect
        const container = document.getElementById('templateCards');
        container.style.opacity = '0';
        container.style.transition = 'opacity 0.3s ease';
        setTimeout(() => {
          loadTemplates(category);
          container.style.opacity = '1';
        }, 150);
      });
    });

    // Button events
    document.getElementById('btnPreview')?.addEventListener('click', () => {
      if (selectedTemplate) {
        showTemplatePreview(selectedTemplate);
      }
    });

    // Load initial templates (Computer Vision)
    loadTemplates('cv');
  }

  if (step === 4) {
    const enablePre = document.getElementById('enablePreAnnotation');
    enablePre?.addEventListener('change', (e) => {
      document.getElementById('preAnnotationConfig').style.display = e.target.checked ? 'grid' : 'none';
    });
  }

  if (step === 6) {
    const reviewMode = document.querySelectorAll('input[name="reviewMode"]');
    reviewMode.forEach(radio => {
      radio.addEventListener('change', (e) => {
        const reviewer2 = document.getElementById('reviewer2');
        if (e.target.value === 'double') {
          reviewer2.disabled = false;
          reviewer2.innerHTML = '<option value="">请选择二审审核员</option><option value="r3">审核员C</option><option value="r4">审核员D</option>';
        } else {
          reviewer2.disabled = true;
          reviewer2.innerHTML = '<option value="">请先选择一审+二审模式</option>';
        }
      });
    });
  }
}

// Validate Step
function validateStep(step) {
  // Simple validation - can be enhanced
  return true;
}

// Save Draft
function saveDraft() {
  alert('草稿已保存！');
}

// Complete Wizard
function completeWizard() {
  alert('项目创建成功！\n\n即将跳转到项目列表...');
  setTimeout(() => {
    window.location.href = 'index.html?flow=tasks&role=admin';
  }, 1500);
}

// Show Template Preview Modal
function showTemplatePreview(templateId) {
  // Get template name
  const templateNames = {
    'semantic-seg': 'Semantic Segmentation with Polygons',
    'object-detection': 'Object Detection with Bounding Boxes',
    'instance-seg': 'Instance Segmentation',
    'keypoint': 'Keypoint Detection',
    'image-classification': 'Image Classification',
    'video-tracking': 'Video Object Tracking',
    'text-classification': 'Text Classification',
    'ner': 'Named Entity Recognition',
    'sentiment': 'Sentiment Analysis',
    'speech-recognition': 'Speech Recognition',
    'audio-classification': 'Audio Classification',
    'dialogue': 'Dialogue Annotation',
    'intent': 'Intent Classification',
    'table-extraction': 'Table Data Extraction',
    'form-parsing': 'Form Parsing'
  };

  const templateName = templateNames[templateId] || templateId;

  // Create modal
  const modal = document.createElement('div');
  modal.className = 'templatePreviewModal';
  modal.innerHTML = `
    <div class="modalOverlay"></div>
    <div class="modalContainer" id="previewModalContainer">
      <div class="modalHeader">
        <h3 class="modalTitle">模板预览：${templateName}</h3>
        <button class="modalClose" id="closePreviewModal">✕</button>
      </div>
      <div class="modalBody" id="previewModalBody">
        <div class="previewContent" id="previewContent">
          <!-- Template preview will be loaded here -->
          <div class="previewLoading">
            <div class="spinner"></div>
            <p>加载模板预览中...</p>
          </div>
        </div>
      </div>
      <div class="modalFooter">
        <button class="btn btnGhost" id="btnFullscreen">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
          </svg>
          全屏预览
        </button>
        <button class="btn btnSecondary" id="btnViewDoc">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="16" y1="13" x2="8" y2="13"></line>
            <line x1="16" y1="17" x2="8" y2="17"></line>
            <polyline points="10 9 9 9 8 9"></polyline>
          </svg>
          查看模板文档
        </button>
        <button class="btn btnPrimary" id="btnClosePreview">关闭</button>
      </div>
    </div>

    <style>
    .templatePreviewModal {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 9999;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: fadeIn 0.2s ease;
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .modalOverlay {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      backdrop-filter: blur(4px);
    }

    .modalContainer {
      position: relative;
      background: #FFFFFF;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      width: 90%;
      max-width: 1200px;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      animation: slideUp 0.3s ease;
      transition: all 0.3s ease;
    }

    .modalContainer.fullscreen {
      width: 100%;
      height: 100%;
      max-width: 100%;
      max-height: 100%;
      border-radius: 0;
    }

    @keyframes slideUp {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .modalHeader {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 20px 24px;
      border-bottom: 1px solid #E2E8F0;
    }

    .modalTitle {
      font-size: 18px;
      font-weight: 700;
      color: #1E293B;
      margin: 0;
    }

    .modalClose {
      width: 32px;
      height: 32px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: #64748B;
      font-size: 20px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s ease;
    }

    .modalClose:hover {
      background: #F1F5F9;
      color: #1E293B;
    }

    .modalBody {
      flex: 1;
      overflow: auto;
      padding: 24px;
      min-height: 400px;
    }

    .previewContent {
      width: 100%;
      height: 100%;
      min-height: 500px;
      background: #F8FAFC;
      border-radius: 8px;
      border: 1px solid #E2E8F0;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .previewLoading {
      text-align: center;
    }

    .previewLoading .spinner {
      width: 40px;
      height: 40px;
      margin: 0 auto 16px;
    }

    .previewLoading p {
      color: #64748B;
      font-size: 14px;
    }

    .previewError {
      text-align: center;
      padding: 40px;
    }

    .previewError p {
      color: #E53E3E;
      font-size: 14px;
      margin-bottom: 16px;
    }

    .previewError button {
      padding: 8px 16px;
      background: #2F80ED;
      color: #FFFFFF;
      border: none;
      border-radius: 6px;
      cursor: pointer;
    }

    .previewIframe {
      width: 100%;
      height: 100%;
      min-height: 500px;
      border: none;
      border-radius: 8px;
      background: #FFFFFF;
    }

    .modalFooter {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      padding: 16px 24px;
      border-top: 1px solid #E2E8F0;
    }
    </style>
  `;

  document.body.appendChild(modal);

  // Simulate loading template preview
  setTimeout(() => {
    loadTemplatePreviewContent(templateId);
  }, 800);

  // Wire modal events
  const closeModal = () => {
    modal.style.opacity = '0';
    setTimeout(() => {
      document.body.removeChild(modal);
    }, 200);
  };

  document.getElementById('closePreviewModal').addEventListener('click', closeModal);
  document.getElementById('btnClosePreview').addEventListener('click', closeModal);
  modal.querySelector('.modalOverlay').addEventListener('click', closeModal);

  // Fullscreen toggle
  let isFullscreen = false;
  document.getElementById('btnFullscreen').addEventListener('click', function () {
    const container = document.getElementById('previewModalContainer');
    isFullscreen = !isFullscreen;

    if (isFullscreen) {
      container.classList.add('fullscreen');
      this.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
          <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"></path>
        </svg>
        缩小
      `;
    } else {
      container.classList.remove('fullscreen');
      this.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;">
          <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
        </svg>
        放大预览
      `;
    }
  });

  // View documentation
  document.getElementById('btnViewDoc').addEventListener('click', () => {
    // Open documentation in new tab (mock URL)
    const docUrl = `https://docs.example.com/templates/${templateId}`;
    alert(`查看模板文档\n\n将在新标签页打开：\n${docUrl}\n\n（演示模式）`);
    // In production: window.open(docUrl, '_blank');
  });
}

// Load template preview content
function loadTemplatePreviewContent(templateId) {
  const previewContent = document.getElementById('previewContent');

  // Simulate loading success/failure
  const loadSuccess = Math.random() > 0.05; // 95% success rate

  if (!loadSuccess) {
    // Show error state
    previewContent.innerHTML = `
      <div class="previewError">
        <p>⚠️ 预览加载失败，请检查网络连接</p>
        <button onclick="loadTemplatePreviewContent('${templateId}')">点击重试</button>
      </div>
    `;
    return;
  }

  // Template-specific previews
  const templates = {
    'semantic-seg': generateCVPreview('Semantic Segmentation', 'polygon'),
    'object-detection': generateCVPreview('Object Detection', 'bbox'),
    'instance-seg': generateCVPreview('Instance Segmentation', 'polygon'),
    'keypoint': generateCVPreview('Keypoint Detection', 'keypoint'),
    'image-classification': generateCVPreview('Image Classification', 'classification'),
    'video-tracking': generateCVPreview('Video Tracking', 'tracking'),
    'text-classification': generateNLPPreview('Text Classification'),
    'ner': generateNLPPreview('Named Entity Recognition'),
    'sentiment': generateNLPPreview('Sentiment Analysis'),
    'speech-recognition': generateAudioPreview('Speech Recognition'),
    'audio-classification': generateAudioPreview('Audio Classification'),
    'dialogue': generateConversationalPreview('Dialogue Annotation'),
    'intent': generateConversationalPreview('Intent Classification'),
    'table-extraction': generateStructuredPreview('Table Extraction'),
    'form-parsing': generateStructuredPreview('Form Parsing')
  };

  previewContent.innerHTML = templates[templateId] || generateGenericPreview(templateId);
}

// Generate Computer Vision template preview
function generateCVPreview(templateName, toolType) {
  const tools = {
    'polygon': '多边形框选',
    'bbox': '矩形框选',
    'keypoint': '关键点标注',
    'classification': '图像分类',
    'tracking': '目标跟踪'
  };

  return `
    <div style="width:100%;height:100%;background:#FFFFFF;border-radius:8px;display:flex;flex-direction:column;">
      <!-- Toolbar -->
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="display:flex;gap:8px;">
          <button class="previewToolBtn active">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
            </svg>
            ${tools[toolType] || '标注工具'}
          </button>
          <button class="previewToolBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            编辑
          </button>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="previewActionBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="1 4 1 10 7 10"/>
              <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
            </svg>
            重置
          </button>
          <button class="previewActionBtn primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
              <polyline points="17 21 17 13 7 13 7 21"/>
            </svg>
            保存标注
          </button>
        </div>
      </div>

      <!-- Main Content -->
      <div style="flex:1;display:flex;overflow:hidden;">
        <!-- Left Sidebar - Labels -->
        <div style="width:200px;border-right:1px solid #E2E8F0;padding:16px;background:#FAFBFC;">
          <h4 style="margin:0 0 12px 0;font-size:13px;font-weight:600;color:#1E293B;">标注标签</h4>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="labelItem active" style="padding:8px 12px;border-radius:6px;background:#EBF8FF;border-left:3px solid #2F80ED;cursor:pointer;">
              <div style="font-size:12px;font-weight:600;color:#2F80ED;">梁</div>
              <div style="font-size:11px;color:#64748B;margin-top:2px;">Beam</div>
            </div>
            <div class="labelItem" style="padding:8px 12px;border-radius:6px;background:#F8FAFC;border-left:3px solid transparent;cursor:pointer;">
              <div style="font-size:12px;font-weight:600;color:#1E293B;">柱</div>
              <div style="font-size:11px;color:#64748B;margin-top:2px;">Column</div>
            </div>
            <div class="labelItem" style="padding:8px 12px;border-radius:6px;background:#F8FAFC;border-left:3px solid transparent;cursor:pointer;">
              <div style="font-size:12px;font-weight:600;color:#1E293B;">墙</div>
              <div style="font-size:11px;color:#64748B;margin-top:2px;">Wall</div>
            </div>
            <div class="labelItem" style="padding:8px 12px;border-radius:6px;background:#F8FAFC;border-left:3px solid transparent;cursor:pointer;">
              <div style="font-size:12px;font-weight:600;color:#1E293B;">板</div>
              <div style="font-size:11px;color:#64748B;margin-top:2px;">Slab</div>
            </div>
          </div>
        </div>

        <!-- Center - Image Canvas -->
        <div style="flex:1;padding:24px;background:#F1F5F9;display:flex;align-items:center;justify-content:center;">
          <div style="position:relative;width:100%;max-width:600px;aspect-ratio:4/3;background:#FFFFFF;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,0.1);">
            <!-- Mock BIM Image -->
            <div style="width:100%;height:100%;background:linear-gradient(135deg, #E0E7FF 0%, #C7D2FE 100%);border-radius:8px;display:flex;align-items:center;justify-content:center;position:relative;">
              <div style="font-size:14px;color:#6366F1;font-weight:500;">BIM构件图示例</div>
              <!-- Mock Annotation Box -->
              <div style="position:absolute;top:20%;left:15%;width:40%;height:25%;border:2px solid #2F80ED;background:rgba(47,128,237,0.1);border-radius:4px;">
                <div style="position:absolute;top:-24px;left:0;background:#2F80ED;color:#FFFFFF;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:600;">梁</div>
              </div>
              <div style="position:absolute;top:55%;left:50%;width:30%;height:35%;border:2px solid #F59E0B;background:rgba(245,158,11,0.1);border-radius:4px;">
                <div style="position:absolute;top:-24px;left:0;background:#F59E0B;color:#FFFFFF;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:600;">柱</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom Info -->
      <div style="padding:16px;border-top:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="font-size:12px;color:#64748B;line-height:1.6;">
          <strong style="color:#1E293B;">支持工具：</strong>${tools[toolType]}、缩放、平移<br/>
          <strong style="color:#1E293B;">操作逻辑：</strong>选择标签 → 框选构件 → 调整框选范围 → 保存标注
        </div>
      </div>
    </div>

    <style>
    .previewToolBtn, .previewActionBtn {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border: 1px solid #E2E8F0;
      background: #FFFFFF;
      border-radius: 6px;
      font-size: 12px;
      color: #64748B;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .previewToolBtn:hover, .previewActionBtn:hover {
      border-color: #CBD5E1;
      background: #F8FAFC;
    }
    .previewToolBtn.active {
      border-color: #2F80ED;
      background: #EBF8FF;
      color: #2F80ED;
    }
    .previewActionBtn.primary {
      background: #2F80ED;
      border-color: #2F80ED;
      color: #FFFFFF;
    }
    .previewActionBtn.primary:hover {
      background: #1E6FD9;
    }
    .labelItem:hover {
      background: #F1F5F9 !important;
    }
    </style>
  `;
}

// Generate NLP template preview
function generateNLPPreview(templateName) {
  return `
    <div style="width:100%;height:100%;background:#FFFFFF;border-radius:8px;display:flex;flex-direction:column;">
      <!-- Toolbar -->
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="display:flex;gap:8px;">
          <button class="previewToolBtn active">文本选择</button>
          <button class="previewToolBtn">实体标注</button>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="previewActionBtn">清除</button>
          <button class="previewActionBtn primary">保存标注</button>
        </div>
      </div>

      <!-- Main Content -->
      <div style="flex:1;display:flex;overflow:hidden;">
        <!-- Left Sidebar - Labels -->
        <div style="width:200px;border-right:1px solid #E2E8F0;padding:16px;background:#FAFBFC;">
          <h4 style="margin:0 0 12px 0;font-size:13px;font-weight:600;color:#1E293B;">实体标签</h4>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="labelItem active" style="padding:8px 12px;border-radius:6px;background:#DBEAFE;border-left:3px solid #3B82F6;cursor:pointer;">
              <div style="font-size:12px;font-weight:600;color:#1E40AF;">地点</div>
            </div>
            <div class="labelItem" style="padding:8px 12px;border-radius:6px;background:#F8FAFC;border-left:3px solid transparent;cursor:pointer;">
              <div style="font-size:12px;font-weight:600;color:#1E293B;">时间</div>
            </div>
            <div class="labelItem" style="padding:8px 12px;border-radius:6px;background:#F8FAFC;border-left:3px solid transparent;cursor:pointer;">
              <div style="font-size:12px;font-weight:600;color:#1E293B;">构件类型</div>
            </div>
          </div>
        </div>

        <!-- Center - Text Content -->
        <div style="flex:1;padding:32px;background:#FFFFFF;overflow:auto;">
          <div style="max-width:700px;margin:0 auto;">
            <div style="font-size:15px;line-height:2;color:#1E293B;">
              <span style="background:#DBEAFE;padding:2px 4px;border-radius:3px;position:relative;">
                2026年1月5日
                <span style="position:absolute;top:-20px;left:0;font-size:10px;color:#3B82F6;font-weight:600;">时间</span>
              </span>
              在
              <span style="background:#FEF3C7;padding:2px 4px;border-radius:3px;position:relative;">
                1号楼
                <span style="position:absolute;top:-20px;left:0;font-size:10px;color:#F59E0B;font-weight:600;">地点</span>
              </span>
              进行
              <span style="background:#D1FAE5;padding:2px 4px;border-radius:3px;position:relative;">
                BIM构件检测
                <span style="position:absolute;top:-20px;left:0;font-size:10px;color:#10B981;font-weight:600;">构件类型</span>
              </span>
              ，主要检测梁、柱、墙、板等关键构件的完整性和准确性。
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom Info -->
      <div style="padding:16px;border-top:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="font-size:12px;color:#64748B;line-height:1.6;">
          <strong style="color:#1E293B;">支持标签：</strong>地点、时间、构件类型<br/>
          <strong style="color:#1E293B;">操作逻辑：</strong>选中文本 → 选择标签 → 自动高亮标注文本
        </div>
      </div>
    </div>
  `;
}

// Generate Audio template preview
function generateAudioPreview(templateName) {
  return `
    <div style="width:100%;height:100%;background:#FFFFFF;border-radius:8px;display:flex;flex-direction:column;">
      <!-- Toolbar -->
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="display:flex;gap:8px;align-items:center;">
          <button class="previewToolBtn" id="playBtn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polygon points="5 3 19 12 5 21 5 3"/>
            </svg>
            播放
          </button>
          <div style="font-size:12px;color:#64748B;margin-left:8px;">00:00 / 00:45</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="previewActionBtn">重置</button>
          <button class="previewActionBtn primary">保存标注</button>
        </div>
      </div>

      <!-- Main Content -->
      <div style="flex:1;display:flex;flex-direction:column;overflow:hidden;">
        <!-- Waveform Area -->
        <div style="flex:1;padding:32px;background:#F8FAFC;display:flex;align-items:center;justify-content:center;">
          <div style="width:100%;max-width:800px;">
            <!-- Mock Waveform -->
            <div style="position:relative;height:120px;background:#FFFFFF;border-radius:8px;padding:16px;box-shadow:0 2px 8px rgba(0,0,0,0.05);">
              <svg width="100%" height="100%" viewBox="0 0 800 100" style="display:block;">
                <!-- Waveform bars -->
                ${Array.from({ length: 80 }, (_, i) => {
    const height = Math.random() * 60 + 20;
    const y = (100 - height) / 2;
    return `<rect x="${i * 10}" y="${y}" width="6" height="${height}" fill="#94A3B8" rx="2"/>`;
  }).join('')}
                <!-- Highlighted section (annotation) -->
                <rect x="150" y="0" width="200" height="100" fill="rgba(47, 128, 237, 0.1)" rx="4"/>
                <rect x="150" y="0" width="200" height="100" fill="none" stroke="#2F80ED" stroke-width="2" rx="4"/>
              </svg>
              <!-- Annotation Label -->
              <div style="position:absolute;top:8px;left:160px;background:#2F80ED;color:#FFFFFF;padding:4px 8px;border-radius:4px;font-size:11px;font-weight:600;">
                语音指令 (00:15-00:30)
              </div>
            </div>
          </div>
        </div>

        <!-- Labels Area -->
        <div style="padding:20px 32px;border-top:1px solid #E2E8F0;background:#FFFFFF;">
          <h4 style="margin:0 0 12px 0;font-size:13px;font-weight:600;color:#1E293B;">标注标签</h4>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <div class="labelChip active" style="padding:6px 12px;border-radius:6px;background:#EBF8FF;border:1px solid #2F80ED;color:#2F80ED;font-size:12px;cursor:pointer;">语音指令</div>
            <div class="labelChip" style="padding:6px 12px;border-radius:6px;background:#F8FAFC;border:1px solid #E2E8F0;color:#64748B;font-size:12px;cursor:pointer;">背景噪音</div>
            <div class="labelChip" style="padding:6px 12px;border-radius:6px;background:#F8FAFC;border:1px solid #E2E8F0;color:#64748B;font-size:12px;cursor:pointer;">无效音频</div>
          </div>
        </div>
      </div>

      <!-- Bottom Info -->
      <div style="padding:16px;border-top:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="font-size:12px;color:#64748B;line-height:1.6;">
          <strong style="color:#1E293B;">支持标签：</strong>语音指令、背景噪音、无效音频（与数据标准绑定）<br/>
          <strong style="color:#1E293B;">操作逻辑：</strong>播放音频 → 选择标签 → 框选时间区间 → 保存标注
        </div>
      </div>
    </div>
  `;
}

// Generate Conversational template preview
function generateConversationalPreview(templateName) {
  return `
    <div style="width:100%;height:100%;background:#FFFFFF;border-radius:8px;display:flex;flex-direction:column;">
      <div style="flex:1;padding:32px;overflow:auto;">
        <div style="max-width:700px;margin:0 auto;">
          <h3 style="margin:0 0 24px 0;font-size:16px;font-weight:600;color:#1E293B;">对话标注示例</h3>
          <div style="display:flex;flex-direction:column;gap:16px;">
            <div style="display:flex;gap:12px;">
              <div style="width:40px;height:40px;border-radius:50%;background:#DBEAFE;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:#1E40AF;">U</div>
              <div style="flex:1;">
                <div style="background:#F1F5F9;padding:12px;border-radius:8px;font-size:13px;color:#1E293B;">请帮我查询1号楼的BIM构件检测报告</div>
                <div style="margin-top:4px;font-size:11px;color:#64748B;">意图：查询 | 实体：1号楼</div>
              </div>
            </div>
            <div style="display:flex;gap:12px;flex-direction:row-reverse;">
              <div style="width:40px;height:40px;border-radius:50%;background:#DBEAFE;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:600;color:#1E40AF;">A</div>
              <div style="flex:1;text-align:right;">
                <div style="background:#EBF8FF;padding:12px;border-radius:8px;font-size:13px;color:#1E293B;display:inline-block;text-align:left;">好的，1号楼的检测报告显示：梁构件完整率98%，柱构件完整率97%</div>
                <div style="margin-top:4px;font-size:11px;color:#64748B;">意图：回复 | 情感：中性</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div style="padding:16px;border-top:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="font-size:12px;color:#64748B;line-height:1.6;">
          <strong style="color:#1E293B;">支持标签：</strong>意图分类、实体识别、情感分析<br/>
          <strong style="color:#1E293B;">操作逻辑：</strong>选择对话轮次 → 标注意图和实体 → 保存
        </div>
      </div>
    </div>
  `;
}

// Generate Structured Data template preview
function generateStructuredPreview(templateName) {
  return `
    <div style="width:100%;height:100%;background:#FFFFFF;border-radius:8px;display:flex;flex-direction:column;">
      <div style="flex:1;padding:32px;overflow:auto;">
        <div style="max-width:800px;margin:0 auto;">
          <h3 style="margin:0 0 16px 0;font-size:16px;font-weight:600;color:#1E293B;">表格数据提取示例</h3>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr style="background:#F8FAFC;">
                <th style="padding:12px;text-align:left;border:1px solid #E2E8F0;font-weight:600;color:#1E293B;">构件编号</th>
                <th style="padding:12px;text-align:left;border:1px solid #E2E8F0;font-weight:600;color:#1E293B;">构件类型</th>
                <th style="padding:12px;text-align:left;border:1px solid #E2E8F0;font-weight:600;color:#1E293B;">检测结果</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding:12px;border:1px solid #E2E8F0;background:#EBF8FF;">BM-001</td>
                <td style="padding:12px;border:1px solid #E2E8F0;">梁</td>
                <td style="padding:12px;border:1px solid #E2E8F0;">合格</td>
              </tr>
              <tr>
                <td style="padding:12px;border:1px solid #E2E8F0;background:#EBF8FF;">CL-002</td>
                <td style="padding:12px;border:1px solid #E2E8F0;">柱</td>
                <td style="padding:12px;border:1px solid #E2E8F0;">合格</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div style="padding:16px;border-top:1px solid #E2E8F0;background:#F8FAFC;">
        <div style="font-size:12px;color:#64748B;line-height:1.6;">
          <strong style="color:#1E293B;">支持功能：</strong>表格识别、字段提取、数据校验<br/>
          <strong style="color:#1E293B;">操作逻辑：</strong>框选表格区域 → 识别字段 → 校验数据 → 导出
        </div>
      </div>
    </div>
  `;
}

// Generate generic preview
function generateGenericPreview(templateId) {
  return `
    <div style="width:100%;height:100%;background:#FFFFFF;border-radius:8px;padding:40px;display:flex;align-items:center;justify-content:center;">
      <div style="text-align:center;max-width:500px;">
        <div style="font-size:48px;margin-bottom:16px;">📋</div>
        <h3 style="margin:0 0 12px 0;font-size:18px;font-weight:600;color:#1E293B;">模板预览</h3>
        <p style="margin:0;font-size:14px;color:#64748B;line-height:1.6;">
          该模板预览资源未配置，点击下方"查看模板文档"了解详情
        </p>
      </div>
    </div>
  `;
}

// Start
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
