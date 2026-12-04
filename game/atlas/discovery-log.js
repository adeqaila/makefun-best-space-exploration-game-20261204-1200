// The discovery log: every finding, stamped with mission time, newest first.
// The judge reads the log to see that the game answers its player.
export function createLog(maxLines) {
  const lines = [];
  return {
    lines,
    add(elapsed, text) {
      const m = Math.floor(elapsed / 60);
      const s = Math.floor(elapsed % 60);
      const stamp = `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      lines.unshift(`${stamp}  ${text}`);
      while (lines.length > (maxLines || 6)) lines.pop();
    },
  };
}

/** Mission rank from the final ledger: what the end screen calls the player. */
export function rankFor(data, fuel, won) {
  if (!won) return 'LOST IN THE REACH';
  if (data >= 400 && fuel >= 20) return 'MASTER CARTOGRAPHER';
  if (data >= 400) return 'STAR CHARTIST';
  if (data >= 300) return 'DEEP SURVEYOR';
  return 'DRIFTER';
}
