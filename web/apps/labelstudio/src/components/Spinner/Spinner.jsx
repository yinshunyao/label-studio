import { cn } from "../../utils/bem";
import { getProductMarkUrl, getProductName, showProductMark } from "../../utils/productIdentity";
import "./Spinner.scss";

export const Spinner = ({ className, style, size = 32, stopped = false }) => {
  const rootClass = cn("spinner-ls");

  const sizeWithUnit = typeof size === "number" ? `${size}px` : size;

  return (
    <div className={rootClass.mix(className)} style={{ ...(style ?? {}), "--spinner-size": sizeWithUnit }}>
      {showProductMark() && (
        <img className={rootClass.elem("mark")} src={getProductMarkUrl()} alt={getProductName()} aria-hidden="true" />
      )}
      <div className={rootClass.elem("body").mod({ stopped })}>
        <span />
        <span />
        <span />
        <span />
      </div>
    </div>
  );
};
