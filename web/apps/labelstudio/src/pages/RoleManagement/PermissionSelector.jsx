import React, { useState, useEffect } from "react";
import { Button, Checkbox, Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import "./RoleManagement.scss";

const rootClass = cn("permission-selector");

export const PermissionSelector = ({ role, allPermissions, onClose, onConfirm }) => {
  const [selectedIds, setSelectedIds] = useState(new Set());

  useEffect(() => {
    // 初始化：清空已选中的权限
    setSelectedIds(new Set());
  }, [role]);

  const handleTogglePermission = (permissionId) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(permissionId)) {
      newSelected.delete(permissionId);
    } else {
      newSelected.add(permissionId);
    }
    setSelectedIds(newSelected);
  };

  const handleConfirm = () => {
    onConfirm(Array.from(selectedIds));
  };

  // 过滤出角色还没有的权限
  const existingPermissionIds = new Set(role.permissions?.map((p) => p.id) || []);
  const availablePermissions = allPermissions.filter((p) => !existingPermissionIds.has(p.id));

  return (
    <div className={rootClass.elem("overlay")} onClick={onClose}>
      <div className={rootClass.elem("modal")} onClick={(e) => e.stopPropagation()}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">选择权限 - {role.name}</Typography>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>

        <div className={rootClass.elem("content")}>
          {availablePermissions.length === 0 ? (
            <div className={rootClass.elem("empty")}>没有可添加的权限</div>
          ) : (
            <div className={rootClass.elem("permission-list")}>
              {availablePermissions.map((permission) => (
                <div key={permission.id} className={rootClass.elem("permission-item")}>
                  <Checkbox
                    checked={selectedIds.has(permission.id)}
                    onChange={() => handleTogglePermission(permission.id)}
                  />
                  <div className={rootClass.elem("permission-info")}>
                    <Typography variant="body1">{permission.name}</Typography>
                    {permission.description && (
                      <Typography variant="body2" className={rootClass.elem("description")}>
                        {permission.description}
                      </Typography>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={rootClass.elem("footer")}>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            disabled={selectedIds.size === 0}
          >
            确认 ({selectedIds.size})
          </Button>
        </div>
      </div>
    </div>
  );
};

