import { useState, useEffect, useCallback, useContext } from "react";
import { Button, ToastContext, ToastType } from "@humansignal/ui";
import { useHistory } from "react-router-dom";
import { useProject } from "../../providers/ProjectProvider";
import { useAPI } from "../../providers/ApiProvider";
import { useParams } from "../../providers/RoutesProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import "./QualityReport.scss";

export const QualityReportPage = () => {
  const { project } = useProject();
  const api = useAPI();
  const toast = useContext(ToastContext);
  const params = useParams();
  const history = useHistory();
  const { user } = useAuth();
  const projectId = project?.id || params?.id;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reportData, setReportData] = useState(null);

  // 获取用户角色 - 优先从useAuth获取，其次从window.APP_SETTINGS获取
  const userRole =
    user?.role_code ||
    user?.role ||
    window.APP_SETTINGS?.user?.role_code ||
    window.APP_SETTINGS?.user?.role ||
    reportData?.user_role;
  // 统一角色代码判断（支持中英文）
  const normalizedRole = userRole ? String(userRole).toLowerCase().trim() : null;
  const isQualityInspector =
    normalizedRole === "quality_inspector" || normalizedRole === "quality_checker" || normalizedRole === "qc";
  const isReviewer = normalizedRole === "reviewer";

  // 合规性检查状态（抽检比例由后端计算且不可编辑；专家质检暂时隐藏不展示）
  const [compliance, setCompliance] = useState({
    sampling_rate: { checked: false, actual: null, requirement: "≥10%" },
    quality_score: { checked: false, actual: null, requirement: "≥90%" },
    scoring_basis: { checked: false, actual: "符合", requirement: "符合GB/T 42755-2023" },
    participant_role: { checked: false, actual: "符合", requirement: "普通质检员" },
    expert_result: { checked: false, actual: "不涉及", requirement: "专家质检通过率 ≥ 95%" },
  });

  // 质检报告详情
  const [reportDetails, setReportDetails] = useState({
    normative_score: null,
    accuracy_score: null,
    conclusion: "",
  });

  // 备注
  const [qualityCheckerNote, setQualityCheckerNote] = useState("");
  const [reviewerNote, setReviewerNote] = useState("");

  // 审核操作
  const [reviewAction, setReviewAction] = useState("approve"); // "approve" or "reject"

  // 加载质检报告数据
  const loadReportData = useCallback(async () => {
    if (!projectId) return;

    try {
      setLoading(true);
      const response = await api.callApi("projectQualityReport", {
        params: { pk: projectId },
      });
      setReportData(response);

      if (response.compliance) {
        setCompliance(response.compliance);
      }
      if (response.report_details) {
        setReportDetails(response.report_details);
      }
      if (response.quality_checker_note) {
        setQualityCheckerNote(response.quality_checker_note);
      }
      if (response.reviewer_note) {
        setReviewerNote(response.reviewer_note);
      }
    } catch (error) {
      console.error("加载质检报告失败:", error);
      toast.show({
        message: error?.error || "加载质检报告失败",
        type: ToastType.error,
      });
    } finally {
      setLoading(false);
    }
  }, [projectId, api, toast]);

  useEffect(() => {
    loadReportData();
  }, [loadReportData]);

  // 调试信息 - 必须在条件返回之前调用
  useEffect(() => {
    if (reportData?.project?.project_status) {
      const projectInfo = reportData.project || {};
      const projectStatus = projectInfo.project_status || project?.project_status;
      const isQualityCheckingStatus =
        projectStatus === "质检中" ||
        projectStatus === "QUALITY_CHECKING" ||
        projectStatus === "复检中" ||
        projectStatus === "RECHECK";
      const isReviewingStatus =
        projectStatus === "审核中" ||
        projectStatus === "REVIEWING" ||
        projectStatus === "复核中" ||
        projectStatus === "RECHECKING";
      const canEditAsQualityInspector = isQualityInspector && isQualityCheckingStatus;
      const canEditAsReviewer = isReviewer && isReviewingStatus;

      console.log("[QualityReport] ===== 权限调试信息 =====");
      console.log("[QualityReport] 用户角色:", userRole, "规范化角色:", normalizedRole);
      console.log("[QualityReport] 是否质检员:", isQualityInspector, "是否审核员:", isReviewer);
      console.log("[QualityReport] 项目状态:", projectStatus);
      console.log("[QualityReport] 质检状态检查:", isQualityCheckingStatus, "审核状态检查:", isReviewingStatus);
      console.log("[QualityReport] 质检员可编辑:", canEditAsQualityInspector, "审核员可编辑:", canEditAsReviewer);
      console.log("[QualityReport] =========================");
    }
  }, [reportData, userRole, normalizedRole, isQualityInspector, isReviewer, project]);

  // 更新合规性检查结果
  const handleComplianceChange = useCallback(
    async (key, field, value) => {
      const projectStatus = reportData?.project?.project_status || project?.project_status;
      // 支持中英文状态值
      const isQualityCheckingStatus =
        projectStatus === "质检中" ||
        projectStatus === "QUALITY_CHECKING" ||
        projectStatus === "复检中" ||
        projectStatus === "RECHECK";
      const canEdit = isQualityInspector && isQualityCheckingStatus;
      if (!canEdit) return;

      const newCompliance = {
        ...compliance,
        [key]: {
          ...compliance[key],
          [field]: value,
        },
      };
      setCompliance(newCompliance);

      try {
        await api.callApi("projectQualityReportCompliance", {
          params: { pk: projectId },
          body: newCompliance,
        });
      } catch (error) {
        console.error("更新合规性检查失败:", error);
        toast.show({
          message: error?.error || "更新失败",
          type: ToastType.error,
        });
        // 恢复原值
        loadReportData();
      }
    },
    [compliance, projectId, api, toast, isQualityInspector, reportData, loadReportData],
  );

  // 更新质检报告详情
  const handleReportDetailsChange = useCallback(
    async (field, value) => {
      const projectStatus = reportData?.project?.project_status || project?.project_status;
      // 支持中英文状态值
      const isQualityCheckingStatus =
        projectStatus === "质检中" ||
        projectStatus === "QUALITY_CHECKING" ||
        projectStatus === "复检中" ||
        projectStatus === "RECHECK";
      const canEdit = isQualityInspector && isQualityCheckingStatus;
      if (!canEdit) return;

      const newDetails = {
        ...reportDetails,
        [field]: value,
      };
      setReportDetails(newDetails);

      try {
        await api.callApi("projectQualityReportDetails", {
          params: { pk: projectId },
          body: newDetails,
        });
      } catch (error) {
        console.error("更新质检报告详情失败:", error);
        toast.show({
          message: error?.error || "更新失败",
          type: ToastType.error,
        });
        // 恢复原值
        loadReportData();
      }
    },
    [reportDetails, projectId, api, toast, isQualityInspector, reportData, loadReportData],
  );

  // 提交审核
  const handleSubmitReview = useCallback(async () => {
    if (!projectId || submitting) return;

    setSubmitting(true);
    try {
      await api.callApi("projectQualityReportSubmit", {
        params: { pk: projectId },
        body: {
          quality_checker_note: qualityCheckerNote,
        },
      });
      toast.show({
        message: "提交审核成功",
        type: ToastType.success,
      });
      // 刷新数据
      loadReportData();
    } catch (error) {
      console.error("提交审核失败:", error);
      toast.show({
        message: error?.error || "提交审核失败",
        type: ToastType.error,
      });
    } finally {
      setSubmitting(false);
    }
  }, [projectId, qualityCheckerNote, api, toast, submitting, loadReportData]);

  // 审核操作
  const handleReviewAction = useCallback(async () => {
    if (!projectId || submitting) return;

    setSubmitting(true);
    try {
      await api.callApi("projectQualityReportReview", {
        params: { pk: projectId },
        body: {
          action: reviewAction,
          reviewer_note: reviewerNote,
        },
      });
      toast.show({
        message: reviewAction === "approve" ? "审核通过成功" : "打回质检成功",
        type: ToastType.success,
      });
      // 刷新数据
      loadReportData();
    } catch (error) {
      console.error("审核操作失败:", error);
      toast.show({
        message: error?.error || "审核操作失败",
        type: ToastType.error,
      });
    } finally {
      setSubmitting(false);
    }
  }, [projectId, reviewAction, reviewerNote, api, toast, submitting, loadReportData]);

  // 计算合规性结论（需求变更：专家质检暂时隐藏，仅计 3 项）
  const complianceConclusion = () => {
    const items = [compliance.sampling_rate, compliance.quality_score, compliance.scoring_basis, compliance.participant_role];
    const checkedCount = items.filter((c) => c && c.checked).length;
    const totalCount = items.length;

    if (checkedCount === totalCount) {
      return { text: "全部通过", color: "#52c41a" };
    } else if (checkedCount > 0) {
      return { text: "部分通过", color: "#faad14" };
    } else {
      return { text: "全部不通过", color: "#ff4d4f" };
    }
  };

  // 规范性分数：由合规性核查结果实时计算（按 4 项拆分，每项 25 分；专家质检隐藏不参与）
  const normativeScoreComputed = (() => {
    const sr = compliance.sampling_rate?.checked ? 1 : 0;
    const qs = compliance.quality_score?.checked ? 1 : 0;
    const sb = compliance.scoring_basis?.checked ? 1 : 0;
    const pr = compliance.participant_role?.checked ? 1 : 0;
    return (sr + qs + sb + pr) * 25;
  })();

  if (loading) {
    return (
      <div className="quality-report-page loading">
        <div className="loading-spinner">加载中...</div>
      </div>
    );
  }

  if (!reportData) {
    return (
      <div className="quality-report-page error">
        <div className="error-message">无法加载质检报告数据</div>
      </div>
    );
  }

  const conclusion = complianceConclusion();
  const taskStats = reportData.task_statistics || {};
  const projectInfo = reportData.project || {};

  // 检查操作权限（在render中计算，确保响应式更新）
  const projectStatus = projectInfo.project_status || project?.project_status;
  // 支持中英文状态值，确保权限判断正确
  const isQualityCheckingStatus =
    projectStatus === "质检中" ||
    projectStatus === "QUALITY_CHECKING" ||
    projectStatus === "复检中" ||
    projectStatus === "RECHECK";
  const isReviewingStatus =
    projectStatus === "审核中" ||
    projectStatus === "REVIEWING" ||
    projectStatus === "复核中" ||
    projectStatus === "RECHECKING";

  const canEditAsQualityInspector = isQualityInspector && isQualityCheckingStatus;
  const canEditAsReviewer = isReviewer && isReviewingStatus;

  return (
    <div className="quality-report-page">
      {/* 基本信息 */}
      <div
        className="quality-report-header"
        style={{
          marginTop: "10px",
          marginBottom: "10px",
          padding: "12px 0",
        }}
      >
        <div
          className="header-info"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            // gap: "16px",
            fontSize: "14px",
            lineHeight: 1.8,
            color: "#333",
          }}
        >
          <span style={{ fontWeight: 500 }}>任务名称：{projectInfo.title || project?.title || "-"}</span>
          <span className="info-separator" style={{ color: "#999", margin: "0 8px" }}>
            ｜
          </span>
          <span style={{ fontWeight: 500 }}>任务状态：{projectInfo.project_status || "-"}</span>
          <span className="info-separator" style={{ color: "#999", margin: "0 8px" }}>
            ｜
          </span>
          <span style={{ fontWeight: 500 }}>数据源：{projectInfo.data_source_name || "-"}</span>
          <span className="info-separator" style={{ color: "#999", margin: "0 8px" }}>
            ｜
          </span>
          <span style={{ fontWeight: 500 }}>
            数据源类型：{projectInfo.data_source_type_label || projectInfo.data_source_type || "-"}
          </span>
          <span className="info-separator" style={{ color: "#999", margin: "0 8px" }}>
            ｜
          </span>
          <span style={{ fontWeight: 500 }}>样本总数：{projectInfo.total_samples || 0}</span>
          <span className="info-separator" style={{ color: "#999", margin: "0 8px" }}>
            ｜
          </span>
          <span style={{ fontWeight: 500 }}>
            审核截止时间：{projectInfo.planned_end_time ? new Date(projectInfo.planned_end_time).toLocaleString() : "-"}
          </span>
        </div>
      </div>

      {/* 三个板块横向并排 */}
      <div
        style={{
          display: "flex",
          gap: "20px",
          width: "100%",
          marginTop: "10px",
          marginBottom: "24px",
          alignItems: "stretch",
          minHeight: "600px",
        }}
      >
        {/* 合规性核查 */}
        <div
          style={{
            flex: "1",
            minWidth: "300px",
            padding: "24px",
            background: "#ffffff",
            border: "1px solid #e8e8e8",
            borderRadius: "8px",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
          }}
        >
          <h3
            style={{
              margin: "0 0 20px 0",
              fontSize: "18px",
              fontWeight: "600",
              color: "#333",
              borderBottom: "2px solid #1890ff",
              paddingBottom: "10px",
            }}
          >
            合规性核查
          </h3>
          <div className="compliance-items">
            <div className="compliance-item" style={{ marginBottom: "24px" }}>
              <div className="compliance-label">
                <span>1. 抽检比例合规性</span>
                <span className="requirement">要求：{compliance.sampling_rate.requirement}</span>
              </div>
              <div className="compliance-value">
                <span>实际：{compliance.sampling_rate.actual ?? "-"}</span>
                <label className={`checkbox-label ${compliance.sampling_rate.checked ? "checked" : ""}`} title="抽检比例通过与否由系统根据实际值≥要求自动生成，不可手动选择">
                  <input
                    type="checkbox"
                    checked={compliance.sampling_rate.checked}
                    readOnly
                    disabled
                  />
                  <span className="checkmark">通过</span>
                </label>
              </div>
            </div>

            <div className="compliance-item" style={{ marginBottom: "24px" }}>
              <div className="compliance-label">
                <span>2. 质量分数</span>
                <span className="requirement">要求：{compliance.quality_score?.requirement ?? "-"}</span>
              </div>
              <div className="compliance-value">
                <span style={{ display: "block" }}>实际：{compliance.quality_score?.actual ?? "-"}</span>
                <label className={`checkbox-label ${compliance.quality_score?.checked ? "checked" : ""}`} title="质量分数通过与否由系统根据实际值≥要求自动生成，不可手动选择">
                  <input
                    type="checkbox"
                    checked={Boolean(compliance.quality_score?.checked)}
                    readOnly
                    disabled
                  />
                  <span className="checkmark">通过</span>
                </label>
              </div>
            </div>

            <div className="compliance-item" style={{ marginBottom: "24px" }}>
              <div className="compliance-label">
                <span>3. 评分依据合规性</span>
                <span className="requirement">要求：{compliance.scoring_basis.requirement}</span>
              </div>
              <div className="compliance-value">
                <span>实际：{compliance.scoring_basis.actual || "-"}</span>
                <label className={`checkbox-label ${compliance.scoring_basis.checked ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={compliance.scoring_basis.checked}
                    onChange={(e) => handleComplianceChange("scoring_basis", "checked", e.target.checked)}
                    disabled={!canEditAsQualityInspector}
                  />
                  <span className="checkmark">通过</span>
                </label>
              </div>
            </div>

            <div className="compliance-item" style={{ marginBottom: "24px" }}>
              <div className="compliance-label">
                <span>4. 参与角色合规性</span>
                <span className="requirement">要求：{compliance.participant_role.requirement}</span>
              </div>
              <div className="compliance-value">
                <span>实际：{compliance.participant_role.actual || "-"}</span>
                <label className={`checkbox-label ${compliance.participant_role.checked ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={compliance.participant_role.checked}
                    onChange={(e) => handleComplianceChange("participant_role", "checked", e.target.checked)}
                    disabled={!canEditAsQualityInspector}
                  />
                  <span className="checkmark">通过</span>
                </label>
              </div>
            </div>

            {/* 专家质检结果：需求变更暂时隐藏，不参与展示与计算 */}
          </div>
          <div
            className="compliance-conclusion"
            style={{
              color: conclusion.color,
              marginTop: "24px",
            }}
          >
            【合规性结论】：{conclusion.text}
          </div>
        </div>

        {/* 质检报告详情 */}
        <div
          style={{
            flex: "1",
            minWidth: "300px",
            padding: "24px",
            background: "#ffffff",
            border: "1px solid #e8e8e8",
            borderRadius: "8px",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
          }}
        >
          <h3
            style={{
              margin: "0 0 20px 0",
              fontSize: "18px",
              fontWeight: "600",
              color: "#333",
              borderBottom: "2px solid #1890ff",
              paddingBottom: "10px",
            }}
          >
            质检报告详情
          </h3>
          <div style={{ fontSize: "12px", color: "#8c8c8c", lineHeight: 1.6, margin: "-8px 0 16px 0" }}>
            质量分数（要求）：质检第一次通过率；准确性：质检最终通过率；规范性：合规性核查 4 项得分，每项 25 分。
          </div>
          <div className="report-details">
            <div
              className="statistics-row"
              style={{
                display: "flex",
                gap: 0,
                padding: 0,
                background: "#ffffff",
                borderRadius: "8px",
                overflow: "hidden",
                border: "1px solid #e8e8e8",
                margin: 0,
              }}
            >
              <div
                className="stat-item"
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "24px 16px",
                  background: "#ffffff",
                  borderRight: "1px solid #e8e8e8",
                  margin: 0,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <div
                  className="stat-value"
                  style={{
                    fontSize: "32px",
                    fontWeight: 700,
                    color: "#1890ff",
                    marginBottom: "8px",
                    lineHeight: 1.2,
                  }}
                >
                  {taskStats.total_samples || 0}
                </div>
                <div
                  className="stat-label"
                  style={{
                    fontSize: "14px",
                    color: "#666",
                    lineHeight: 1.4,
                  }}
                >
                  抽检样本数
                </div>
              </div>
              <div
                className="stat-item"
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "24px 16px",
                  background: "#ffffff",
                  borderRight: "1px solid #e8e8e8",
                  margin: 0,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <div
                  className="stat-value"
                  style={{
                    fontSize: "32px",
                    fontWeight: 700,
                    color: "#1890ff",
                    marginBottom: "8px",
                    lineHeight: 1.2,
                  }}
                >
                  {taskStats.accepted_count || 0}
                </div>
                <div
                  className="stat-label"
                  style={{
                    fontSize: "14px",
                    color: "#666",
                    lineHeight: 1.4,
                  }}
                >
                  接受
                </div>
              </div>
              <div
                className="stat-item"
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "24px 16px",
                  background: "#ffffff",
                  borderRight: "none",
                  margin: 0,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <div
                  className="stat-value"
                  style={{
                    fontSize: "32px",
                    fontWeight: 700,
                    color: "#1890ff",
                    marginBottom: "8px",
                    lineHeight: 1.2,
                  }}
                >
                  {taskStats.rejected_count || 0}
                </div>
                <div
                  className="stat-label"
                  style={{
                    fontSize: "14px",
                    color: "#666",
                    lineHeight: 1.4,
                  }}
                >
                  驳回
                </div>
              </div>
            </div>

            <div
              className="score-row"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "20px",
                padding: "32px 0",
                borderBottom: "1px solid #f0f0f0",
                marginBottom: "24px",
                width: "100%",
                boxSizing: "border-box",
              }}
            >
              <div
                className="score-item"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                  width: "100%",
                }}
              >
                <div
                  className="score-label"
                  style={{
                    fontSize: "14px",
                    color: "#333",
                    minWidth: "70px",
                    flexShrink: 0,
                    fontWeight: 500,
                  }}
                >
                  规范性
                </div>
                <span style={{ fontSize: "14px", color: "#333" }}>
                  {normativeScoreComputed} 分
                </span>
              </div>
              <div
                className="score-item"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                  width: "100%",
                }}
              >
                <div
                  className="score-label"
                  style={{
                    fontSize: "14px",
                    color: "#333",
                    minWidth: "70px",
                    flexShrink: 0,
                    fontWeight: 500,
                  }}
                >
                  准确性
                </div>
                <span style={{ fontSize: "14px", color: "#333" }}>
                  {reportDetails.accuracy_score != null ? reportDetails.accuracy_score : "-"} 分
                </span>
              </div>
            </div>

            <div
              className="conclusion-row"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                marginTop: "8px",
              }}
            >
              <div
                className="conclusion-label"
                style={{
                  fontSize: "14px",
                  fontWeight: 500,
                  color: "#333",
                }}
              >
                【质检结论】
              </div>
              <textarea
                className="conclusion-input"
                value={reportDetails.conclusion || ""}
                onChange={(e) => handleReportDetailsChange("conclusion", e.target.value)}
                disabled={!canEditAsQualityInspector}
                placeholder="输入质检结论"
                rows={3}
                style={{
                  width: "100%",
                  maxWidth: "100%",
                  padding: "12px 16px",
                  border: "1px solid #333333",
                  borderRadius: "6px",
                  fontSize: "14px",
                  resize: "vertical",
                  minHeight: "100px",
                  fontFamily: "inherit",
                  lineHeight: 1.5,
                  boxSizing: "border-box",
                }}
              />
            </div>
          </div>
        </div>

        {/* 审核操作 */}
        <div
          style={{
            flex: "1",
            minWidth: "300px",
            padding: "24px",
            background: "#ffffff",
            border: "1px solid #e8e8e8",
            borderRadius: "8px",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-start",
          }}
        >
          <h3
            style={{
              margin: "0 0 20px 0",
              fontSize: "18px",
              fontWeight: "600",
              color: "#333",
              borderBottom: "2px solid #1890ff",
              paddingBottom: "10px",
            }}
          >
            审核操作
          </h3>
          {canEditAsQualityInspector && (
            <div className="review-actions">
              <div className="note-section">
                <div className="note-label">【备注】</div>
                <textarea
                  className="note-input"
                  style={{
                    width: "100%",
                    maxWidth: "100%",
                    boxSizing: "border-box",
                    border: "1px solid #333333",
                  }}
                  value={qualityCheckerNote}
                  onChange={(e) => setQualityCheckerNote(e.target.value)}
                  placeholder="输入标注任务质检说明"
                  rows={4}
                />
              </div>
              <Button variant="primary" onClick={handleSubmitReview} disabled={submitting}>
                {submitting ? "提交中..." : "提交审核"}
              </Button>
            </div>
          )}

          {canEditAsReviewer && (
            <div className="review-actions">
              <div className="review-options">
                <label className="radio-label">
                  <input
                    type="radio"
                    name="review-action"
                    value="approve"
                    checked={reviewAction === "approve"}
                    onChange={(e) => setReviewAction(e.target.value)}
                  />
                  <span>审核通过</span>
                </label>
                <label className="radio-label">
                  <input
                    type="radio"
                    name="review-action"
                    value="reject"
                    checked={reviewAction === "reject"}
                    onChange={(e) => setReviewAction(e.target.value)}
                  />
                  <span>打回质检</span>
                </label>
              </div>
              <div className="note-section">
                <div className="note-label">【备注】</div>
                <textarea
                  className="note-input"
                  style={{
                    width: "100%",
                    maxWidth: "100%",
                    boxSizing: "border-box",
                    border: "1px solid #333333",
                  }}
                  value={reviewerNote}
                  onChange={(e) => setReviewerNote(e.target.value)}
                  placeholder="输入具体异议说明"
                  rows={4}
                />
              </div>
              <Button variant="primary" onClick={handleReviewAction} disabled={submitting}>
                {submitting ? "提交中..." : "确认提交"}
              </Button>
            </div>
          )}

          {!canEditAsQualityInspector && !canEditAsReviewer && (
            <div className="no-permission">当前状态不允许操作，或您没有操作权限</div>
          )}
        </div>
      </div>
    </div>
  );
};

QualityReportPage.path = "/quality-report";
QualityReportPage.title = "审核";
