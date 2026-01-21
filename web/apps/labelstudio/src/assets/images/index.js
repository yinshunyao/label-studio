export { ReactComponent as HeidiSpeaking } from "./heidi-speaking.svg";
export { ReactComponent as HeidiAi } from "./heidi-ai.svg";
// 1. 先导入图片
import logoImg from "./logo.jpg";
// 2. 封装为React组件，命名为LSLogo
const LSLogo = ({ className, alt = "logo", ...props }) => {
  return (
    <img
      src={logoImg}
      alt={alt}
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
