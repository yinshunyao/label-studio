import { format, formatDistanceToNow } from "date-fns";
import { zhCN } from "date-fns/locale";
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const SECS = 1000;
const MINS = 60 * SECS;

// Each stage is a tuple of limit and step
// limit is a time from base date, until which stage is active.
// step is a time-step which we do between two adjusted ticks.
const STAGES: [limit: number, step: number][] = [
  [60 * SECS, SECS], // 0–60s: 秒级，每秒更新
  [44 * MINS + 30 * SECS, MINS], // 至 44 分 30 秒，每分钟步进
  [Number.MAX_SAFE_INTEGER, 30 * MINS], // 之后每 30 分钟步进
];

function getNextTick(passedTime = 0) {
  const idx = STAGES.findIndex(([timeLimit], idx) => {
    return timeLimit > passedTime || idx === STAGES.length - 1;
  });
  const baseLimit = idx > 0 ? STAGES[idx - 1][0] : 0;
  const baseStep = STAGES[idx][1];

  return Math.ceil((passedTime - baseLimit + 1) / baseStep) * baseStep + baseLimit;
}

type TimeAgoProps = React.ComponentPropsWithoutRef<"time"> & {
  date: number | string | Date;
};

export const TimeAgo = ({ date, ...rest }: TimeAgoProps) => {
  const [timestamp, forceUpdate] = useState(Date.now());
  const fromTS = useMemo(() => {
    return new Date(date).valueOf();
  }, [date]);
  const timeoutId = useRef<number>();
  const scheduleNext = useCallback(() => {
    const passedTime = Date.now() - fromTS;
    const tickValue = getNextTick(passedTime);

    timeoutId.current = window.setTimeout(() => {
      forceUpdate(Date.now());
    }, tickValue - passedTime);
  }, [date]);

  useEffect(() => {
    scheduleNext();
    return () => {
      clearTimeout(timeoutId.current);
    };
  }, [date, timestamp]);

  // ① 秒级：不足 1 分钟时展示具体秒数，如「30秒前」
  // ② 分钟级及以上：使用 zhCN locale 汉化，如「5 分钟前」「大约 1 小时前」
  const passedTime = Date.now() - fromTS;
  const text =
    passedTime < 60 * SECS
      ? (() => {
          const seconds = Math.max(0, Math.floor(passedTime / 1000));
          return seconds === 0 ? "刚刚" : `${seconds}秒前`;
        })()
      : formatDistanceToNow(fromTS, { addSuffix: true, locale: zhCN });

  return (
    <time dateTime={format(fromTS, "yyyy-MM-dd'T'HH:mm:ss.SSSxxx")} title={format(fromTS, "PPpp")} {...rest}>
      {text}
    </time>
  );
};
