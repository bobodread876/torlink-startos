import { Box, Text } from "ink";
import { useStore, useQueueHistory, useSeeds, type SeedFocus } from "../store";
import { Panel } from "./Panel";
import { windowStart, wrappedLines } from "../move";
import { COLOR, GUTTER, ICON } from "../theme";
import { cleanText, formatBytes, formatBytesPerSec, truncate } from "../../util/format";
import type { SeedItem } from "../../download/types";

const MARK = 2;
const SIZE_W = 10;

const PAUSED = "#7c7785";
const IDLE_HINT =
  "Seeding is off unless you choose a time when starting a transfer.";

function glyph(seed: SeedItem | undefined): { icon: string; color: string } {
  if (!seed) return { icon: ICON.done, color: COLOR.good };
  if (seed.status === "seeding") return { icon: ICON.up, color: COLOR.good };
  if (seed.status === "paused") return { icon: ICON.pause, color: PAUSED };
  return { icon: ICON.warn, color: COLOR.warn };
}

function statusCell(seed: SeedItem | undefined): { text: string; color?: string; dim: boolean } {
  if (!seed) return { text: "ready", dim: true };
  if (seed.status === "seeding") {
    // See rightStats in Downloads.tsx. This cell is narrow, so the reason goes
    // in without its leading "tracker".
    if (seed.trackerError && seed.peers === 0) {
      return { text: seed.trackerError.replace(/^tracker /, ""), color: COLOR.warn, dim: false };
    }
    return { text: `${ICON.up}${formatBytesPerSec(seed.uploadSpeed) || "0 B/s"} ${ICON.peer}${seed.peers}`, color: COLOR.good, dim: false };
  }
  if (seed.status === "paused") return { text: "paused", dim: true };
  return { text: "file gone", color: COLOR.warn, dim: false };
}

export function Seeding() {
  const { queue, region, contentWidth, listRows } =
    useStore();
  const history = useQueueHistory(queue);
  const seeds = useSeeds(queue);
  const focused = region === "content";

  const STATUS_W = contentWidth < 60 ? 7 : 12;
  const total = history.length;
  const cursor = queue.cursor;
  const clamped = Math.min(cursor, Math.max(0, total - 1));

  // Summary line: live totals across active seeds, or an invite to start.
  const seedingCount = queue.seedingCount;
  let totalUp = 0;
  let totalPeers = 0;
  let totalShared = 0;
  for (const s of seeds.values()) {
    totalShared += s.uploaded;
    if (s.status === "seeding") {
      totalUp += s.uploadSpeed;
      totalPeers += s.peers;
    }
  }
  const rate = `${ICON.up} ${formatBytesPerSec(totalUp) || "0 B/s"}`;
  const totals = `  ${ICON.dot}  ${totalPeers} peers  ${ICON.dot}  ${formatBytes(totalShared)} shared back`;

  const panelH = Math.max(5, listRows - 1);
  // Above the rows the panel holds the summary, a gap and the column header,
  // and the summary wraps where the panel is narrow. Asking for more rows than
  // are left makes the layout drop some from the middle.
  const summaryRows = wrappedLines(seedingCount > 0 ? rate + totals : IDLE_HINT, contentWidth - 4);
  const rows = Math.max(1, panelH - 3 - summaryRows);

  if (total === 0) {
    return (
      <Panel title="seeding" width={contentWidth} focused={focused} height={panelH}>
        <Text dimColor>Nothing is seeding. Sharing is off by default.</Text>
      </Panel>
    );
  }

  const start = windowStart(clamped, total, rows);
  const visible = history.slice(start, start + rows);

  return (
    <Panel
      title="seeding"
      width={contentWidth}
      focused={focused}
      count={seedingCount > 0 ? `(${seedingCount})` : undefined}
      height={panelH}
    >
      <Box>
        {seedingCount > 0 ? (
          <Text color={COLOR.good}>
            {rate}
            <Text dimColor>{totals}</Text>
          </Text>
        ) : (
          <Text dimColor>{IDLE_HINT}</Text>
        )}
      </Box>

      <Box flexDirection="column" marginTop={1}>
        <Box>
          <Box width={MARK} flexShrink={0} />
          <Box width={GUTTER} flexShrink={0} />
          <Box flexGrow={1} minWidth={0} marginLeft={1}>
            <Text bold dimColor>Name</Text>
          </Box>
          <Box width={SIZE_W} flexShrink={0} marginLeft={1} justifyContent="flex-end">
            <Text bold dimColor>Size</Text>
          </Box>
          <Box width={STATUS_W} flexShrink={0} marginLeft={1} justifyContent="flex-end">
            <Text bold dimColor>Status</Text>
          </Box>
        </Box>

        {visible.map((h, i) => {
          const here = start + i === clamped && focused;
          const seed = seeds.get(h.id);
          const g = glyph(seed);
          const st = statusCell(seed);
          return (
            <Box key={h.id}>
              <Box width={MARK} flexShrink={0}>
                <Text color={COLOR.accent} bold>{here ? ICON.pointer : ""}</Text>
              </Box>
              <Box width={GUTTER} flexShrink={0}>
                <Text color={g.color} dimColor={!seed && !here}>{g.icon}</Text>
              </Box>
              <Box flexGrow={1} minWidth={0} marginLeft={1}>
                <Text wrap="truncate-end" bold={here} color={here ? COLOR.accent : undefined} dimColor={!here}>
                  {cleanText(h.name)}
                </Text>
              </Box>
              <Box width={SIZE_W} flexShrink={0} marginLeft={1} justifyContent="flex-end">
                <Text
                  dimColor={!here}
                  bold={here}
                >{h.sizeBytes > 0 ? formatBytes(h.sizeBytes) : "-"}
                </Text>
              </Box>
              <Box width={STATUS_W} flexShrink={0} marginLeft={1} justifyContent="flex-end">
                <Text
                  color={st.color}
                  dimColor={!here}
                  bold={here}
                >{truncate(st.text, STATUS_W)}
                </Text>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Panel>
  );
}
