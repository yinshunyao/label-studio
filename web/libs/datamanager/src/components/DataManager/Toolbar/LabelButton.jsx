import { inject } from "mobx-react";
import { Button, ButtonGroup } from "@humansignal/ui";
import { Interface } from "../../Common/Interface";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconChevronDown } from "@humansignal/icons";
import { Dropdown } from "@humansignal/ui";
import { Menu } from "../../Common/Menu/Menu";

const injector = inject(({ store }) => {
  const { dataStore, currentView } = store;
  const totalTasks = store.project?.task_count ?? store.project?.task_number ?? 0;
  const foundTasks = dataStore?.total ?? 0;

  return {
    store,
    canLabel: totalTasks > 0 || foundTasks > 0,
    target: currentView?.target ?? "tasks",
    selectedCount: currentView?.selectedCount,
    allSelected: currentView?.allSelected,
  };
});

export const LabelButton = injector(({ store, canLabel, size, target, selectedCount }) => {
  const disabled = target === "annotations";
  const triggerRef = useRef();
  const [isOpen, setIsOpen] = useState(false);

  // 检查是否是质检模式、查看模式
  const urlParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const isQualityCheckMode = urlParams.get("quality_check") === "1";
  const isViewMode = urlParams.get("view") === "1";
  const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
  const isQualityInspector = userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";
  const showQualityCheckText = isQualityCheckMode || isQualityInspector;

  const handleClickOutside = useCallback((e) => {
    const el = triggerRef.current;

    if (el && !el.contains(e.target)) {
      setIsOpen(false);
    }
  }, []);

  useEffect(() => {
    document.addEventListener("click", handleClickOutside, { capture: true });

    return () => {
      document.removeEventListener("click", handleClickOutside, {
        capture: true,
      });
    };
  }, []);

  const onLabelAll = () => {
    localStorage.setItem("dm:labelstream:mode", "all");
    store.startLabelStream();
  };

  const onLabelVisible = () => {
    localStorage.setItem("dm:labelstream:mode", "filtered");
    store.startLabelStream();
  };

  const triggerStyle = {
    width: 24,
    padding: 0,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: isOpen ? 0 : undefined,
    boxShadow: "none",
  };

  const primaryStyle = {
    width: 160,
    padding: 0,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomLeftRadius: isOpen ? 0 : undefined,
  };

  const secondStyle = {
    width: triggerStyle.width + primaryStyle.width,
    padding: 0,
    display: isOpen ? "flex" : "none",
    position: "absolute",
    zIndex: 10,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  };

  selectedCount;

  // 查看模式(view=1)：不展示「标注所有任务」「标注显示的任务」，查看用户不可操作
  if (isViewMode) return null;

  // 标注模式：隐藏「标注显示的任务」，暂时不需要该操作（设计文档 二、标注模式页面设计 第 5 点）
  // 质检模式：隐藏「质检显示的任务」，仅保留「质检所有任务」按钮（设计文档 二、质检模式页面设计 第 6 点）
  const hideLabelVisibleOption = true;

  return canLabel ? (
    <Interface name="labelButton">
      <div>
        <ButtonGroup>
          <Button
            size={size ?? "small"}
            variant="primary"
            look="outlined"
            disabled={disabled}
            style={hideLabelVisibleOption ? { ...primaryStyle, borderTopRightRadius: 4, borderBottomRightRadius: 4 } : primaryStyle}
            onClick={onLabelAll}
          >
            {selectedCount
              ? showQualityCheckText
                ? `质检 ${selectedCount} 个任务`
                : `标注 ${selectedCount} 个任务`
              : showQualityCheckText
                ? "质检所有任务"
                : "标注所有任务"}
          </Button>
          {!hideLabelVisibleOption && (
            <Dropdown.Trigger
              align="bottom-right"
              content={
                <Menu size="compact">
                  <Menu.Item onClick={onLabelVisible}>标注显示的任务</Menu.Item>
                </Menu>
              }
            >
              <Button size={size} look="outlined" variant="primary" aria-label={"切换打开"}>
                <IconChevronDown />
              </Button>
            </Dropdown.Trigger>
          )}
        </ButtonGroup>
      </div>
    </Interface>
  ) : null;
});
