import { Menubar } from "../components/Menubar/Menubar";
import { ProjectRoutes } from "../routes/ProjectRoutes";
import { useOrgValidation } from "../hooks/useOrgValidation";

export const RootPage = ({ content }) => {
  useOrgValidation();
  // 菜单默认固定并打开
  const pinned = localStorage.getItem("sidebar-pinned") !== "false"; // 默认true
  const opened = localStorage.getItem("sidebar-opened") !== "false"; // 默认true

  if (process.env.NODE_ENV === "development") {
    console.log("[RootPage] Rendering with content:", content);
  }

  return (
    <Menubar
      enabled={true}
      defaultOpened={opened}
      defaultPinned={pinned}
      onSidebarToggle={(visible) => localStorage.setItem("sidebar-opened", String(visible))}
      onSidebarPin={(pinned) => localStorage.setItem("sidebar-pinned", String(pinned))}
    >
      <ProjectRoutes content={content} />
    </Menubar>
  );
};
