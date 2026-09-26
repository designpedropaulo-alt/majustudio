import { spawnSync } from "node:child_process";

const PROJECT_KEY = "/g/g-p-6ab6e8b686788191b485039067a403aa";
const GENERATION_MARKER_PREFIX = "majustudio-agent-generation-";

function runAppleScript(source) {
  const result = spawnSync("osascript", ["-e", source], { encoding: "utf8" });
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "osascript falhou").trim());
  return (result.stdout || "").trim();
}

export function closeOwnedGenerationTabs() {
  try {
    runAppleScript(`
      tell application "Google Chrome"
        repeat with w in windows
          repeat with i from (count of tabs of w) to 1 by -1
            set t to tab i of w
            try
              set u to URL of t
              if u contains ${JSON.stringify(PROJECT_KEY)} then
                set marker to execute t javascript "window.name"
                if marker starts with ${JSON.stringify(GENERATION_MARKER_PREFIX)} then close t
              end if
            end try
          end repeat
        end repeat
      end tell
    `);
    return true;
  } catch {
    return false;
  }
}
