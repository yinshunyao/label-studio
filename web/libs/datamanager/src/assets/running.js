import ArchiMark from "!!url-loader!./chengshang-mark.png";
import YiMark from "!!url-loader!./yishu-mark.png";

const resolveMark = () => {
  if (typeof window !== "undefined" && window.APP_SETTINGS?.product_brand === "yi") {
    return YiMark;
  }
  return ArchiMark;
};

const sizes = {
  default: {
    get x1() {
      return resolveMark();
    },
    get x2() {
      return resolveMark();
    },
  },
};

export default sizes;
