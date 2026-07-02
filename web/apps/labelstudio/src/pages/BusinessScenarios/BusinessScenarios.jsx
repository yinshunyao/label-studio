import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Select, Typography, useToast, ToastType } from "@humansignal/ui";
import { Input, TextArea } from "../../components/Form";
import { confirm } from "../../components/Modal/Modal";
import { ApiContext } from "../../providers/ApiProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { isAdmin } from "../../utils/rolePermissions";
import "./BusinessScenarios.scss";

const rootClass = cn("business-scenarios");
// Support common Chinese/English separators: , ， ; ； 、 and newline.
const TAG_SPLIT_RE = /[,\uFF0C;\uFF1B\u3001\n]/;

const isAdminRole = (user) => {
  const roleCode = String(
    user?.role_code ??
      user?.role?.code ??
      user?.role ??
      user?.active_organization_role ??
      "",
  )
    .trim()
    .toLowerCase();
  return isAdmin(roleCode);
};

const normalizeTags = (values) => {
  const normalized = [];
  (values || []).forEach((item) => {
    String(item ?? "")
      .split(TAG_SPLIT_RE)
      .map((x) => x.trim())
      .forEach((text) => {
        if (text && !normalized.includes(text)) normalized.push(text);
      });
  });
  return normalized;
};

const parseTagInput = (value) =>
  normalizeTags(
    String(value || "")
      .split(TAG_SPLIT_RE)
      .map((x) => x.trim()),
  );

const TagEditor = ({ label, values, onChange, placeholder = "输入后回车添加" }) => {
  const [input, setInput] = useState("");

  const addTags = (rawValue) => {
    const toAdd = parseTagInput(rawValue);
    if (!toAdd.length) return;
    onChange(normalizeTags([...(values || []), ...toAdd]));
  };

  const removeTag = (tag) => onChange((values || []).filter((x) => x !== tag));

  return (
    <div className={rootClass.elem("form-group")}>
      <label className={rootClass.elem("form-label")}>{label}</label>
      <div className={rootClass.elem("tag-input-wrap")}>
        <Input
          value={input}
          placeholder={placeholder}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "," || e.key === "，") {
              e.preventDefault();
              addTags(input);
              setInput("");
            }
          }}
          onBlur={() => {
            addTags(input);
            setInput("");
          }}
        />
      </div>
      {!!values?.length && (
        <div className={rootClass.elem("tags")}>
          {values.map((tag) => (
            <span key={tag} className={rootClass.elem("tag")}>
              {tag}
              <button type="button" onClick={() => removeTag(tag)} aria-label="删除标签">
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

const ScenarioModal = ({ open, mode, parentOptions, data, onClose, onSubmit, loading }) => {
  const [name, setName] = useState("");
  const [definition, setDefinition] = useState("");
  const [serverBusiness, setServerBusiness] = useState([]);
  const [dataComposition, setDataComposition] = useState([]);
  const [parentId, setParentId] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(data?.name || "");
    setDefinition(data?.definition || "");
    setServerBusiness(normalizeTags(data?.server_business || []));
    setDataComposition(normalizeTags(data?.data_composition || []));
    setParentId(data?.parent ? String(data.parent) : "");
  }, [open, data]);

  if (!open) return null;

  return (
    <div className={rootClass.elem("modal-mask")}>
      <div className={rootClass.elem("modal")}>
        <div className={rootClass.elem("modal-header")}>
          <Typography variant="h4">{mode === "edit" ? "编辑业务场景" : "新增业务场景"}</Typography>
        </div>
        <div className={rootClass.elem("modal-body")}>
          {mode !== "edit" && (
            <div className={rootClass.elem("form-group")}>
              <label className={rootClass.elem("form-label")}>上级场景</label>
              <Select
                value={parentId}
                onChange={(value) => setParentId(String(value || ""))}
                options={[{ value: "", label: "新增一级场景" }, ...parentOptions]}
                style={{ width: "100%" }}
              />
            </div>
          )}
          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>场景名称 *</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="请输入场景名称" />
          </div>
          <div className={rootClass.elem("form-group")}>
            <label className={rootClass.elem("form-label")}>场景定义</label>
            <TextArea
              className={rootClass.elem("long-textarea")}
              value={definition}
              rows={3}
              placeholder="请输入场景定义"
              onChange={(e) => setDefinition(e.target.value)}
            />
          </div>
          <TagEditor label="支撑业务系统（标签）" values={serverBusiness} onChange={setServerBusiness} />
          <TagEditor label="核心数据要素（标签）" values={dataComposition} onChange={setDataComposition} />
        </div>
        <div className={rootClass.elem("modal-footer")}>
          <Button look="outlined" onClick={onClose} disabled={loading}>
            取消
          </Button>
          <Button
            variant="primary"
            disabled={loading || !name.trim()}
            onClick={() =>
              onSubmit({
                name: name.trim(),
                definition: definition.trim(),
                server_business: serverBusiness,
                data_composition: dataComposition,
                parent_id: parentId ? Number(parentId) : null,
              })
            }
          >
            {loading ? "保存中..." : "保存"}
          </Button>
        </div>
      </div>
    </div>
  );
};

export const BusinessScenariosPage = () => {
  const api = React.useContext(ApiContext);
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = isAdminRole(user);
  const apiRef = useRef(api);
  const lockOwnedRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scenarios, setScenarios] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [lockState, setLockState] = useState({ locked: false, owned_by_current_user: false, holder: null });
  const [modal, setModal] = useState({ open: false, mode: "create", data: null });

  useEffect(() => {
    apiRef.current = api;
  }, [api]);

  useEffect(() => {
    lockOwnedRef.current = !!lockState.owned_by_current_user;
  }, [lockState.owned_by_current_user]);

  const fetchScenarios = async () => {
    setLoading(true);
    try {
      const result = await api.callApi("businessScenariosList", { suppressError: true });
      const data = result?.results || result?.response?.results || result?.response || result || [];
      setScenarios(Array.isArray(data) ? data : []);
    } catch {
      setScenarios([]);
      toast?.show({ message: "加载业务场景失败", type: ToastType.error });
    } finally {
      setLoading(false);
    }
  };

  const fetchLockState = async () => {
    try {
      const result = await api.callApi("businessScenarioLockStatus", { suppressError: true });
      const data = result?.response || result || {};
      setLockState({
        locked: !!data.locked,
        owned_by_current_user: !!data.owned_by_current_user,
        holder: data.holder || null,
      });
    } catch {
      setLockState({ locked: false, owned_by_current_user: false, holder: null });
    }
  };

  useEffect(() => {
    fetchScenarios();
    fetchLockState();
  }, []);

  useEffect(() => {
    if (!lockState.owned_by_current_user) return undefined;
    const timer = setInterval(async () => {
      const res = await apiRef.current.callApi("businessScenarioHeartbeatLock", { suppressError: true });
      if (!(res?.success || res?.response?.success)) {
        await fetchLockState();
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [lockState.owned_by_current_user]);

  // Release lock only on component unmount.
  useEffect(() => {
    return () => {
      if (lockOwnedRef.current) {
        apiRef.current.callApi("businessScenarioReleaseLock", { suppressError: true });
      }
    };
  }, []);

  const acquireLock = async () => {
    const result = await api.callApi("businessScenarioAcquireLock", { suppressError: true });
    if (result?.success || result?.response?.success) {
      await fetchLockState();
      toast?.show({ message: "已进入编辑模式", type: ToastType.success });
      return true;
    }
    await fetchLockState();
    toast?.show({
      message: "当前有其他用户正在编辑，请稍后再试",
      type: ToastType.warning,
    });
    return false;
  };

  const releaseLock = async () => {
    await api.callApi("businessScenarioReleaseLock", { suppressError: true });
    await fetchLockState();
    toast?.show({ message: "已退出编辑模式", type: ToastType.info });
  };

  const ensureEditMode = async () => {
    if (lockState.owned_by_current_user) return true;
    return acquireLock();
  };

  const roots = useMemo(
    () => scenarios.filter((item) => Number(item.level) === 1).sort((a, b) => String(a.scenario_id).localeCompare(String(b.scenario_id))),
    [scenarios],
  );

  const childMap = useMemo(() => {
    const map = {};
    scenarios.forEach((item) => {
      const parentScenario = item.parent_scenario;
      if (!parentScenario) return;
      if (!map[parentScenario]) map[parentScenario] = [];
      map[parentScenario].push(item);
    });
    Object.keys(map).forEach((key) => {
      map[key].sort((a, b) => String(a.scenario_id).localeCompare(String(b.scenario_id)));
    });
    return map;
  }, [scenarios]);

  const flatRows = useMemo(() => {
    const rows = [];
    roots.forEach((root) => {
      rows.push({ ...root, _depth: 0 });
      if (expanded[root.scenario_id]) {
        (childMap[root.scenario_id] || []).forEach((child) => rows.push({ ...child, _depth: 1 }));
      }
    });
    return rows;
  }, [roots, childMap, expanded]);

  const parentOptions = useMemo(
    () =>
      roots.map((root) => ({
        value: String(root.id),
        label: `${root.scenario_id} ${root.name}`,
      })),
    [roots],
  );

  const openCreateModal = async (parentPk = null) => {
    const ok = await ensureEditMode();
    if (!ok) return;
    setModal({
      open: true,
      mode: "create",
      data: parentPk ? { parent: parentPk } : null,
    });
  };

  const openEditModal = async (item) => {
    const ok = await ensureEditMode();
    if (!ok) return;
    setModal({ open: true, mode: "edit", data: item });
  };

  const closeModal = () => setModal({ open: false, mode: "create", data: null });

  const handleDelete = async (item) => {
    const ok = await ensureEditMode();
    if (!ok) return;

    const requestDelete = async () =>
      api.callApi("businessScenarioDelete", {
        params: { id: item.id },
        suppressError: true,
      });

    const requestCascadeDelete = async () =>
      api.callApi("businessScenarioCascadeDelete", {
        params: { id: item.id },
        suppressError: true,
      });

    confirm({
      title: "删除业务场景",
      body: `确定删除 "${item.name}" 吗？`,
      okText: "确认",
      cancelText: "取消",
      onOk: async () => {
        const result = await requestDelete();
        const responseError = result?.response?.error || result?.error;
        const hasChildren = !!result?.response?.has_children;

        if (responseError && hasChildren) {
          const childrenCount = Number(result?.response?.children_count || 0);
          confirm({
            title: "存在子场景",
            body:
              childrenCount > 0
                ? `当前场景下存在 ${childrenCount} 个子场景，是否全部删除？`
                : "当前场景下存在子场景，是否全部删除？",
            okText: "全部删除",
            cancelText: "取消",
            onOk: async () => {
              const cascadeResult = await requestCascadeDelete();
              if (cascadeResult?.error || cascadeResult?.response?.error) {
                toast?.show({
                  message: cascadeResult?.response?.error || cascadeResult?.error || "删除失败",
                  type: ToastType.error,
                });
                return;
              }
              toast?.show({ message: "删除成功", type: ToastType.success });
              await fetchScenarios();
            },
          });
          return;
        }

        if (responseError) {
          toast?.show({
            message: responseError || "删除失败",
            type: ToastType.error,
          });
          return;
        }
        toast?.show({ message: "删除成功", type: ToastType.success });
        await fetchScenarios();
      },
    });
  };

  const saveScenario = async (payload) => {
    setSaving(true);
    try {
      let result;
      if (modal.mode === "edit" && modal.data?.id) {
        result = await api.callApi("businessScenarioUpdate", {
          params: { id: modal.data.id },
          body: {
            name: payload.name,
            definition: payload.definition,
            server_business: payload.server_business,
            data_composition: payload.data_composition,
          },
          suppressError: true,
        });
      } else {
        result = await api.callApi("businessScenarioCreate", {
          body: payload,
          suppressError: true,
        });
      }

      if (result?.error || result?.response?.error) {
        toast?.show({
          message: result?.response?.error || result?.error || "保存失败",
          type: ToastType.error,
        });
        return;
      }

      toast?.show({ message: "保存成功", type: ToastType.success });
      closeModal();
      await fetchScenarios();
    } finally {
      setSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className={rootClass.toClassName()}>
        <Typography variant="body1">仅管理员可访问业务场景管理</Typography>
      </div>
    );
  }

  return (
    <div className={rootClass.toClassName()}>
      <div className={rootClass.elem("header")}>
        <div className={rootClass.elem("actions")}>
          {!lockState.owned_by_current_user ? (
            <Button variant="primary" onClick={acquireLock}>
              进入编辑模式
            </Button>
          ) : (
            <Button look="outlined" onClick={releaseLock}>
              退出编辑模式
            </Button>
          )}
          <Button variant="primary" disabled={!lockState.owned_by_current_user} onClick={() => openCreateModal(null)}>
            新增一级场景
          </Button>
        </div>
      </div>

      {lockState.locked && !lockState.owned_by_current_user && (
        <div className={rootClass.elem("lock-tip")}>
          当前由 {lockState.holder?.email || `用户#${lockState.holder?.user_id || "-"}`} 持有编辑锁
        </div>
      )}

      <div className={rootClass.elem("table-wrap")}>
        {loading ? (
          <div className={rootClass.elem("empty")}>加载中...</div>
        ) : flatRows.length === 0 ? (
          <div className={rootClass.elem("empty")}>暂无业务场景</div>
        ) : (
          <table className={rootClass.elem("table")}>
            <thead>
              <tr>
                <th>场景编号</th>
                <th>场景名称</th>
                <th>场景定义</th>
                <th>支撑业务系统</th>
                <th>核心数据要素</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {flatRows.map((item) => {
                const isRoot = item._depth === 0;
                const hasChildren = (childMap[item.scenario_id] || []).length > 0;
                const isExpanded = !!expanded[item.scenario_id];
                return (
                  <tr key={item.id}>
                    <td>{item.scenario_id}</td>
                    <td>
                      <div className={rootClass.elem("name-cell")} style={{ paddingLeft: `${item._depth * 24}px` }}>
                        {isRoot && hasChildren && (
                          <button
                            type="button"
                            className={rootClass.elem("toggle")}
                            onClick={() => setExpanded((prev) => ({ ...prev, [item.scenario_id]: !prev[item.scenario_id] }))}
                          >
                            {isExpanded ? "▾" : "▸"}
                          </button>
                        )}
                        <span>{item.name}</span>
                      </div>
                    </td>
                    <td>
                      <span className={rootClass.elem("cell-ellipsis")} title={item.definition || "-"}>
                        {item.definition || "-"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={rootClass.elem("cell-ellipsis")}
                        title={(item.server_business || []).join(" / ") || "-"}
                      >
                        {(item.server_business || []).join(" / ") || "-"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={rootClass.elem("cell-ellipsis")}
                        title={(item.data_composition || []).join(" / ") || "-"}
                      >
                        {(item.data_composition || []).join(" / ") || "-"}
                      </span>
                    </td>
                    <td>
                      <div className={rootClass.elem("op-cell")}>
                        <button type="button" onClick={() => openEditModal(item)}>
                          编辑
                        </button>
                        {isRoot && (
                          <button type="button" onClick={() => openCreateModal(item.id)}>
                            新增子级
                          </button>
                        )}
                        <button type="button" className={rootClass.elem("danger")} onClick={() => handleDelete(item)}>
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ScenarioModal
        open={modal.open}
        mode={modal.mode}
        data={modal.data}
        parentOptions={parentOptions}
        loading={saving}
        onClose={closeModal}
        onSubmit={saveScenario}
      />
    </div>
  );
};

BusinessScenariosPage.path = "/business-scenarios";
BusinessScenariosPage.exact = true;
BusinessScenariosPage.title = "业务场景管理";
