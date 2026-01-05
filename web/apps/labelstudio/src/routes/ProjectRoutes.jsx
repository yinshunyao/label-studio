import { useRoutesMap } from "../providers/RoutesProvider";
import { resolveRoutes } from "../utils/routeHelpers";
import { RouteWithStaticFallback } from "./RouteWithStaticFallback";

export const ProjectRoutes = ({ content }) => {
  const routes = useRoutesMap();
  const resolvedRoutes = resolveRoutes(routes, { content });

  // 调试信息
  if (process.env.NODE_ENV === "development") {
    console.log("[ProjectRoutes] routes:", routes);
    console.log("[ProjectRoutes] resolvedRoutes:", resolvedRoutes);
    console.log("[ProjectRoutes] routes length:", routes?.length);
  }

  if (!routes || routes.length === 0) {
    console.warn("[ProjectRoutes] No routes found!");
    return <div>Loading routes...</div>;
  }

  if (!resolvedRoutes || (Array.isArray(resolvedRoutes) && resolvedRoutes.length === 0)) {
    console.warn("[ProjectRoutes] No resolved routes!");
    return <div>No routes to display</div>;
  }

  return resolvedRoutes ? <RouteWithStaticFallback path="/" children={resolvedRoutes} /> : null;
};
