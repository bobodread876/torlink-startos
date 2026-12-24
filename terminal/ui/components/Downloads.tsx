import { Box, Text } from "ink";
import { useStore, useQueueItems, useQueueHistory, type DownloadFocus } from "../store";
import { Panel } from "./Panel";
import { ProgressBar } from "./ProgressBar";
import { windowStart } from "../move";
import { COLOR, GUTTER, ICON } from "../theme";
import {
  cleanText,
  formatBytes,
  formatBytesPerSec,
  formatEtaShort,
  formatRelative,
  truncate,
} from "../../util/format";
import type { QueueItem } from "../../download/types";
import type { HistoryItem } from "../../download/history";

const ROWS_PER_ACTIVE = 2;
const MARK = 2;

const PAUSED = "#7c7785";

function statusColor(status: QueueItem["status"]): string {
  if (status === "failed") return COLOR.bad;
  if (status === "paused" || status === "queued") return PAUSED;
  return COLOR.accent;
}

function statusIcon(status: QueueItem["status"]): string {
  if (status === "failed") return ICON.error;
  if (status === "paused") return ICON.pause;
  if (status === "queued") return ICON.pending;
  return ICON.down;
}

function rightStats(it: QueueItem): string {
  if (it.checking) return "checking";
  if (it.status === "downloading") {
    // A private torrent its tracker turned down has nobody else to ask for
    // peers, so the reason takes the place of numbers that will not come.
    if (it.trackerError && it.peers === 0) return `${it.progress}%  ${it.trackerError}`;
    const speed = formatBytesPerSec(it.speed) || "…";
    const eta = it.eta ? `  ${formatEtaShort(it.eta)}` : "";
    return `${it.progress}%  ${speed}  ${ICON.peer}${it.peers}${eta}`;
  }
  if (it.status === "paused") return `paused  ${it.progress}%`;
  if (it.status === "queued") return `queued  ${it.progress}%`;
  return truncate(it.error || "failed", 28);
}

export function Downloads() {
  const {
    queue,
    region,
    contentWidth,
    listRows,
  } = useStore();
  const active = useQueueItems(queue);
  const recent = useQueueHistory(queue);
  const focused = region === "content";

  const total = active.length + recent.length;
  const cursor = queue.cursor;
  const clamped = Math.min(cursor, Math.max(0, total - 1));
  const inActive = clamped < active.length;
  const recentCursor = clamped - active.length;

  const panelH = Math.max(5, listRows - 1);

  if (total === 0) {
    return (
      <Panel title="downloads" width={contentWidth} focused={focused} height={panelH}>
        <Text dimColor>No transfers yet. Press a to add a torrent.</Text>
      </Panel>
    );
  }

  const hasActive = active.length > 0;
  const hasRecent = recent.length > 0;
  const headerRows = hasRecent ? 1 : 0;
  const ceiling = Math.max(1, panelH - 1);

  let gapRows = hasActive && hasRecent ? 1 : 0;
  let maxActive = 0;
  let maxRecent = 0;
  if (!hasRecent) {
    maxActive = Math.max(1, Math.floor(ceiling / ROWS_PER_ACTIVE));
  } else if (!hasActive) {
    maxRecent = Math.max(1, ceiling - headerRows);
  } else {
    let budget = ceiling - headerRows - gapRows;
    if (budget < ROWS_PER_ACTIVE + 1) {
      gapRows = 0;
      budget = ceiling - headerRows;
    }
    const activeRowCap = Math.max(ROWS_PER_ACTIVE, Math.floor(budget * 0.55));
    maxActive = Math.min(active.length, Math.max(1, Math.floor(activeRowCap / ROWS_PER_ACTIVE)));
    maxRecent = Math.max(1, budget - maxActive * ROWS_PER_ACTIVE);
  }

  const activeStart = windowStart(inActive ? clamped : 0, active.length, maxActive);
  const activeVisible = active.slice(activeStart, activeStart + maxActive);
  const recentStart = windowStart(inActive ? 0 : recentCursor, recent.length, maxRecent);
  const recentVisible = recent.slice(recentStart, recentStart + maxRecent);

  const inner = contentWidth - 4;
  const gap = 2;
  const barW = Math.max(8, Math.min(28, Math.floor(inner * 0.4)));
  const statsW = Math.max(6, inner - MARK - GUTTER - barW - gap);

  const count = hasActive ? `(${active.length})` : undefined;

  return (
    <Panel title="downloads" width={contentWidth} focused={focused} count={count} height={panelH}>
      {activeVisible.map((it, i) => {
        const here = activeStart + i === clamped && focused && inActive;
        const sc = statusColor(it.status);
        return (
          <Box key={it.id} flexDirection="column">
            <Box>
              <Box width={MARK} flexShrink={0}>
                <Text color={COLOR.accent} bold>
                  {here ? ICON.pointer : ""}
                </Text>
              </Box>
              <Box width={GUTTER} flexShrink={0}>
                <Text color={sc}>{statusIcon(it.status)}</Text>
              </Box>
              <Box flexGrow={1} minWidth={0}>
                <Text
                  wrap="truncate-end"
                  bold={here}
                  color={here ? COLOR.accent : undefined}
                  dimColor={!here}
                >
                  {cleanText(it.name)}
                </Text>
              </Box>
              <Box width={10} flexShrink={0} marginLeft={1} justifyContent="flex-end">
                <Text
                  dimColor={!here}
                  bold={here}
                >{it.totalBytes > 0 ? formatBytes(it.totalBytes) : "-"}
                </Text>
              </Box>
            </Box>
            <Box>
              <Box width={MARK + GUTTER} flexShrink={0} />
              <ProgressBar
                pct={it.progress}
                width={barW}
                color={sc}
                animate={false}
              />
              <Box marginLeft={gap} flexShrink={0}>
                <Text dimColor>{truncate(rightStats(it), statsW)}</Text>
              </Box>
            </Box>
          </Box>
        );
      })}

      {hasRecent ? (
        <Box marginTop={gapRows ? 1 : 0}>
          <Text dimColor>{`Recently downloaded${recent.length > 1 ? `  (${recent.length})` : ""}`}</Text>
        </Box>
      ) : null}

      {recentVisible.map((h: HistoryItem, i) => {
        const here = recentStart + i === recentCursor && focused && !inActive;
        const when = h.sharing ? "seeding" : contentWidth < 60 || !h.completedAt ? "done" : formatRelative(h.completedAt / 1000) || "done";
        return (
          <Box key={h.id}>
            <Box width={MARK} flexShrink={0}>
              <Text color={COLOR.accent} bold>
                {here ? ICON.pointer : ""}
              </Text>
            </Box>
            <Box width={GUTTER} flexShrink={0}>
              <Text color={COLOR.good} dimColor={!here}>
                {ICON.done}
              </Text>
            </Box>
            <Box flexGrow={1} minWidth={0}>
              <Text
                wrap="truncate-end"
                bold={here}
                color={here ? COLOR.accent : undefined}
                dimColor={!here}
              >
                {cleanText(h.name)}
              </Text>
            </Box>
            <Box width={10} flexShrink={0} marginLeft={1} justifyContent="flex-end">
              <Text
                dimColor={!here}
                bold={here}
              >{h.sizeBytes > 0 ? formatBytes(h.sizeBytes) : "-"}
              </Text>
            </Box>
            <Box width={contentWidth < 60 ? 7 : 12} flexShrink={0} marginLeft={1} justifyContent="flex-end">
              <Text
                dimColor={!here}
                bold={here}
              >{when || "-"}
              </Text>
            </Box>
          </Box>
        );
      })}
    </Panel>
  );
}
