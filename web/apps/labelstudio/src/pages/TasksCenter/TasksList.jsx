import { Typography } from "@humansignal/ui";
import { Pagination } from "../../components";
import { cn } from "../../utils/bem";
import { TaskCard } from "./TaskCard";

export const TasksList = ({
  tasks,
  currentPage,
  totalItems,
  loadNextPage,
  pageSize,
  userRole,
  onConfigTask,
  onTaskStart,
  onTaskDeleted,
  onTaskCloned,
}) => {
  if (process.env.NODE_ENV === "development") {
    console.log("[TasksList] Rendering with tasks:", tasks);
    console.log("[TasksList] tasks.length:", tasks?.length);
  }

  return (
    <>
      <div className={cn("tasks-center-page").elem("list").toClassName()}>
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            userRole={userRole}
            onConfigTask={onConfigTask}
            onTaskStart={onTaskStart}
            onTaskDeleted={onTaskDeleted}
            onTaskCloned={onTaskCloned}
          />
        ))}
      </div>
      <div className={cn("tasks-center-page").elem("pages").toClassName()}>
        <Pagination
          name="tasks-center-list"
          label="任务"
          page={currentPage}
          totalItems={totalItems}
          urlParamName="page"
          pageSize={pageSize}
          pageSizeOptions={[10, 30, 50, 100]}
          onPageLoad={(page, pageSize) => loadNextPage(page, pageSize)}
        />
      </div>
    </>
  );
};

export const EmptyTasksList = () => {
  return (
    <div className={cn("tasks-center-page").elem("empty").toClassName()}>
      <Typography variant="headline" size="medium">
        暂无任务
      </Typography>
      <Typography variant="body" size="small" className={cn("tasks-center-page").elem("empty-text").toClassName()}>
        当前没有可用的任务
      </Typography>
    </div>
  );
};
