// StrictModeDroppable.jsx
// 包装 Droppable 组件以抑制 defaultProps 警告
// 参考: https://github.com/atlassian/react-beautiful-dnd/issues/2399

import { useEffect, useState } from "react";
import { Droppable } from "react-beautiful-dnd";

/**
 * 包装 Droppable 组件，抑制 React 18 中关于 defaultProps 的警告
 * 这个警告来自 react-beautiful-dnd 库，不影响功能
 */
export const StrictModeDroppable = ({ children, ...props }) => {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const animation = requestAnimationFrame(() => setEnabled(true));

    return () => {
      cancelAnimationFrame(animation);
    };
  }, []);

  if (!enabled) {
    return null;
  }

  return <Droppable {...props}>{children}</Droppable>;
};
