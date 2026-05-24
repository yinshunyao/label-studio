import React from "react";
import { Spinner } from "../../../components";
import { useAPI } from "../../../providers/ApiProvider";
import { cn } from "../../../utils/bem";
import "./Config.scss";
import { IconInfo } from "@humansignal/icons";

const listClass = cn("templates-list");

/** 与接口返回的 group 键一致；浏览模板侧栏不展示这些分类 */
const HIDDEN_BROWSE_TEMPLATE_GROUPS = new Set(["Community Contributions", "Custom Template"]);

const Arrow = () => (
  <svg width="8" height="12" viewBox="0 0 8 12" fill="none" xmlns="http://www.w3.org/2000/svg">
    <title>箭头图标</title>
    <path opacity="0.9" d="M2 10L6 6L2 2" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
  </svg>
);

const TemplatesInGroup = ({ templates, group, onSelectRecipe, onDeleteRecipe, onCloneRecipe }) => {
  const picked = templates
    .filter((recipe) => recipe.group === group)
    // templates without `order` go to the end of the list
    .sort((a, b) => (a.order ?? Number.POSITIVE_INFINITY) - (b.order ?? Number.POSITIVE_INFINITY));

  return (
    <ul>
      {picked.map((recipe) => (
        <li
          key={recipe.title ?? recipe.name ?? recipe.id ?? recipe.template_id ?? recipe.slug ?? recipe.path}
          onClick={() => onSelectRecipe(recipe)}
          className={listClass.elem("template").mod({
            deletable: Boolean(onDeleteRecipe),
            clonable: Boolean(onCloneRecipe),
          })}
        >
          <img src={recipe.image} alt={""} />
          <div className="flex w-full relative">
            <h3 className="flex flex-1 justify-center text-center">{recipe.title ?? recipe.name}</h3>
            {onCloneRecipe ? (
              <button
                type="button"
                className={listClass.elem("template-clone").toClassName()}
                title="克隆模板"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloneRecipe(recipe);
                }}
              >
                克隆
              </button>
            ) : null}
            {onDeleteRecipe ? (
              <button
                type="button"
                className={listClass.elem("template-delete").toClassName()}
                title="删除模板"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteRecipe(recipe);
                }}
              >
                删除
              </button>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
};

export const TemplatesList = ({
  selectedGroup,
  selectedRecipe,
  onSelectGroup,
  onSelectRecipe,
  onDeleteRecipe,
  onCloneRecipe,
  templates: externalTemplates,
  groups: externalGroups,
  groupsLabels: externalGroupsLabels,
  hideFooter = false,
}) => {
  const [groups, setGroups] = React.useState(externalGroups ?? []);
  const [groupsLabels, setGroupsLabels] = React.useState(externalGroupsLabels ?? []);
  const [templates, setTemplates] = React.useState(externalTemplates);
  const api = useAPI();

  React.useEffect(() => {
    if (externalTemplates || externalGroups || externalGroupsLabels) return;
    const fetchData = async () => {
      const res = await api.callApi("configTemplates");

      if (!res) return;
      const { templates, groups, groups_labels } = res;

      setTemplates(templates);
      setGroups(groups || []);
      setGroupsLabels(groups_labels || []);
    };
    fetchData();
  }, [api, externalTemplates, externalGroups, externalGroupsLabels]);

  const { visibleGroups, visibleLabels } = React.useMemo(() => {
    const g = groups || [];
    const labels = groupsLabels || [];
    const pairs = g
      .map((group, index) => ({ group, label: labels[index] ?? group }))
      .filter(({ group }) => !HIDDEN_BROWSE_TEMPLATE_GROUPS.has(group));
    return {
      visibleGroups: pairs.map((p) => p.group),
      visibleLabels: pairs.map((p) => p.label),
    };
  }, [groups, groupsLabels]);

  const activeGroup =
    selectedGroup && visibleGroups.includes(selectedGroup) ? selectedGroup : visibleGroups[0];

  return (
    <div className={listClass}>
      <aside className={listClass.elem("sidebar")}>
        <ul>
          {visibleGroups.map((group, index) => (
            <li
              key={group}
              onClick={() => onSelectGroup(group)}
              className={listClass.elem("group").mod({
                active: activeGroup === group,
                selected: selectedRecipe?.group === group,
              })}
            >
              {visibleLabels[index]}
              <Arrow />
            </li>
          ))}
        </ul>
      </aside>
      <main>
        {!templates && <Spinner style={{ width: "100%", height: 200 }} />}
        <TemplatesInGroup
          templates={templates || []}
          group={activeGroup}
          onSelectRecipe={onSelectRecipe}
          onDeleteRecipe={onDeleteRecipe}
          onCloneRecipe={onCloneRecipe}
        />
      </main>
      {!hideFooter && (
        <footer className="flex items-center justify-center gap-1">
          <IconInfo className={listClass.elem("info-icon")} width="20" height="20" />
          <span>
            查看文档以{" "}
            <a href="https://labelstud.io/guide" target="_blank" rel="noreferrer">
              贡献模板
            </a>
            。
          </span>
        </footer>
      )}
    </div>
  );
};
