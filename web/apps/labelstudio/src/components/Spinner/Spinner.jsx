import { cn } from "../../utils/bem";
import chengshangMark from "../../assets/images/chengshang-mark.png";
import "./Spinner.scss";

export const Spinner = ({ className, style, size = 32, stopped = false }) => {
  const rootClass = cn("spinner-ls");

  const sizeWithUnit = typeof size === "number" ? `${size}px` : size;

  return (
    <div className={rootClass.mix(className)} style={{ ...(style ?? {}), "--spinner-size": sizeWithUnit }}>
      <img className={rootClass.elem("mark")} src={chengshangMark} alt="" aria-hidden="true" />
      <div className={rootClass.elem("body").mod({ stopped })}>
        <span />
        <span />
        <span />
        <span />
      </div>
    </div>
  );
};
