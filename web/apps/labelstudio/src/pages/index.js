import { ProjectsPage } from "./Projects/Projects";
import { HomePage } from "./Home/HomePage";
import { OrganizationPage } from "./Organization";
import { ModelsPage } from "./Organization/Models/ModelsPage";
import { TasksCenterPage } from "./TasksCenter/TasksCenter";
import { DataSourcesPage, FilePreview } from "./DataSources";
import { DataStandardsPage } from "./DataStandards";
import { DatasetsPage } from "./Datasets";
import { RoleManagementPage } from "./RoleManagement/RoleManagement";
import { UserManagementPage } from "./UserManagement/UserManagement";
import { FF_HOMEPAGE, isFF } from "../utils/feature-flags";
import { pages } from "@humansignal/app-common";

export const Pages = [
  // 任务中心作为首页，放在最前面
  TasksCenterPage,
  isFF(FF_HOMEPAGE) && HomePage,
  ProjectsPage,
  OrganizationPage,
  ModelsPage,
  RoleManagementPage,
  UserManagementPage,
  DataSourcesPage,
  DataStandardsPage,
  DatasetsPage,
  FilePreview,
  pages.AccountSettingsPage,
].filter(Boolean);
