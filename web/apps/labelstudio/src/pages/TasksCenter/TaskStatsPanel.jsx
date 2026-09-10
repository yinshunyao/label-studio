import React, { useState } from "react";
import { cn } from "../../utils/bem";
import "./TaskStatsPanel.scss";

export const TASK_STATS_PATH = (taskId) => `/tasks-center/${taskId}/stats`;

const PIE_COLORS = ["#2368d9", "#3aa0a4", "#d9a13a", "#d95c5c", "#6b7fd7", "#5c9e4a", "#c46bb0", "#8a8f9c"];

export const formatRate = (value) => {
  const n = Number(value);
  if (Number.isNaN(n)) return "0%";
  return `${n.toFixed(2).replace(/\.00$/, "")}%`;
};

const visibleItems = (items) => (items || []).filter((item) => Number(item.count) > 0);

const itemTotal = (items) => items.reduce((sum, item) => sum + Number(item.count || 0), 0);

const polar = (cx, cy, r, angle) => [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];

const slicePath = (cx, cy, r, startFrac, endFrac) => {
  const a0 = startFrac * 2 * Math.PI - Math.PI / 2;
  const a1 = endFrac * 2 * Math.PI - Math.PI / 2;
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = endFrac - startFrac > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
};

const PieChart = ({ items, size = 120 }) => {
  const root = cn("task-stats-panel");
  const total = itemTotal(items) || 1;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 2;
  let acc = 0;

  return (
    <svg
      className={root.elem("pie").toClassName()}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-hidden="true"
    >
      {items.length === 0 ? <circle cx={cx} cy={cy} r={r} fill="#edf2f9" /> : null}
      {items.map((item, index) => {
        const fraction = Number(item.count || 0) / total;
        const start = acc;
        acc += fraction;
        const fill = PIE_COLORS[index % PIE_COLORS.length];
        if (fraction >= 0.999) {
          return <circle key={item.key} cx={cx} cy={cy} r={r} fill={fill} />;
        }
        if (fraction <= 0) return null;
        return <path key={item.key} d={slicePath(cx, cy, r, start, acc)} fill={fill} />;
      })}
    </svg>
  );
};

const StatsTable = ({ columns, rows, emptyText }) => {
  const root = cn("task-stats-panel");
  if (!rows.length) {
    return <div className={root.elem("empty").toClassName()}>{emptyText}</div>;
  }
  const cellClass = (col) => root.elem("cell").mod({ num: col.align === "right" }).toClassName();
  return (
    <table className={root.elem("table").toClassName()}>
      <colgroup>
        {columns.map((col) => (
          <col key={col.key} style={col.width ? { width: col.width } : undefined} />
        ))}
      </colgroup>
      <thead>
        <tr>
          {columns.map((col) => (
            <th key={col.key} className={cellClass(col)}>
              {col.title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            {columns.map((col) => (
              <td key={col.key} className={cellClass(col)}>
                {col.render(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const categoryRows = (items) => {
  const total = itemTotal(items) || 1;
  return items.map((item) => ({
    key: item.key,
    label: item.label,
    count: Number(item.count || 0),
    ratio: `${((Number(item.count || 0) / total) * 100).toFixed(1)}%`,
  }));
};

const CATEGORY_COLUMNS = [
  { key: "label", title: "类别", width: "40%", render: (row) => row.label },
  { key: "count", title: "数量", width: "28%", align: "right", render: (row) => row.count },
  { key: "ratio", title: "占比", width: "32%", align: "right", render: (row) => row.ratio },
];

const PieBlock = ({ title, items, emptyText, size, flipped, onFlip, alwaysTable }) => {
  const root = cn("task-stats-panel");
  const visible = visibleItems(items);
  const showTable = alwaysTable || flipped;
  const canFlip = Boolean(onFlip);
  const Tag = canFlip ? "button" : "div";
  const extraProps = canFlip
    ? {
        type: "button",
        onClick: onFlip,
        title: flipped ? "点击返回饼图" : "点击查看表格",
      }
    : {};

  return (
    <Tag className={root.elem("card").mod({ static: !canFlip }).toClassName()} {...extraProps}>
      <div className={root.elem("card-title").toClassName()}>
        <span>{title}</span>
        {canFlip ? <span className={root.elem("hint").toClassName()}>{flipped ? "饼图" : "表格"}</span> : null}
      </div>
      {!visible.length ? (
        <div className={root.elem("empty").toClassName()}>{emptyText}</div>
      ) : showTable && !alwaysTable ? (
        <StatsTable columns={CATEGORY_COLUMNS} rows={categoryRows(visible)} emptyText={emptyText} />
      ) : (
        <>
          <div className={root.elem("pie-wrap").toClassName()}>
            <PieChart items={visible} size={size} />
            <ul className={root.elem("legend").toClassName()}>
              {visible.map((item, index) => (
                <li key={item.key}>
                  <i style={{ background: PIE_COLORS[index % PIE_COLORS.length] }} />
                  <span className={root.elem("legend-label").toClassName()}>{item.label}</span>
                  <span className={root.elem("num").toClassName()}>{item.count}</span>
                </li>
              ))}
            </ul>
          </div>
          {alwaysTable ? (
            <StatsTable columns={CATEGORY_COLUMNS} rows={categoryRows(visible)} emptyText={emptyText} />
          ) : null}
        </>
      )}
    </Tag>
  );
};

export const TaskStatsPanel = ({ stats, variant = "compact" }) => {
  const root = cn("task-stats-panel").mod({ page: variant === "page" });
  const [flipped, setFlipped] = useState({ status: false, labels: false, samples: false });
  const pieSize = variant === "page" ? 132 : 96;
  const alwaysTable = variant === "page";
  const toggle = (key) => {
    if (alwaysTable) return undefined;
    return () => setFlipped((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const workloadRows = (stats.workload || []).map((row) => ({
    key: String(row.user_id),
    name: row.name,
    completed: row.completed,
  }));
  const performanceRows = (stats.performance || []).map((row) => ({
    key: String(row.user_id),
    name: row.name,
    completed: row.completed,
    rejected: row.rejected,
    reject_rate: formatRate(row.reject_rate),
  }));

  const labelsApplicable = stats.label_categories_applicable !== false;

  return (
    <div className={root.toClassName()}>
      <div className={root.elem("grid").toClassName()}>
        <PieBlock
          title="任务状态"
          items={stats.task_status}
          emptyText="暂无样本"
          size={pieSize}
          flipped={flipped.status}
          onFlip={toggle("status")}
          alwaysTable={alwaysTable}
        />
        <PieBlock
          title="样本类别"
          items={stats.sample_categories}
          emptyText="暂无未标/跳过/特殊样本"
          size={pieSize}
          flipped={flipped.samples}
          onFlip={toggle("samples")}
          alwaysTable={alwaysTable}
        />
        <PieBlock
          title="标注类别"
          items={labelsApplicable ? stats.label_categories : []}
          emptyText={labelsApplicable ? "暂无已提交标签" : "本任务无标签类别"}
          size={pieSize}
          flipped={flipped.labels}
          onFlip={labelsApplicable ? toggle("labels") : undefined}
          alwaysTable={alwaysTable}
        />
      </div>
      <div className={root.elem("columns").toClassName()}>
        <div className={root.elem("panel").toClassName()}>
          <div className={root.elem("card-title").toClassName()}>工作度量</div>
          <StatsTable
            columns={[
              { key: "name", title: "人员", width: "58%", render: (row) => row.name },
              { key: "completed", title: "完成量", width: "42%", align: "right", render: (row) => row.completed },
            ]}
            rows={workloadRows}
            emptyText="暂无完成量"
          />
        </div>
        <div className={root.elem("panel").toClassName()}>
          <div className={root.elem("card-title").toClassName()}>工作绩效</div>
          <StatsTable
            columns={[
              { key: "name", title: "人员", width: "36%", render: (row) => row.name },
              { key: "rejected", title: "退回次数", width: "36%", align: "right", render: (row) => `${row.rejected}/${row.completed}` },
              { key: "rate", title: "退回率", width: "28%", align: "right", render: (row) => row.reject_rate },
            ]}
            rows={performanceRows}
            emptyText="暂无退回记录"
          />
        </div>
      </div>
      <div className={root.elem("note").toClassName()}>{stats.agreement?.message || "单人标注不涉及，多人一致率预留"}</div>
    </div>
  );
};
