import React, { useState, useEffect } from "react";
import { Button, DataTable, Typography, Badge } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { useHistory } from "react-router";
import { cn } from "../../utils/bem";
import { PermissionSelector } from "./PermissionSelector";
// import { PagePath } from "../../components/PagePath/PagePath"; // 已移除，面包屑在顶部显示
import "./RoleManagement.scss";

const rootClass = cn("role-management");

export const RoleManagementPage = () => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const { user } = useAuth();
  const history = useHistory();
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [networkState, setNetworkState] = useState(null);
  const [editingRole, setEditingRole] = useState(null);
  const [showPermissionSelector, setShowPermissionSelector] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);

  useUpdatePageTitle("角色管理");

  // 权限检查
  useEffect(() => {
    if (user) {
      const userRoleCode = user.role_code;
      const hasAdminPermission = userRoleCode === 'admin' || userRoleCode === 'super_admin';
      
      if (!hasAdminPermission) {
        // 没有权限，重定向到首页并显示提示
        alert('您没有权限访问角色管理页面');
        history.replace('/');
      }
    }
  }, [user, history]);

  // 如果用户没有权限，不渲染页面内容
  if (user) {
    const userRoleCode = user.role_code;
    const hasAdminPermission = userRoleCode === 'admin' || userRoleCode === 'super_admin';
    
    if (!hasAdminPermission) {
      return null; // 等待重定向
    }
  }

  // 获取角色列表
  const fetchRoles = async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const data = await api.callApi("roles", {
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      setRoles(data.results || data || []);
      setNetworkState("loaded");
    } catch (error) {
      console.error("Failed to fetch roles:", error);
      setNetworkState("error");
    }
  };

  // 获取权限列表
  const fetchPermissions = async () => {
    try {
      const data = await api.callApi("permissions", {
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      setPermissions(data.results || data || []);
    } catch (error) {
      console.error("Failed to fetch permissions:", error);
    }
  };

  useEffect(() => {
    fetchRoles();
    fetchPermissions();
  }, []);

  // 删除权限
  const handleRemovePermission = async (roleId, permissionId) => {
    try {
      const role = roles.find((r) => r.id === roleId);
      if (!role) return;

      const updatedPermissions = role.permissions.filter((p) => p.id !== permissionId);
      const permissionIds = updatedPermissions.map((p) => p.id);

      await api.callApi("updateRole", {
        params: { pk: roleId },
        body: {
          permission_ids: permissionIds,
        },
      });

      fetchRoles();
    } catch (error) {
      console.error("Failed to remove permission:", error);
    }
  };

  // 添加权限
  const handleAddPermissions = async (roleId, selectedPermissionIds) => {
    try {
      const role = roles.find((r) => r.id === roleId);
      if (!role) return;

      const existingPermissionIds = role.permissions.map((p) => p.id);
      const newPermissionIds = [...new Set([...existingPermissionIds, ...selectedPermissionIds])];

      await api.callApi("updateRole", {
        params: { pk: roleId },
        body: {
          permission_ids: newPermissionIds,
        },
      });

      fetchRoles();
      setShowPermissionSelector(false);
      setSelectedRole(null);
    } catch (error) {
      console.error("Failed to add permissions:", error);
    }
  };

  // 打开权限选择器
  const handleOpenPermissionSelector = (role) => {
    setSelectedRole(role);
    setShowPermissionSelector(true);
  };

  // 权限标签组件
  const PermissionTag = ({ permission, roleId }) => {
    const [showDelete, setShowDelete] = useState(false);

    return (
      <span
        className={rootClass.elem("permission-tag")}
        onMouseEnter={() => setShowDelete(true)}
        onMouseLeave={() => setShowDelete(false)}
      >
        {permission.name}
        {showDelete && (
          <span
            className={rootClass.elem("permission-delete")}
            onClick={(e) => {
              e.stopPropagation();
              handleRemovePermission(roleId, permission.id);
            }}
          >
            ×
          </span>
        )}
      </span>
    );
  };

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "角色",
      cell: ({ row }) => {
        const role = row.original;
        return (
          <div className={rootClass.elem("role-name")}>
            <Typography variant="body1">{role.name}</Typography>
          </div>
        );
      },
    },
    {
      accessorKey: "permissions",
      header: "权限范围",
      size: 600, // 设置列宽为600px
      minSize: 400, // 最小宽度400px
      cell: ({ row }) => {
        const role = row.original;
        const MAX_VISIBLE_PERMISSIONS = 5; // 最大显示权限数量
        const visiblePermissions = role.permissions?.slice(0, MAX_VISIBLE_PERMISSIONS) || [];
        const hiddenCount = role.permissions?.length > MAX_VISIBLE_PERMISSIONS 
          ? role.permissions.length - MAX_VISIBLE_PERMISSIONS 
          : 0;
        
        return (
          <div className={rootClass.elem("permissions-cell")}>
            <div className={rootClass.elem("permission-tags-wrapper")}>
              {role.permissions && role.permissions.length > 0 ? (
                <div className={rootClass.elem("permission-tags")}>
                  {visiblePermissions.map((permission) => (
                    <PermissionTag key={permission.id} permission={permission} roleId={role.id} />
                  ))}
                  {hiddenCount > 0 && (
                    <span className={rootClass.elem("permission-more")}>
                      +{hiddenCount}个
                    </span>
                  )}
                </div>
              ) : (
                <span className={rootClass.elem("no-permissions")}>暂无权限</span>
              )}
            </div>
            <Button
              size="small"
              variant="ghost"
              className={rootClass.elem("add-permission-btn")}
              onClick={() => handleOpenPermissionSelector(role)}
            >
              +
            </Button>
          </div>
        );
      },
    },
    {
      accessorKey: "role_type_display",
      header: "类型",
      cell: ({ row }) => {
        const role = row.original;
        return (
          <Badge variant={role.role_type === "system" ? "info" : "secondary"}>
            {role.role_type_display || "系统预设"}
          </Badge>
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
      {/* 移除 PagePath，面包屑已在顶部显示 */}

      <div className={rootClass.elem("content")}>
        <DataTable
          data={roles}
          columns={columns}
          isLoading={networkState === "loading"}
          emptyState={{
            title: "暂无角色",
            description: "系统中还没有角色数据",
          }}
        />
      </div>

      {showPermissionSelector && selectedRole && (
        <PermissionSelector
          role={selectedRole}
          allPermissions={permissions}
          onClose={() => {
            setShowPermissionSelector(false);
            setSelectedRole(null);
          }}
          onConfirm={(selectedIds) => {
            handleAddPermissions(selectedRole.id, selectedIds);
          }}
        />
      )}
    </div>
  );
};

RoleManagementPage.title = "角色管理";
RoleManagementPage.path = "/roles";
RoleManagementPage.exact = true;

