import { useRoutesMap } from "../providers/RoutesProvider";
import { resolveRoutes } from "../utils/routeHelpers";
import { RouteWithStaticFallback } from "./RouteWithStaticFallback";

export const ProjectRoutes = ({ content }) => {
  const routes = useRoutesMap();
  const resolvedRoutes = resolveRoutes(routes, { content });

  // 调试信息（生产环境也输出，方便排查问题）
  console.log("[ProjectRoutes] routes:", routes);
  console.log("[ProjectRoutes] routes length:", routes?.length);
  console.log("[ProjectRoutes] resolvedRoutes:", resolvedRoutes);
  console.log("[ProjectRoutes] resolvedRoutes type:", typeof resolvedRoutes);
  console.log("[ProjectRoutes] resolvedRoutes is array:", Array.isArray(resolvedRoutes));

  if (!routes || routes.length === 0) {
    console.error("[ProjectRoutes] No routes found! This may cause blank page.");
    return (
      <div style={{ padding: "20px", textAlign: "center" }}>
        <h2>Loading routes...</h2>
        <p>If this message persists, check console for errors.</p>
      </div>
    );
  }

  if (!resolvedRoutes || (Array.isArray(resolvedRoutes) && resolvedRoutes.length === 0)) {
    console.error("[ProjectRoutes] No resolved routes! This may cause blank page.");
    return (
      <div style={{ padding: "20px", textAlign: "center" }}>
        <h2>No routes to display</h2>
        <p>Routes: {JSON.stringify(routes, null, 2)}</p>
      </div>
    );
  }

  if (!resolvedRoutes) {
    console.error("[ProjectRoutes] resolvedRoutes is null/undefined!");
    return (
      <div style={{ padding: "20px", textAlign: "center" }}>
        <h2>Routes resolution failed</h2>
      </div>
    );
  }

  return <RouteWithStaticFallback path="/" children={resolvedRoutes} />;
};
