import logoImg from "./archilabel-logo.png";

export { ReactComponent as HeidiSpeaking } from "./heidi-speaking.svg";
export { ReactComponent as HeidiAi } from "./heidi-ai.svg";

const LSLogo = ({ className, alt = "ArchiLabel", ...props }) => {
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
