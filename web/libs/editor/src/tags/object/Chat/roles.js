const USER_ROLES = new Set(["user", "human", "customer", "annotator", "用户"]);

export const isUserRole = (role) => USER_ROLES.has(String(role ?? "").trim().toLowerCase());
