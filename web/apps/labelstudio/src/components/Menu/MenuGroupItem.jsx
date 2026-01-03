import { useState } from "react";
import { cn } from "../../utils/bem";
import "./Menu.scss";

/**
 * 两级菜单组件
 * 支持一级菜单展开/收缩和二级菜单
 */
export const MenuGroupItem = ({ title, children, icon, defaultExpanded = false }) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const rootClass = cn("menu-group-item");

  const toggleExpanded = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setExpanded(!expanded);
  };

  return (
    <li className={rootClass.toClassName()}>
      <div
        className={rootClass.elem("header").mod({ expanded }).toClassName()}
        onClick={toggleExpanded}
      >
        {icon && <span className={rootClass.elem("icon").toClassName()}>{icon}</span>}
        <span className={rootClass.elem("title").toClassName()}>{title}</span>
        <span className={rootClass.elem("arrow").mod({ expanded }).toClassName()}>
          ▼
        </span>
      </div>
      {expanded && (
        <ul className={rootClass.elem("submenu").toClassName()}>
          {children}
        </ul>
      )}
    </li>
  );
};

