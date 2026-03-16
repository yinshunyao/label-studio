import { ThemeToggle } from "@humansignal/ui";
import styles from "../AccountSettings.module.scss";

export const Appearance = () => {
  return (
    <div className={styles.section} id="appearance">
      <div className={styles.sectionContent}>
        <ThemeToggle />
      </div>
    </div>
  );
};
