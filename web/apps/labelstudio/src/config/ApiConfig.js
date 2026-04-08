export const API_CONFIG = {
  gateway: `${window.APP_SETTINGS.hostname}/api`,
  endpoints: {
    // Users
    users: "/users",
    createUser: "POST:/users",
    updateUser: "PATCH:/users/:pk",
    deleteUser: "DELETE:/users/:pk",
    resetUserPassword: "POST:/users/:pk/reset-password/",
    updateUserAvatar: "POST:/users/:pk/avatar",
    deleteUserAvatar: "DELETE:/users/:pk/avatar",
    me: "/current-user/whoami",
    changeCurrentUserPassword: "POST:/current-user/change-password/",
    hotkeys: "GET:/current-user/hotkeys/",
    updateHotkeys: "PATCH:/current-user/hotkeys/",

    // Organization
    memberships: "/organizations/:pk/memberships",
    userMemberships: "/organizations/:pk/memberships/:userPk",
    inviteLink: "/invite",
    resetInviteLink: "POST:/invite/reset-token",

    // Project
    projects: "/projects",
    project: "/projects/:pk",
    updateProject: "PATCH:/projects/:pk",
    createProject: "POST:/projects",
    deleteProject: "DELETE:/projects/:pk",
    projectResetCache: "POST:/projects/:pk/summary/reset",
    // Quality Report
    projectQualityReport: "/projects/:pk/quality-report",
    projectQualityReportCompliance: "PATCH:/projects/:pk/quality-report/compliance",
    projectQualityReportDetails: "PATCH:/projects/:pk/quality-report/details",
    projectQualityReportSubmit: "POST:/projects/:pk/quality-report/submit",
    projectQualityReportReview: "POST:/projects/:pk/quality-report/review",

    // Tasks Center
    "tasks-center": "/tasks-center",
    "tasks-center-system-templates-list": "GET:/tasks-center/system-templates",
    "tasks-center-system-templates-config-update": "PATCH:/tasks-center/system-templates/config",
    "tasks-center-system-templates-export": "GET:/tasks-center/system-templates/export",
    "tasks-center-system-templates-import": "POST:/tasks-center/system-templates/import",
    "tasks-center-annotators": "/tasks-center/annotators",
    "tasks-center-reviewers": "/tasks-center/reviewers",
    "tasks-center-quality-checkers": "/tasks-center/quality-checkers",
    "tasks-center-all-users-for-members": "/tasks-center/all-users-for-members",
    "tasks-center-recommend-members": "POST:/tasks-center/recommend-members",
    "tasks-center-config-create": "POST:/tasks-center/config",
    "tasks-center-config-update": "PATCH:/tasks-center/config/:pk",
    "tasks-center-config-retrieve": "/tasks-center/config/:pk/retrieve",
    "tasks-center-annotation-import-upload": "POST:/tasks-center/config/:pk/annotation-import/upload",
    "tasks-center-label-config-smart-generate-preview": "GET:/tasks-center/config/label-config-smart-generate/preview",
    "tasks-center-label-config-smart-generate": "POST:/tasks-center/config/label-config-smart-generate",
    "tasks-center-preannotation-prompt-generate": "POST:/tasks-center/config/:pk/preannotation-prompt/generate",
    "tasks-center-preannotation-prompt-retrieve": "GET:/tasks-center/config/:pk/preannotation-prompt",
    "tasks-center-preannotation-prompt-update": "PATCH:/tasks-center/config/:pk/preannotation-prompt",
    "tasks-center-start": "POST:/tasks-center/:pk/start",
    "tasks-center-reset": "POST:/tasks-center/:pk/reset",
    "tasks-center-clone": "POST:/tasks-center/:pk/clone",
    "tasks-center-delete": "DELETE:/tasks-center/:pk/delete",
    "tasks-center-submit": "POST:/tasks-center/:pk/submit",

    // Roles and Permissions
    roles: "/roles",
    updateRole: "PATCH:/roles/:pk",
    permissions: "/permissions",

    // Presigning
    presignUrlForTask: "/../tasks/:taskID/presign",
    presignUrlForProject: "/../projects/:projectId/presign",

    // Config and Import
    configTemplates: "/templates",
    templates: "/templates",
    datasets: "/datasets",
    validateConfig: "POST:/projects/:pk/validate",
    createSampleTask: "POST:/projects/:pk/sample-task",
    fileUploads: "/projects/:pk/file-uploads",
    deleteFileUploads: "DELETE:/projects/:pk/file-uploads",
    importFiles: "POST:/projects/:pk/import",
    reimportFiles: "POST:/projects/:pk/reimport",
    dataSummary: "/projects/:pk/summary",

    // DM
    deleteTabs: "DELETE:/dm/views/reset",

    // Storages
    listStorages: "/storages/:target?",
    storageTypes: "/storages/:target?/types",
    storageForms: "/storages/:target?/:type/form",
    createStorage: "POST:/storages/:target?/:type",
    deleteStorage: "DELETE:/storages/:target?/:type/:pk",
    updateStorage: "PATCH:/storages/:target?/:type/:pk",
    syncStorage: "POST:/storages/:target?/:type/:pk/sync",
    validateStorage: "POST:/storages/:target?/:type/validate",
    storageFiles: "POST:/storages/:target?/:type/files",

    // ML
    mlBackends: "GET:/ml",
    mlBackend: "GET:/ml/:pk",
    addMLBackend: "POST:/ml",
    updateMLBackend: "PATCH:/ml/:pk",
    deleteMLBackend: "DELETE:/ml/:pk",
    trainMLBackend: "POST:/ml/:pk/train",
    predictWithML: "POST:/ml/:pk/predict/test",
    projectModelVersions: "/projects/:pk/model-versions",
    deletePredictions: "DELETE:/projects/:pk/model-versions",
    modelVersions: "/ml/:pk/versions",
    mlInteractive: "POST:/ml/:pk/interactive-annotating",

    // Model Services
    "model-services": "GET:/model-services",
    "model-services-create": "POST:/model-services",
    "model-services-detail": "GET:/model-services/:pk",
    "model-services-update": "PATCH:/model-services/:pk",
    "model-services-delete": "DELETE:/model-services/:pk",
    "model-services-start": "POST:/model-services/:pk/start",
    "model-services-stop": "POST:/model-services/:pk/stop",
    "model-services-running": "GET:/model-services/running",
    "model-services-test-connection": "POST:/model-services/test-connection",
    "model-services-discover": "GET:/model-services/discover",

    // Export
    export: "/projects/:pk/export",
    previousExports: "/projects/:pk/export/files",
    exportFormats: "/projects/:pk/export/formats",

    // Version
    version: "/version",

    // Webhook
    webhooks: "/webhooks",
    webhook: "/webhooks/:pk",
    updateWebhook: "PATCH:/webhooks/:pk",
    createWebhook: "POST:/webhooks",
    deleteWebhook: "DELETE:/webhooks/:pk",
    webhooksInfo: "/webhooks/info",

    // Product tours
    getProductTour: "GET:/current-user/product-tour",
    updateProductTour: "PATCH:/current-user/product-tour",

    // Tokens
    accessTokenList: "GET:/token",
    accessTokenGetRefreshToken: "POST:/token",
    accessTokenRevoke: "POST:/token/blacklist",

    accessTokenSettings: "GET:/jwt/settings",
    accessTokenUpdateSettings: "POST:/jwt/settings",

    // FSM
    fsmStateHistory: "GET:/fsm/entities/:entityType/:entityId/history",

    // Data Sources
    dataSourcesList: "/data-sources/sources",
    dataSource: "/data-sources/sources/:id",
    dataSourceCreate: "POST:/data-sources/sources",
    dataSourceUpdate: "PATCH:/data-sources/sources/:id",
    dataSourceDelete: "DELETE:/data-sources/sources/:id",
    dataSourceTestConnection: "POST:/data-sources/sources/:id/test_connection",
    dataSourceEnable: "POST:/data-sources/sources/:id/enable",
    dataSourceDisable: "POST:/data-sources/sources/:id/disable",
    dataSourcePreviewFiles: "GET:/data-sources/sources/:id/preview_files",
    dataSourcePreviewFilesWithConfig: "POST:/data-sources/sources/:id/preview_files",
    dataSourceListFiles: "GET:/data-sources/sources/:id/list_files",
    dataSourceBatchTest: "POST:/data-sources/sources/batch_test_connection",
    dataSourceBatchDelete: "DELETE:/data-sources/sources/batch_delete",
    dataSourceUpload: "POST:/data-sources/sources/:id/upload",
    dataSourceTempUpload: "POST:/data-sources/sources/temp/upload",
    dataSourceFilePreview: "GET:/data-sources/files/preview",
    dataSourcePointCloudMeta: "GET:/data-sources/files/point-cloud-meta",
    dataSourceScenarioList: "GET:/data-sources/sources/scenario-list",
    dataSourceGovernancePreview: "POST:/data-sources/sources/governance-preview",
    businessScenariosList: "GET:/data-sources/business-scenarios",
    businessScenarioCreate: "POST:/data-sources/business-scenarios",
    businessScenarioUpdate: "PATCH:/data-sources/business-scenarios/:id",
    businessScenarioDelete: "DELETE:/data-sources/business-scenarios/:id",
    businessScenarioCascadeDelete: "POST:/data-sources/business-scenarios/:id/cascade-delete",
    businessScenarioLockStatus: "GET:/data-sources/business-scenarios/lock-status",
    businessScenarioAcquireLock: "POST:/data-sources/business-scenarios/acquire-lock",
    businessScenarioHeartbeatLock: "POST:/data-sources/business-scenarios/heartbeat-lock",
    businessScenarioReleaseLock: "POST:/data-sources/business-scenarios/release-lock",
    localStorageBrowse: "GET:/data-sources/local-storage/browse",
    localStoragePreview: "GET:/data-sources/local-storage/preview",

    // Data Standards
    dataStandardsList: "/data-standards/standards",
    dataStandard: "/data-standards/standards/:id",
    dataStandardCreate: "POST:/data-standards/standards",
    dataStandardUpdate: "PATCH:/data-standards/standards/:id",
    dataStandardDelete: "DELETE:/data-standards/standards/:id",
    dataStandardSaveDraft: "POST:/data-standards/standards/:id/save_draft",
    dataStandardRelatedDatasets: "GET:/data-standards/standards/:id/related_datasets",
    // Standard Series
    standardSeriesList: "/data-standards/:standardId/series",
    standardSeries: "/data-standards/series/:id",
    standardSeriesCreate: "POST:/data-standards/series",
    standardSeriesUpdate: "PATCH:/data-standards/series/:id",
    standardSeriesDelete: "DELETE:/data-standards/series/:id",
    // Standard Items
    standardItemsList: "/data-standards/items",
    standardItem: "/data-standards/items/:id",
    standardItemCreate: "POST:/data-standards/items",
    standardItemUpdate: "PATCH:/data-standards/items/:id",
    standardItemDelete: "DELETE:/data-standards/items/:id",
    standardItemsBatchDelete: "DELETE:/data-standards/items/batch",
    // Datasets
    datasetsList: "/datasets",
    dataset: "/datasets/:id",
    datasetCreate: "POST:/datasets",
    datasetUpdate: "PATCH:/datasets/:id",
    datasetDelete: "DELETE:/datasets/:id",
    datasetsBatchDelete: "DELETE:/datasets/batch",
    datasetsImportableTasks: "GET:/datasets/importable_tasks",
    datasetsImportFromTask: "POST:/datasets/import_from_task",
    datasetsConfigureFromTask: "POST:/datasets/configure_from_task",
    datasetsOfflineImportFormats: "GET:/datasets/offline_import_formats",
    datasetsImportFromOffline: "POST:/datasets/import_from_offline",
    datasetsConfigureFromOffline: "POST:/datasets/configure_from_offline",
    datasetsPreviewFromDataPlatform: "POST:/datasets/preview_from_data_platform",
    datasetsImportFromDataPlatform: "POST:/datasets/import_from_data_platform",
    datasetsConfigureFromDataPlatform: "POST:/datasets/configure_from_data_platform",
    datasetsExportDataset: "GET:/datasets/export-dataset",
    datasetExportFormats: "GET:/datasets/:id/export-formats",
    datasetExportTraining: "GET:/datasets/:id/export-training",
    // Tasks
    tasksList: "/tasks",
  },
  alwaysExpectJSON: false,
};
