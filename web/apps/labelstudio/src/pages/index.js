import { ProjectsPage } from "./Projects/Projects";
import { HomePage } from "./Home/HomePage";
import { OrganizationPage } from "./Organization";
import { ModelsPage } from "./Organization/Models/ModelsPage";
import { TasksCenterPage } from "./TasksCenter/TasksCenter";
import { TaskStatsPage } from "./TasksCenter/TaskStatsPage";
import { DataSourcesPage, FilePreview } from "./DataSources";
import { BusinessScenariosPage } from "./BusinessScenarios";
import { DataStandardsPage } from "./DataStandards";
import { DatasetsPage, DatasetsCompatPage } from "./Datasets";
import { AnnotationTemplateManagementPage } from "./AnnotationTemplateManagement";
import { RoleManagementPage } from "./RoleManagement/RoleManagement";
import { UserManagementPage } from "./UserManagement/UserManagement";
import { ModelServicesPage } from "./ModelServices/ModelServices";
import { ModelTemplateManagementPage } from "./ModelTemplateManagement";
import { DataUsageRequestsPage } from "./DataUsageRequests";
import { FF_HOMEPAGE, isFF } from "../utils/feature-flags";
import { pages } from "@humansignal/app-common";

export const getPages = () =>
  [
    // 任务中心作为首页，必须放在最前面（`/` 取 routesMap[0]）
    TasksCenterPage,
    TaskStatsPage,
    AnnotationTemplateManagementPage,
    ModelTemplateManagementPage,
    isFF(FF_HOMEPAGE) && HomePage,
    ProjectsPage,
    OrganizationPage,
    ModelsPage,
    RoleManagementPage,
    UserManagementPage,
    ModelServicesPage,
    DataSourcesPage,
    BusinessScenariosPage,
    DataStandardsPage,
    DatasetsPage,
    DatasetsCompatPage,
    DataUsageRequestsPage,
    FilePreview,
    pages.AccountSettingsPage,
  ].filter(Boolean);

export const Pages = getPages();
