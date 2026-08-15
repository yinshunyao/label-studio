import logoImg from "./archilabel-logo.png";
import { getProductLogoUrl, getProductName } from "../../utils/productIdentity";

export { ReactComponent as HeidiSpeaking } from "./heidi-speaking.svg";
export { ReactComponent as HeidiAi } from "./heidi-ai.svg";

const LSLogo = ({ className, alt, ...props }) => {
  const productName = alt || getProductName();
  return (
    <img
      src={getProductLogoUrl() || logoImg}
      alt={productName}
      className={className}
      style={{
        height: "auto",
        maxHeight: "40px",
        width: "auto",
        maxWidth: "200px",
        objectFit: "contain",
        display: "block",
      }}
      {...props}
    />
  );
};

export { LSLogo };
