import { useState, useEffect } from "react";
import { IconChevronRight } from "@humansignal/icons";
import { cn } from "../../utils/bem";
import "./Menu.scss";

/**
 * 两级菜单组件
 * 支持一级菜单展开/收缩和二级菜单
 */
export const MenuGroupItem = ({
  title,
  children,
  icon,
  defaultExpanded = false,
  expanded: controlledExpanded,
  onToggle,
}) => {
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const rootClass = cn("menu-group-item");

  // 如果提供了外部控制的 expanded，使用外部状态；否则使用内部状态
  const expanded = controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  // 当 defaultExpanded 变化时，更新内部状态
  useEffect(() => {
    if (controlledExpanded === undefined) {
      setInternalExpanded(defaultExpanded);
    }
  }, [defaultExpanded, controlledExpanded]);

  const toggleExpanded = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onToggle) {
      onToggle(!expanded);
    } else {
      setInternalExpanded(!expanded);
    }
  };

  return (
    <li className={rootClass.toClassName()}>
      <div className={rootClass.elem("header").mod({ expanded }).toClassName()} onClick={toggleExpanded}>
        {icon && <span className={rootClass.elem("icon").toClassName()}>{icon}</span>}
        <span className={rootClass.elem("title").toClassName()}>{title}</span>
        <span className={rootClass.elem("arrow").mod({ expanded }).toClassName()}>
          <IconChevronRight />
        </span>
      </div>
      {expanded && <ul className={rootClass.elem("submenu").toClassName()}>{children}</ul>}
    </li>
  );
};
