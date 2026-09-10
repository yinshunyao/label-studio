import { useState, useEffect, useMemo } from "react";
import { useHistory } from "react-router";
import { useFixedLocation } from "../../providers/RoutesProvider";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import {
  IconBell,
  IconHelp,
  IconPersonInCircle,
  IconDoor,
  IconSearch,
  IconTerminal,
  IconFolder,
  IconPeople,
} from "@humansignal/icons";
import { DropdownTrigger } from "@humansignal/ui";
import { Menu } from "../Menu/Menu";
import { pages } from "@humansignal/app-common";
import { getDingoLogoutHref, navigateLogout } from "../../utils/dingoUrl";
import { getUserMenuPermissions } from "../../utils/rolePermissions";
import { getProductMarkUrl, getProductName, showProductMark } from "../../utils/productIdentity";
import "./Titlebar.scss";

// 鑿滃崟閰嶇疆 - 涓?Menubar 淇濇寔涓€鑷达紱楂樿川閲忔暟鎹泦浠呭绠＄悊鍛樺拰瓒呯骇绠＄悊鍛樺彲瑙?const getMenuConfig = () => [
  {
    title: "浠诲姟绠＄悊",
    icon: IconTerminal,
    children: [{ title: "浠诲姟涓績", path: "/tasks-center", page: "TasksCenterPage" }],
  },
  {
    title: "鏁版嵁璧勪骇",
    icon: IconFolder,
    children: [
      { title: "涓氬姟鍦烘櫙绠＄悊", path: "/business-scenarios", page: "BusinessScenariosPage" },
      { title: "鏁版嵁婧愮鐞?, path: "/data-sources", page: "DataSourcesPage" },
      // 鏁版嵁闆嗙鐞嗚彍鍗曢殣钘?      // { title: "鏁版嵁闆嗙鐞?, path: "/datasets", page: "DatasetsPage" },
    ],
  },
  {
    title: "楂樿川閲忔暟鎹泦",
    icon: IconFolder,
    children: [
      { title: "鏁版嵁闆嗗簱", path: "/hq-dataset", page: "HQDatasetPage" },
      // 涓存椂闅愯棌鈥滄暟鎹娇鐢ㄧ敵璇风鐞嗏€濊彍鍗?      // { title: "鏁版嵁浣跨敤鐢宠绠＄悊", path: "/data-usage-requests", page: "DataUsageRequestsPage" },
    ],
  },
  {
    title: "绯荤粺璁剧疆",
    icon: IconPeople,
    children: [
      { title: "瑙掕壊绠＄悊", path: "/roles", page: "RoleManagementPage" },
      { title: "鐢ㄦ埛绠＄悊", path: "/user-management", page: "UserManagementPage" },
    ],
  },
];

// Logo图标组件（企业品牌开关关闭时不渲染）
const BrandMark = () =>
  showProductMark() ? (
    <div className="brandMark" aria-hidden="true">
      <img src={getProductMarkUrl()} alt="" />
    </div>
  ) : null;

// 鍒嗘鎺у埗鍣ㄧ粍浠?const SegmentedControl = ({ items, activeValue, onChange }) => {
  return (
    <div className="segmented" role="group" aria-label="瀵艰埅">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          data-flow={item.value}
          aria-pressed={activeValue === item.value}
          onClick={() => onChange?.(item.value)}
          className={activeValue === item.value ? "active" : ""}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};

export const Titlebar = ({ currentFlow, onFlowChange }) => {
  const { user, isLoading } = useAuth();
  const history = useHistory();
  const location = useFixedLocation();
  const [currentFlowState, setCurrentFlowState] = useState(null);
  const [searchValue, setSearchValue] = useState("");

  // 璋冭瘯淇℃伅
  if (process.env.NODE_ENV === "development") {
    console.log("[Titlebar] Rendering - user:", user);
    console.log("[Titlebar] Rendering - isLoading:", isLoading);
    console.log("[Titlebar] Rendering - currentFlow:", currentFlow);
  }

  const userRoleCode = user?.role_code;

  // 瀹夊叏鍦拌幏鍙栬彍鍗曟潈闄?  let menuPermissions = {};
  try {
    menuPermissions = getUserMenuPermissions(userRoleCode);
  } catch (error) {
    console.error("Error getting menu permissions:", error);
    // 榛樿鏉冮檺锛氳嚦灏戞樉绀轰换鍔′腑蹇?    menuPermissions = { tasksCenter: true };
  }

  // 鑾峰彇鑿滃崟閰嶇疆
  const MENU_CONFIG = useMemo(() => {
    return getMenuConfig();
  }, []);

  // 鏍规嵁褰撳墠璺緞鎵惧埌瀵瑰簲鐨勮彍鍗曢」锛屽彧鏄剧ず褰撳墠椤甸潰瀵瑰簲鐨?涓€绾ц彍鍗?> 浜岀骇鑿滃崟"
  const currentMenuItem = useMemo(() => {
    if (!location || !location.pathname) return null;

    const path = location.pathname;
    const permissionMap = {
      浠诲姟绠＄悊: menuPermissions.tasksCenter,
      鏁版嵁璧勪骇: menuPermissions.dataAssets,
      楂樿川閲忔暟鎹泦: menuPermissions.hqDataset,
      绯荤粺璁剧疆: menuPermissions.systemSettings,
    };

    // 閬嶅巻鑿滃崟閰嶇疆锛屾壘鍒板尮閰嶅綋鍓嶈矾寰勭殑鑿滃崟椤?    for (const group of MENU_CONFIG) {
      if (!permissionMap[group.title]) continue;

      for (const child of group.children) {
        // 绮剧‘鍖归厤鎴栧墠缂€鍖归厤锛堢‘淇濆尮閰嶅畬鏁磋矾寰勬锛?        if (
          path === child.path ||
          (path.startsWith(child.path) && (path[child.path.length] === undefined || path[child.path.length] === "/"))
        ) {
          return {
            value: `${group.title}-${child.title}`,
            label: `${group.title} > ${child.title}`,
            path: child.path,
            parentTitle: group.title,
            childTitle: child.title,
          };
        }
      }
    }

    return null;
  }, [
    location?.pathname,
    menuPermissions.tasksCenter,
    menuPermissions.dataAssets,
    menuPermissions.hqDataset,
    menuPermissions.systemSettings,
    MENU_CONFIG,
  ]);

  // 鏍规嵁褰撳墠鑿滃崟椤规洿鏂扮姸鎬?  useEffect(() => {
    if (currentMenuItem) {
      setCurrentFlowState(currentMenuItem.value);
      onFlowChange?.(currentMenuItem.value);
    } else {
      setCurrentFlowState(null);
    }
  }, [currentMenuItem, onFlowChange]);

  const handleFlowChange = (flowValue) => {
    if (currentMenuItem && currentMenuItem.value === flowValue) {
      // 濡傛灉鐐瑰嚮鐨勬槸褰撳墠椤癸紝瀵艰埅鍒板搴旂殑璺緞
      history.push(currentMenuItem.path);
    }
  };

  const handleSearch = (e) => {
    setSearchValue(e.target.value);
    // TODO: 瀹炵幇鍏ㄥ眬鎼滅储鍔熻兘
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    // TODO: 瀹炵幇鍏ㄥ眬鎼滅储鍔熻兘
    console.log("鎼滅储:", searchValue);
  };

  // 鑾峰彇鐢ㄦ埛鏄剧ず鍚嶇О
  const getUserDisplayName = () => {
    if (!user) return "鐢ㄦ埛";
    return user.first_name || user.email || user.username || "鐢ㄦ埛";
  };

  // 鑾峰彇鐢ㄦ埛澶村儚瀛楃
  const getUserAvatarChar = () => {
    const name = getUserDisplayName();
    if (name && name.length > 0) {
      return name.charAt(0).toUpperCase();
    }
    return "U";
  };

  // 鑾峰彇瑙掕壊鏄剧ず鍚嶇О
  const getRoleDisplayName = () => {
    const roleMap = {
      admin: "绠＄悊鍛?,
      super_admin: "瓒呯骇绠＄悊鍛?,
      annotator: "鏍囨敞鍛?,
      qc: "璐ㄦ鍛?,
      reviewer: "瀹℃牳鍛?,
      external: "澶栭儴鐢ㄦ埛",
      other: "澶栭儴鐢ㄦ埛",
    };
    return roleMap[userRoleCode] || "鐢ㄦ埛";
  };

  // 濡傛灉鐢ㄦ埛鏁版嵁杩樺湪鍔犺浇锛屾樉绀轰竴涓崰浣嶇鑰屼笉鏄繑鍥?null
  if (isLoading) {
    return (
      <div className="titlebar" style={{ opacity: 0.7 }}>
        <div className="brand">
          <BrandMark />
          <div className="brandText">
            <div className="titleLine">
              <span className="titleFirst">{getProductName()}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleBrandClick = () => {
    history.push("/tasks-center");
  };

  return (
    <div className="titlebar">
      <div className="brand" onClick={handleBrandClick} style={{ cursor: "pointer" }}>
        <BrandMark />
        <div className="brandText">
          <div className="titleLine">
            <span className="titleFirst">{getProductName()}</span>
          </div>
        </div>
      </div>

      {currentMenuItem && (
        <SegmentedControl items={[currentMenuItem]} activeValue={currentFlowState} onChange={handleFlowChange} />
      )}

      <div className="topSearch" aria-label="鍏ㄥ眬鎼滅储">
        <form className="searchBox" onSubmit={handleSearchSubmit}>
          <IconSearch className="searchIcon" />
          <input id="globalSearch" placeholder="鎼滅储浠诲姟銆佹暟鎹€佹爣娉ㄢ€? value={searchValue} onChange={handleSearch} />
          <button type="submit" className="searchButton" title="鎼滅储">
            <IconSearch />
          </button>
        </form>
      </div>

      <div className="userArea">
        <button className="titleIconBtn" id="titleBell" type="button" title="娑堟伅">
          <IconBell />
        </button>
        <button className="titleIconBtn" id="titleHelp" type="button" title="甯姪">
          <IconHelp />
        </button>

        <DropdownTrigger
          align="right"
          content={
            <Menu>
              <Menu.Item icon={<IconPersonInCircle />} label="璐︽埛璁剧疆" href={pages.AccountSettingsPage.path} />
              <Menu.Item
                icon={<IconDoor />}
                label="退出登录"
                href={getDingoLogoutHref("/logout")}
                onClick={(e) => navigateLogout(e, "/logout")}
                data-external
              />
            </Menu>
          }
        >
          <div className="userChip" title={`${getUserDisplayName()} - ${getRoleDisplayName()}`}>
            <span className="avatar">{getUserAvatarChar()}</span>
            <span className="userName">{getUserDisplayName()}</span>
            <span className="badge">{getRoleDisplayName()}</span>
          </div>
        </DropdownTrigger>
      </div>
    </div>
  );
};
