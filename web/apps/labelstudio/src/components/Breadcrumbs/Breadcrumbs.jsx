import React, { useEffect, useState, useMemo } from "react";
import { NavLink } from "react-router-dom";
import { useConfig } from "../../providers/ConfigProvider";
import { useBreadcrumbs, useFindRouteComponent } from "../../providers/RoutesProvider";
import { cn } from "../../utils/bem";
import { absoluteURL } from "../../utils/helpers";
import { Dropdown } from "@humansignal/ui";
import { Menu } from "../Menu/Menu";
import "./Breadcrumbs.scss";

// 菜单配置 - 与 Menubar 一致；侧栏一级直达项「数据源管理」「标注成果数据集管理」需带 path 供标题解析
const getMenuConfig = () => [
  {
    title: "模板管理",
    children: [
      { title: "标注模板管理", path: "/annotation-templates" },
      { title: "模型模板管理", path: "/model-templates" },
    ],
  },
  {
    title: "任务管理",
    children: [
      { title: "模型服务管理", path: "/model-services" },
      { title: "任务中心", path: "/tasks-center" },
    ],
  },
  {
    title: "数据源管理",
    path: "/data-sources",
    children: [
      { title: "数据源管理", path: "/data-sources" },
      { title: "业务场景管理", path: "/business-scenarios" },
    ],
  },
  {
    title: "标注成果数据集管理",
    path: "/hq-dataset",
    children: [
      { title: "数据集库", path: "/hq-dataset" },
      // 临时隐藏“数据使用申请管理”菜单
      // { title: "数据使用申请管理", path: "/data-usage-requests" },
    ],
  },
  {
    title: "系统设置",
    children: [
      { title: "角色管理", path: "/roles" },
      { title: "用户管理", path: "/user-management" },
    ],
  },
];

// 根据菜单标题查找对应的路径
const findMenuPath = (menuTitle) => {
  const MENU_CONFIG = getMenuConfig();
  for (const group of MENU_CONFIG) {
    if (group.title === menuTitle) {
      return group.path ?? null;
    }
    for (const child of group.children) {
      if (child.title === menuTitle) {
        return child.path;
      }
    }
  }
  return null;
};

// 解析面包屑标题，将">"分隔的部分作为可点击项，"|"分隔的部分作为不可点击项
const parseBreadcrumbTitle = (title) => {
  if (!title || typeof title !== "string") {
    return { clickableItems: [], nonClickableText: null };
  }

  // 检查是否有"|"分隔符
  const pipeIndex = title.indexOf(" | ");
  let clickablePart = title;
  let nonClickablePart = null;

  if (pipeIndex !== -1) {
    clickablePart = title.substring(0, pipeIndex).trim();
    nonClickablePart = title.substring(pipeIndex + 3).trim();
  }

  // 解析可点击部分，用">"分隔
  const clickableItems = clickablePart
    .split(" > ")
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .map((item) => ({
      title: item,
      path: findMenuPath(item),
    }));

  return {
    clickableItems,
    nonClickableText: nonClickablePart,
  };
};

export const Breadcrumbs = () => {
  const config = useConfig();
  const reactBreadcrumbs = useBreadcrumbs();
  const findComponent = useFindRouteComponent();
  const [breadcrumbs, setBreadcrumbs] = useState(reactBreadcrumbs);

  useEffect(() => {
    if (reactBreadcrumbs.length) {
      setBreadcrumbs(reactBreadcrumbs);
    } else if (config.breadcrumbs) {
      setBreadcrumbs(config.breadcrumbs);
    }
  }, [reactBreadcrumbs, config]);

  // 解析最后一个面包屑项（通常包含完整的菜单路径）
  const parsedBreadcrumb = useMemo(() => {
    if (breadcrumbs.length === 0) return null;
    const lastItem = breadcrumbs[breadcrumbs.length - 1];
    return parseBreadcrumbTitle(lastItem.title);
  }, [breadcrumbs]);

  // 如果最后一个面包屑项包含">"或"|"，则使用新的渲染方式
  const shouldUseNewFormat = useMemo(() => {
    if (breadcrumbs.length === 0) return false;
    const lastItem = breadcrumbs[breadcrumbs.length - 1];
    return lastItem.title && (lastItem.title.includes(" > ") || lastItem.title.includes(" | "));
  }, [breadcrumbs]);

  // 渲染新的面包屑格式
  const renderNewFormat = () => {
    if (!parsedBreadcrumb) return null;

    const { clickableItems, nonClickableText } = parsedBreadcrumb;

    return (
      <ul className={cn("breadcrumbs").elem("list").toClassName()}>
        {clickableItems.map((item, index) => {
          const isLastClickable = index === clickableItems.length - 1 && !nonClickableText;
          const href = item.path;
          const isInternal = href ? findComponent(href) !== null : false;
          const isNotLast = index < clickableItems.length - 1;
          // 如果最后一项没有功能项标题，且有路径，也可以点击
          const canClick = href && (isNotLast || !nonClickableText);

          return (
            <React.Fragment key={`clickable-${index}-${item.title}`}>
              <li className={cn("breadcrumbs").elem("item").mod({ last: isLastClickable }).toClassName()}>
                {canClick && isInternal ? (
                  <NavLink to={href} className={cn("breadcrumbs").elem("link").toClassName()}>
                    {item.title}
                  </NavLink>
                ) : canClick ? (
                  <a href={absoluteURL(href)} className={cn("breadcrumbs").elem("link").toClassName()}>
                    {item.title}
                  </a>
                ) : (
                  <span className={cn("breadcrumbs").elem("link").toClassName()}>{item.title}</span>
                )}
              </li>
              {isNotLast && (
                <li className={cn("breadcrumbs").elem("item").elem("separator").toClassName()}>
                  <span className={cn("breadcrumbs").elem("separator").toClassName()}> &gt; </span>
                </li>
              )}
            </React.Fragment>
          );
        })}
        {nonClickableText && (
          <>
            <li className={cn("breadcrumbs").elem("item").elem("separator").toClassName()}>
              <span className={cn("breadcrumbs").elem("separator").toClassName()}> | </span>
            </li>
            <li className={cn("breadcrumbs").elem("item").mod({ last: true, nonClickable: true }).toClassName()}>
              <span className={cn("breadcrumbs").elem("nonClickable").toClassName()}>{nonClickableText}</span>
            </li>
          </>
        )}
      </ul>
    );
  };

  // 渲染旧的面包屑格式（向后兼容）
  const renderOldFormat = () => {
    return (
      <ul className={cn("breadcrumbs").elem("list").toClassName()}>
        {breadcrumbs.map((item, index, list) => {
          const isLastItem = index === list.length - 1;
          const key = `item-${index}-${item.title}`;
          const href = item.href ?? item.path;
          const isInternal = findComponent(href) !== null;

          const title = (
            <span
              className={cn("breadcrumbs")
                .elem("label")
                .mod({ faded: index === item.length - 1 })
                .toClassName()}
            >
              {item.title}
            </span>
          );

          const dropdownSubmenu = item.submenu ? (
            <Dropdown>
              <Menu>
                {item.submenu.map((sub, index) => {
                  return (
                    <Menu.Item
                      key={`${index}-${item.title}`}
                      label={sub.title}
                      icon={sub.icon}
                      href={sub.href ?? sub.path}
                      active={sub.active}
                    />
                  );
                })}
              </Menu>
            </Dropdown>
          ) : null;

          return item.onClick ? (
            <li key={key} className={cn("breadcrumbs").elem("item").mod({ last: isLastItem }).toClassName()}>
              <span onClick={item.onClick}>{title}</span>
            </li>
          ) : dropdownSubmenu ? (
            <Dropdown.Trigger
              key={key}
              component="li"
              className={cn("breadcrumbs").elem("item").mod({ last: isLastItem }).toClassName()}
              content={dropdownSubmenu}
            >
              <span>{title}</span>
            </Dropdown.Trigger>
          ) : href && !isLastItem ? (
            <li key={key} className={cn("breadcrumbs").elem("item").mod({ last: isLastItem }).toClassName()}>
              {isInternal ? (
                <NavLink to={href} data-external={true}>
                  {title}
                </NavLink>
              ) : (
                <a href={absoluteURL(href)}>{title}</a>
              )}
            </li>
          ) : (
            <li key={key} className={cn("breadcrumbs").elem("item").mod({ last: isLastItem }).toClassName()}>
              {title}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className={cn("breadcrumbs").toClassName()}>{shouldUseNewFormat ? renderNewFormat() : renderOldFormat()}</div>
  );
};
