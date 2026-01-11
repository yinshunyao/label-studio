import React, { useState, useEffect } from "react";
import { Button, DataTable, Typography, Select, useToast, ToastType } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { useHistory } from "react-router";
import { cn } from "../../utils/bem";
import { confirm } from "../../components/Modal/Modal";
// import { PagePath } from "../../components/PagePath/PagePath"; // 已移除，面包屑在顶部显示
// import { Input } from "../../components/Form"; // 使用原生input代替
import "./UserManagement.scss";

const rootClass = cn("user-management");

export const UserManagementPage = () => {
  const api = React.useContext(ApiContext);
  const { user: currentUser } = useAuth();
  const history = useHistory();
  const abortController = useAbortController();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [networkState, setNetworkState] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editingField, setEditingField] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newUser, setNewUser] = useState({
    username: "",
    first_name: "",
    role: null,
  });
  const [createError, setCreateError] = useState("");

  useUpdatePageTitle("用户管理");

  // 权限检查
  useEffect(() => {
    if (currentUser) {
      const userRoleCode = currentUser.role_code;
      const hasAdminPermission = userRoleCode === 'admin' || userRoleCode === 'super_admin';
      
      if (!hasAdminPermission) {
        // 没有权限，重定向到首页并显示提示
        alert('您没有权限访问用户管理页面');
        history.replace('/');
      }
    }
  }, [currentUser, history]);

  // 如果用户没有权限，不渲染页面内容
  if (currentUser) {
    const userRoleCode = currentUser.role_code;
    const hasAdminPermission = userRoleCode === 'admin' || userRoleCode === 'super_admin';
    
    if (!hasAdminPermission) {
      return null; // 等待重定向
    }
  }

  // 获取用户列表
  const fetchUsers = async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const data = await api.callApi("users", {
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      setUsers(data.results || data || []);
      setNetworkState("loaded");
    } catch (error) {
      console.error("Failed to fetch users:", error);
      setNetworkState("error");
    }
  };

  // 获取角色列表
  const fetchRoles = async () => {
    try {
      const data = await api.callApi("roles", {
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      setRoles(data.results || data || []);
    } catch (error) {
      console.error("Failed to fetch roles:", error);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchRoles();
  }, []);

  // 更新用户姓名
  const handleUpdateName = async (userId, fullName) => {
    try {
      const user = users.find((u) => u.id === userId);
      if (!user) return;

      // 将全名保存到first_name字段
      await api.callApi("updateUser", {
        params: { pk: userId },
        body: {
          first_name: fullName,
          last_name: "", // 清空last_name，因为全名保存在first_name中
        },
      });

      fetchUsers();
      setEditingUser(null);
      setEditingField(null);
    } catch (error) {
      console.error("Failed to update user name:", error);
    }
  };

  // 更新用户角色
  const handleUpdateRole = async (userId, roleId) => {
    try {
      await api.callApi("updateUser", {
        params: { pk: userId },
        body: {
          role: roleId || null,
        },
      });

      fetchUsers();
      setEditingUser(null);
      setEditingField(null);
    } catch (error) {
      console.error("Failed to update user role:", error);
    }
  };

  // 删除用户
  const handleDeleteUser = async (userId) => {
    confirm({
      title: "确认删除",
      body: "确定要删除该用户吗？此操作不可恢复。",
      okText: "确认",
      cancelText: "取消",
      onOk: async () => {
        try {
          await api.callApi("deleteUser", {
            params: { pk: userId },
          });

          fetchUsers();
          toast?.show({
            message: "用户已删除",
            type: ToastType.success,
          });
        } catch (error) {
          console.error("Failed to delete user:", error);
          toast?.show({
            message: "删除用户失败，请稍后重试",
            type: ToastType.error,
          });
        }
      },
    });
  };

  // 重置密码
  const handleResetPassword = async (userId) => {
    confirm({
      title: "确认重置密码",
      body: "确定要重置该用户的密码为ls123456吗？",
      okText: "确认",
      cancelText: "取消",
      onOk: async () => {
        try {
          // 直接使用fetch API调用，避免API配置问题
          const hostname = window.APP_SETTINGS?.hostname || window.location.origin;
          const response = await fetch(`${hostname}/api/users/${userId}/reset-password/`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
          });

          if (response.ok) {
            const result = await response.json().catch(() => ({}));
            toast?.show({
              message: "密码已重置为ls123456",
              type: ToastType.success,
            });
          } else {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || errorData.error || `HTTP ${response.status}`);
          }
        } catch (error) {
          console.error("Failed to reset password:", error);
          toast?.show({
            message: `重置密码失败：${error.message || "请稍后重试"}`,
            type: ToastType.error,
          });
        }
      },
    });
  };

  // 获取用户全名
  const getUserFullName = (user) => {
    if (!user) return "未命名";
    const firstName = user.first_name || "";
    const lastName = user.last_name || "";
    return `${firstName} ${lastName}`.trim() || user.username || user.email || "未命名";
  };

  // 创建新用户
  const handleCreateUser = async () => {
    setCreateError("");

    // 验证用户名格式（英文数字或下划线）
    const usernamePattern = /^[a-zA-Z0-9_]+$/;
    if (!usernamePattern.test(newUser.username)) {
      setCreateError("用户名只能包含英文、数字或下划线");
      return;
    }

    // 检查用户名是否为空
    if (!newUser.username.trim()) {
      setCreateError("用户名不能为空");
      return;
    }

    // 检查姓名是否为空
    if (!newUser.first_name.trim()) {
      setCreateError("姓名不能为空");
      return;
    }

    try {
      // 检查用户名是否已存在
      const existingUser = users.find((u) => u.username === newUser.username.trim());
      if (existingUser) {
        setCreateError("用户名已存在");
        return;
      }

      const body = {
        username: newUser.username.trim(),
        first_name: newUser.first_name.trim(),
        last_name: "",
      };

      if (newUser.role) {
        body.role = newUser.role;
      }

      const result = await api.callApi("createUser", {
        body,
      });

      // 检查API返回的错误
      if (result?.error || result?.$meta?.ok === false) {
        const errorData = result?.response || result;
        if (errorData?.username) {
          setCreateError(Array.isArray(errorData.username) ? errorData.username[0] : errorData.username);
        } else if (errorData?.detail) {
          setCreateError(errorData.detail);
        } else {
          setCreateError("创建用户失败，请稍后重试");
        }
        return;
      }

      // 重置表单
      setNewUser({ username: "", first_name: "", role: null });
      setShowCreateModal(false);
      setCreateError("");
      fetchUsers();
    } catch (error) {
      console.error("Failed to create user:", error);
      const errorData = error?.response?.data || error?.response || {};
      if (errorData?.username) {
        setCreateError(Array.isArray(errorData.username) ? errorData.username[0] : errorData.username);
      } else if (errorData?.detail) {
        setCreateError(errorData.detail);
      } else {
        setCreateError("创建用户失败，请稍后重试");
      }
    }
  };

  // 表格列定义
  const columns = [
    {
      accessorKey: "username",
      header: "用户名",
      cell: ({ row }) => {
        const user = row.original;
        if (!user) return null;
        
        return (
          <div className={rootClass.elem("username-cell")}>
            <Typography variant="body1">{user.username || user.email || "-"}</Typography>
          </div>
        );
      },
    },
    {
      accessorKey: "name",
      header: "姓名",
      cell: ({ row }) => {
        const user = row.original;
        if (!user) return null;
        
        const isEditing = editingUser === user.id && editingField === "name";
        const fullName = getUserFullName(user);

        if (isEditing) {
          return (
            <div className={rootClass.elem("name-edit")}>
              <input
                type="text"
                defaultValue={getUserFullName(user)}
                placeholder="姓名"
                className={rootClass.elem("name-input")}
                onBlur={(e) => {
                  const fullName = e.target.value.trim();
                  if (fullName) {
                    handleUpdateName(user.id, fullName);
                  } else {
                    setEditingUser(null);
                    setEditingField(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const fullName = e.target.value.trim();
                    if (fullName) {
                      handleUpdateName(user.id, fullName);
                    } else {
                      setEditingUser(null);
                      setEditingField(null);
                    }
                  } else if (e.key === "Escape") {
                    setEditingUser(null);
                    setEditingField(null);
                  }
                }}
                autoFocus
              />
            </div>
          );
        }

        return (
          <div
            className={rootClass.elem("name-cell")}
            onClick={() => {
              setEditingUser(user.id);
              setEditingField("name");
            }}
          >
            <Typography variant="body1">{fullName}</Typography>
          </div>
        );
      },
    },
    {
      accessorKey: "role",
      header: "角色",
      cell: ({ row }) => {
        const user = row.original;
        if (!user) return null;
        
        const isEditing = editingUser === user.id && editingField === "role";

        if (isEditing) {
          const roleOptions = roles.map((role) => ({
            value: role.id,
            label: role.name,
          }));

          return (
            <div className={rootClass.elem("role-edit")}>
              <Select
                value={user.role_id || null}
                options={[{ value: null, label: "无角色" }, ...roleOptions]}
                onChange={(value) => {
                  handleUpdateRole(user.id, value);
                }}
                onBlur={() => {
                  setEditingUser(null);
                  setEditingField(null);
                }}
                autoFocus
              />
            </div>
          );
        }

        return (
          <div
            className={rootClass.elem("role-cell")}
            onClick={() => {
              setEditingUser(user.id);
              setEditingField("role");
            }}
          >
            <Typography variant="body1">{user.role_name || "无角色"}</Typography>
          </div>
        );
      },
    },
    {
      accessorKey: "actions",
      header: "操作",
      cell: ({ row }) => {
        const user = row.original;
        if (!user) return null;
        
        const isCurrentUser = currentUser && user.id === currentUser.id;

        if (isCurrentUser) {
          return (
            <div className={rootClass.elem("actions-cell")}>
              <Typography variant="body2" className={rootClass.elem("current-user-label")}>
                当前登录
              </Typography>
            </div>
          );
        }

        return (
          <div className={rootClass.elem("actions-cell")}>
            <Button
              size="small"
              className={rootClass.elem("reset-password-btn")}
              onClick={(e) => {
                e.stopPropagation();
                handleResetPassword(user.id);
              }}
            >
              重置密码
            </Button>
            <Button
              size="small"
              variant="negative"
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteUser(user.id);
              }}
            >
              删除
            </Button>
          </div>
        );
      },
    },
  ];

  if (networkState === "loading") {
    return (
      <div className={rootClass.toClassName()}>
        <div className={rootClass.elem("loading")}>加载中...</div>
      </div>
    );
  }

  if (networkState === "error") {
    return (
      <div className={rootClass.toClassName()}>
        <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>
      </div>
    );
  }

  return (
    <div className={rootClass.toClassName()}>
      <div className={rootClass.elem("header")}>
        {/* 移除 PagePath，面包屑已在顶部显示 */}
        <Button
          variant="primary"
          size="small"
          onClick={() => setShowCreateModal(true)}
          className={rootClass.elem("create-btn")}
        >
          新建用户
        </Button>
      </div>

      <div className={rootClass.elem("content")}>
        <DataTable
          data={users}
          columns={columns}
          isLoading={networkState === "loading"}
          emptyState={{
            title: "暂无用户",
            description: "系统中还没有用户数据",
          }}
        />
      </div>

      {/* 新建用户弹窗 */}
      {showCreateModal && (
        <div className={rootClass.elem("modal-overlay")}>
          <div className={rootClass.elem("modal")}>
            <div className={rootClass.elem("modal-header")}>
              <Typography variant="h3">新建用户</Typography>
              <Button variant="ghost" size="small" onClick={() => setShowCreateModal(false)}>
                ×
              </Button>
            </div>

            <div className={rootClass.elem("modal-content")}>
              <div className={rootClass.elem("form-group")}>
                <label className={rootClass.elem("form-label")}>
                  用户名 <span className={rootClass.elem("required")}>*</span>
                </label>
                <input
                  type="text"
                  className={rootClass.elem("form-input")}
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  placeholder="请输入用户名（英文、数字或下划线）"
                  pattern="[a-zA-Z0-9_]+"
                />
                <div className={rootClass.elem("form-hint")}>
                  用户名只能包含英文、数字或下划线
                </div>
              </div>

              <div className={rootClass.elem("form-group")}>
                <label className={rootClass.elem("form-label")}>
                  姓名 <span className={rootClass.elem("required")}>*</span>
                </label>
                <input
                  type="text"
                  className={rootClass.elem("form-input")}
                  value={newUser.first_name}
                  onChange={(e) => setNewUser({ ...newUser, first_name: e.target.value })}
                  placeholder="请输入姓名"
                />
              </div>

              <div className={rootClass.elem("form-group")}>
                <label className={rootClass.elem("form-label")}>角色</label>
                <Select
                  value={newUser.role}
                  options={[{ value: null, label: "无角色" }, ...roles.map((r) => ({ value: r.id, label: r.name }))]}
                  onChange={(value) => setNewUser({ ...newUser, role: value })}
                />
              </div>

              {createError && (
                <div className={rootClass.elem("error-message")}>{createError}</div>
              )}
            </div>

            <div className={rootClass.elem("modal-footer")}>
              <Button variant="ghost" onClick={() => setShowCreateModal(false)}>
                取消
              </Button>
              <Button variant="primary" onClick={handleCreateUser}>
                创建
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

UserManagementPage.title = "用户管理";
UserManagementPage.path = "/user-management";
UserManagementPage.exact = true;

