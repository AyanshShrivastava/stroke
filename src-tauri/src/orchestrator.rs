use crate::a2a_manager::A2AManager;
use crate::api_keys::{load_api_keys, to_env_map};
use crate::cli_manager::{best_runtime_path, find_binary};
use crate::pty_manager::{PtyManager, DEFAULT_PTY_COLS, DEFAULT_PTY_ROWS};
use crate::workspace_store::SavedAttachment;
use parking_lot::Mutex;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::num::NonZeroU16;
use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::broadcast::error::RecvError;

// Safety ceiling only — real completion tracks prompt return / explicit user cancel.
const MAX_TURN_DURATION: Duration = Duration::from_secs(30 * 60);
const POST_RESPONSE_IDLE_SECS: u64 = 12;
const FREEBUFF_DEAD_TIMEOUT_SECS: u64 = 16;
const FREEBUFF_FIRST_RESPONSE_TIMEOUT_SECS: u64 = 45;
const VT100_SCROLLBACK_CAPACITY: usize = 240;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatRouteResult {
    pub message_id: String,
    pub mode: String, // "simple" | "team"
    pub escalated: bool,
    pub primary_agent: String,
    pub active_agents: Vec<String>,
    pub a2a_active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatStreamEvent {
    pub message_id: String,
    pub agent_id: String,
    pub active_agents: Vec<String>,
    pub a2a_active: bool,
    pub text: String,
    pub raw_activity: String,
    pub mode: String,
    pub escalated: bool,
    pub auth_required: bool,
    pub cancelled: bool,
    pub done: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct FreebuffTurnView {
    reply: String,
    activity: String,
    turn_complete: bool,
    is_auth_required: bool,
    is_directory_picker: bool,
    has_active_indicator: bool,
    has_trace_activity: bool,
}

struct AnsiRegexes {
    osc: Regex,
    dcs: Regex,
    csi: Regex,
    esc: Regex,
    opentui: Regex,
    orphan_sgr: Regex,
}

struct FreebuffRegexes {
    braille_spinner: Regex,
    spinner_token: Regex,
    spinner_standalone: Regex,
    hours_remaining: Regex,
    streak: Regex,
    header_bar: Regex,
    chat_new_chat: Regex,
    status_quota: Regex,
    feedback_dur: Regex,
    leading_border: Regex,
    trailing_border: Regex,
    trailing_border_strict: Regex,
    prompt_prefix: Regex,
    prompt_timestamp_tail: Regex,
    tool_arg_path: Regex,
}

fn ansi_regexes() -> &'static AnsiRegexes {
    static RE: OnceLock<AnsiRegexes> = OnceLock::new();
    RE.get_or_init(|| AnsiRegexes {
        osc: Regex::new(r"\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)").unwrap(),
        dcs: Regex::new(r"\x1B[P_^X][\s\S]*?(?:\x1B\\|\x07)").unwrap(),
        csi: Regex::new(r"\x1B\[[0-?]*[ -/]*[@-~]").unwrap(),
        esc: Regex::new(r"\x1B[@-Z\\-_]").unwrap(),
        opentui: Regex::new(
            r"(?i)(?:10;\?|11;\?|12;\?|99;i=opentui[^\s\n]*|1337;Capabilities[^\s\n]*|opentui-notifications[^\s\n]*|\d+;w=\d+;\s*\d+;s=\d+;)",
        )
        .unwrap(),
        orphan_sgr: Regex::new(r"\[(?:38|48);(?:2|5);[0-9;]{1,20}m").unwrap(),
    })
}

fn freebuff_regexes() -> &'static FreebuffRegexes {
    static RE: OnceLock<FreebuffRegexes> = OnceLock::new();
    RE.get_or_init(|| FreebuffRegexes {
        braille_spinner: Regex::new(r"[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷]").unwrap(),
        spinner_token: Regex::new(
            r"(?i)\b(?:thinking|working|generating|loading|connecting|starting)(?:\.{2,}|…)\d+\b",
        )
        .unwrap(),
        spinner_standalone: Regex::new(
            r"(?i)^\s*(?:thinking|working|generating|loading|connecting|starting)(?:\.{2,}|…)\s*\d*\s*$",
        )
        .unwrap(),
        hours_remaining: Regex::new(r"(?i)\b\d+:\d+\s*/\s*\d+:\d+\s+hours\s+remaining\b").unwrap(),
        streak: Regex::new(r"(?i)\b\d+\s+days?\s+streak\b").unwrap(),
        header_bar: Regex::new(r"(?i)^(?:efficient|balanced|fast|smart|max|deep|auto)\s*·\s*[~./]")
            .unwrap(),
        chat_new_chat: Regex::new(r"(?i)\bchat\s*:\s*new\s+chat\b").unwrap(),
        status_quota: Regex::new(
            r"(?i)(?:\b\d+[hms]\s+left\s*[·•|]|\b\d+(?:\.\d+)?[kmb]\s*\(\d+%\)|\b\d+[hms]\s+left\b.*\bend\s+session\b)",
        )
        .unwrap(),
        feedback_dur: Regex::new(r"(?i)\b\d+[sm]\b").unwrap(),
        leading_border: Regex::new(r"^\s*[│┃║]\s?").unwrap(),
        trailing_border: Regex::new(r"(?:\s+[│┃║█▐▌░▒▓]|[│┃║])\s*$").unwrap(),
        trailing_border_strict: Regex::new(r"(?:\s+[│┃║]|[│┃║])\s*$").unwrap(),
        prompt_prefix: Regex::new(
            r"(?i)^(?:[>❯›»$]\s*|(?:you|user)\s*:\s*|\[\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\]\s*)+",
        )
        .unwrap(),
        prompt_timestamp_tail: Regex::new(r"(?i)\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\s*$")
            .unwrap(),
        tool_arg_path: Regex::new(r#"(?:\.[A-Za-z0-9]|[/\\~*$`"'_-]|\.\.\.|…)"#).unwrap(),
    })
}

fn new_vt100_parser() -> vt100::Parser {
    let rows = NonZeroU16::new(DEFAULT_PTY_ROWS).expect("DEFAULT_PTY_ROWS must be non-zero");
    let cols = NonZeroU16::new(DEFAULT_PTY_COLS).expect("DEFAULT_PTY_COLS must be non-zero");
    vt100::Parser::new(rows, cols, VT100_SCROLLBACK_CAPACITY)
}

fn truncate_tail_utf8(s: &str, max_bytes: usize) -> String {
    if s.len() <= max_bytes {
        return s.to_string();
    }
    let start = s.len() - max_bytes;
    let safe_start = s
        .char_indices()
        .find(|(i, _)| *i >= start)
        .map(|(i, _)| i)
        .unwrap_or(0);
    s[safe_start..].to_string()
}

pub struct Orchestrator {
    busy: Arc<Mutex<bool>>,
    cancel_flag: Arc<AtomicBool>,
    active_primary_pty: Arc<Mutex<Option<String>>>,
}

impl Orchestrator {
    pub fn new() -> Self {
        Self {
            busy: Arc::new(Mutex::new(false)),
            cancel_flag: Arc::new(AtomicBool::new(false)),
            active_primary_pty: Arc::new(Mutex::new(None)),
        }
    }

    /// Deterministic complexity classifier owned by Stroke (no fragile marker scraping).
    pub fn is_likely_complex(prompt: &str, attachments: &[SavedAttachment]) -> bool {
        if !attachments.is_empty() {
            return true;
        }
        let lower = prompt.to_lowercase();
        if prompt.trim().len() > 220 {
            return true;
        }
        let build_verbs = [
            "build ", "create ", "implement", "refactor", "fix ", "debug", "architect",
            "design ", "add a ", "make a ", "write a ", "audit", "optimize", "migrate",
        ];
        let domain_nouns = [
            "roblox", "blender", "unity", "godot", "unreal", "game", "vfx", "animation",
            "rig", "system", "datastore", "combat", "inventory", "ui", "hud", "script",
            "shader", "map", "level", "multi-file", "backend", "api", "mcp", "pipeline",
            "repo", "project", "feature", "module", "boss", "enemy", "physics",
        ];
        let verb_hit = build_verbs.iter().any(|v| lower.contains(v));
        let noun_hits = domain_nouns.iter().filter(|n| lower.contains(*n)).count();
        (verb_hit && noun_hits >= 1) || noun_hits >= 2
    }

    pub fn cancel_active(&self, pty: &PtyManager) {
        self.cancel_flag.store(true, Ordering::SeqCst);
        if let Some(pty_id) = self.active_primary_pty.lock().clone() {
            // Send Ctrl+C to interrupt the running CLI turn honestly
            let _ = pty.write(&pty_id, "\x03");
        }
    }

    fn format_attachments(attachments: &[SavedAttachment]) -> String {
        if attachments.is_empty() {
            return String::new();
        }
        let mut lines = vec!["\nAttached context:".to_string()];
        for att in attachments {
            lines.push(format!("- [{}] {} -> {}", att.kind, att.name, att.path));
        }
        lines.join("\n")
    }

    /// Strips ANSI escape sequences and leaked OpenTUI queries while preserving markdown
    /// newlines, indentation, and fenced code blocks.
    fn strip_ansi_preserve_markdown(raw: &str) -> String {
        let re = ansi_regexes();
        let s = re.osc.replace_all(raw, "");
        let s = re.dcs.replace_all(&s, "");
        let s = re.csi.replace_all(&s, "");
        let s = re.esc.replace_all(&s, "");
        let s = re.opentui.replace_all(&s, "");
        let s = re.orphan_sgr.replace_all(&s, "");

        let normalized = s
            .replace("\r\n", "\n")
            .replace('\r', "\n")
            .chars()
            .filter(|c| *c == '\n' || *c == '\t' || !c.is_control())
            .collect::<String>();

        let mut out: Vec<String> = Vec::new();
        let mut prev_blank = true;
        for line in normalized.lines() {
            let trimmed_end = line.trim_end().to_string();
            if trimmed_end.is_empty() {
                if !prev_blank {
                    out.push(String::new());
                }
                prev_blank = true;
            } else {
                out.push(trimmed_end);
                prev_blank = false;
            }
        }
        while out.last().is_some_and(String::is_empty) {
            out.pop();
        }
        out.join("\n")
    }

    fn is_fence_line(line: &str) -> bool {
        let trimmed = line.trim_start();
        trimmed.starts_with("```") || trimmed.starts_with("~~~")
    }

    fn clean_display_line(raw_line: &str, in_code_block: bool) -> String {
        let re = freebuff_regexes();
        let no_left = re.leading_border.replace(raw_line, "");
        let no_right = if in_code_block {
            re.trailing_border_strict.replace(&no_left, "")
        } else {
            re.trailing_border.replace(&no_left, "")
        };
        no_right.trim_end().to_string()
    }

    fn is_directory_picker(cleaned: &str) -> bool {
        let lower = cleaned.to_lowercase();
        lower.contains("navigate to your project folder")
            || lower.contains("select project directory")
    }

    fn is_auth_required_screen(cleaned: &str) -> bool {
        let lower = cleaned.to_lowercase();
        lower.contains("freebuff login")
            || lower.contains("device code")
            || lower.contains("sign in to continue")
            || lower.contains("open browser to login")
            || lower.contains("login with freebuff")
    }

    fn is_starting_session_line(line: &str) -> bool {
        let lower = line.trim().to_lowercase();
        lower.contains("starting your model session")
            || lower.contains("your message is saved")
            || lower.contains("esc: back to draft")
    }

    fn is_idle_composer_line(line: &str) -> bool {
        let lower = line.trim().to_lowercase();
        lower.contains("enter a coding task")
            || lower.contains("ask freebuff")
            || lower.contains("type a message")
    }

    fn is_add_to_task_line(line: &str) -> bool {
        line.trim().to_lowercase().contains("add to the current task")
    }

    fn is_feedback_footer_line(line: &str) -> bool {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return false;
        }
        let re = freebuff_regexes();
        let has_copy = trimmed.contains('⎘');
        let has_votes = trimmed.contains('△') || trimmed.contains('▽');
        if has_copy && (has_votes || trimmed.contains('•') || re.feedback_dur.is_match(trimmed)) {
            return true;
        }
        if has_votes && re.feedback_dur.is_match(trimmed) {
            let alpha_count = trimmed.chars().filter(|c| c.is_ascii_alphabetic()).count();
            if alpha_count <= 3 {
                return true;
            }
        }
        false
    }

    fn extract_trace_text(line: &str) -> Option<String> {
        let trimmed = line.trim();
        let rest = trimmed
            .strip_prefix('•')
            .or_else(|| trimmed.strip_prefix('●'))
            .or_else(|| trimmed.strip_prefix('◦'))
            .or_else(|| trimmed.strip_prefix('▸'))
            .or_else(|| trimmed.strip_prefix('▾'))
            .or_else(|| trimmed.strip_prefix('‣'))
            .or_else(|| trimmed.strip_prefix('∙'))?
            .trim();
        if rest.is_empty() {
            return None;
        }
        let lower = rest.to_lowercase();

        if lower == "thinking"
            || lower.starts_with("thinking...")
            || lower.starts_with("thinking…")
            || lower.starts_with("thinking ...")
            || lower.starts_with("thinking …")
            || lower.starts_with("thinking:")
            || lower.starts_with("thought for ")
            || lower == "reasoning"
            || lower.starts_with("reasoning...")
            || lower.starts_with("reasoning…")
        {
            return Some(rest.to_string());
        }

        let (verb, arg) = match rest.split_once(char::is_whitespace) {
            Some((v, a)) => (v.to_lowercase(), a.trim()),
            None => (lower.clone(), ""),
        };

        let exact_tool_names = [
            "read_files",
            "read_file",
            "write_file",
            "str_replace",
            "edit_file",
            "run_terminal_command",
            "code_search",
            "find_files",
            "list_directory",
            "web_search",
            "fetch_url",
            "read_url",
            "delete_file",
            "patch_file",
            "glob",
            "grep",
            "ls",
        ];
        if exact_tool_names.contains(&verb.as_str()) {
            return Some(rest.to_string());
        }

        let always_tool_verbs = [
            "bash",
            "shell",
            "terminal",
            "exec",
            "executing",
            "cat",
            "stat",
            "diff",
            "calling",
            "tool",
            "reading",
            "writing",
            "editing",
            "running",
            "searching",
            "listing",
            "fetching",
            "inspecting",
            "viewing",
        ];
        if always_tool_verbs.contains(&verb.as_str()) && rest.len() <= 160 {
            return Some(rest.to_string());
        }

        let path_tool_verbs = [
            "read", "write", "edit", "update", "create", "delete", "remove", "patch", "move",
            "rename", "run", "list", "search", "find", "fetch", "inspect", "view",
        ];
        if path_tool_verbs.contains(&verb.as_str()) {
            let re = freebuff_regexes();
            if arg.is_empty()
                || arg == "."
                || arg == ".."
                || (rest.len() <= 160 && re.tool_arg_path.is_match(arg))
            {
                return Some(rest.to_string());
            }
        }

        None
    }

    fn is_active_spinner_line(line: &str) -> bool {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return false;
        }
        let re = freebuff_regexes();
        if re.braille_spinner.is_match(trimmed) {
            return true;
        }
        if re.spinner_token.is_match(trimmed) {
            return true;
        }
        if Self::extract_trace_text(trimmed).is_some() {
            return false;
        }
        re.spinner_standalone.is_match(trimmed)
    }

    fn is_decorative_border_line(line: &str) -> bool {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return false;
        }
        !trimmed.chars().any(|c| c.is_alphanumeric())
            && trimmed.chars().all(|c| {
                c.is_whitespace()
                    || matches!(
                        c,
                        '─' | '│'
                            | '┌'
                            | '┐'
                            | '└'
                            | '┘'
                            | '├'
                            | '┤'
                            | '┬'
                            | '┴'
                            | '┼'
                            | '╭'
                            | '╮'
                            | '╯'
                            | '╰'
                            | '═'
                            | '║'
                            | '╔'
                            | '╗'
                            | '╚'
                            | '╝'
                            | '━'
                            | '┃'
                            | '█'
                            | '▀'
                            | '▄'
                            | '▌'
                            | '▐'
                            | '░'
                            | '▒'
                            | '▓'
                            | '•'
                            | '·'
                            | '-'
                            | '_'
                            | '='
                    )
            })
    }

    fn is_freebuff_chrome_line(line: &str) -> bool {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return false;
        }
        let lower = trimmed.to_lowercase();
        let re = freebuff_regexes();

        if Self::is_starting_session_line(trimmed)
            || Self::is_idle_composer_line(trimmed)
            || Self::is_add_to_task_line(trimmed)
            || Self::is_feedback_footer_line(trimmed)
            || Self::is_active_spinner_line(trimmed)
            || Self::is_decorative_border_line(trimmed)
        {
            return true;
        }

        let chrome_substrings = [
            "every streak day earns xp",
            "earns xp toward rewards",
            "refer friends",
            "copy invite link",
            "have an api key?",
            "use it in freebuff",
            "freebuff.com",
            "/model to change",
            "(/ for commands)",
            "press ctrl",
            "ctrl+c",
            "shift+tab",
            "navigate to your project folder",
            "select project directory",
            "opentui-notifications",
            "capabilities66",
            "1337;capabilities",
            "99;i=opentui",
        ];
        if chrome_substrings.iter().any(|s| lower.contains(s)) {
            return true;
        }

        if re.hours_remaining.is_match(trimmed)
            || re.streak.is_match(trimmed)
            || re.header_bar.is_match(trimmed)
            || re.chat_new_chat.is_match(trimmed)
            || re.status_quota.is_match(trimmed)
        {
            return true;
        }

        if matches!(
            lower.as_str(),
            "session active" | "learn more" | "end session" | "✕ end session" | "× end session"
                | "open" | "| open |"
        ) {
            return true;
        }

        if lower.contains("end session") && (trimmed.contains('✕') || trimmed.contains('×')) {
            return true;
        }

        false
    }

    fn normalize_for_match(s: &str) -> String {
        s.split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .to_lowercase()
    }

    fn strip_prompt_chrome(line: &str) -> String {
        let re = freebuff_regexes();
        let trimmed = line.trim();
        let no_prefix = re.prompt_prefix.replace(trimmed, "");
        let no_ts = re.prompt_timestamp_tail.replace(&no_prefix, "");
        Self::normalize_for_match(&no_ts)
    }

    fn line_matches_prompt_fragment(line: &str, fragment_norm: &str, allow_substring: bool) -> bool {
        if fragment_norm.is_empty() {
            return false;
        }
        let line_norm = Self::strip_prompt_chrome(line);
        if line_norm.is_empty() {
            return false;
        }
        if line_norm == fragment_norm {
            return true;
        }
        if allow_substring && fragment_norm.len() >= 6 && line_norm.contains(fragment_norm) {
            return line_norm.len() <= fragment_norm.len() + 24;
        }
        if allow_substring && fragment_norm.len() > 40 && line_norm.len() >= 24 {
            if fragment_norm.starts_with(&line_norm) {
                return true;
            }
            let prefix_len = fragment_norm
                .char_indices()
                .nth(32)
                .map(|(i, _)| i)
                .unwrap_or(fragment_norm.len());
            if line_norm.contains(&fragment_norm[..prefix_len]) {
                return true;
            }
        }
        false
    }

    fn prompt_fragments(prompt: &str) -> Vec<String> {
        prompt
            .lines()
            .map(Self::normalize_for_match)
            .filter(|l| !l.is_empty())
            .collect()
    }

    fn is_prompt_continuation_line(line: &str, fragments: &[String]) -> bool {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return false;
        }
        let lower = trimmed.to_lowercase();
        if lower == "attached context:" || lower.starts_with("- [") && lower.contains(" -> ") {
            return true;
        }
        fragments.iter().any(|frag| {
            let allow_sub = frag.len() >= 6;
            Self::line_matches_prompt_fragment(trimmed, frag, allow_sub)
        })
    }

    fn non_chrome_lines(lines: &[String]) -> Vec<String> {
        let mut out = Vec::new();
        let mut in_code_block = false;
        for l in lines {
            if Self::is_fence_line(l) {
                in_code_block = !in_code_block;
                out.push(l.clone());
                continue;
            }
            if in_code_block {
                out.push(l.clone());
                continue;
            }
            if !l.trim().is_empty()
                && !Self::is_freebuff_chrome_line(l)
                && Self::extract_trace_text(l).is_none()
            {
                out.push(Self::normalize_for_match(l));
            }
        }
        out
    }

    fn dedent_lines(lines: Vec<String>) -> Vec<String> {
        let min_indent = lines
            .iter()
            .filter(|l| !l.trim().is_empty())
            .map(|l| l.chars().take_while(|c| *c == ' ').count())
            .min()
            .unwrap_or(0);
        if min_indent == 0 {
            return lines;
        }
        lines
            .into_iter()
            .map(|l| {
                if l.trim().is_empty() {
                    String::new()
                } else {
                    let drop_bytes = l
                        .char_indices()
                        .nth(min_indent)
                        .map(|(i, _)| i)
                        .unwrap_or(l.len());
                    l[drop_bytes..].to_string()
                }
            })
            .collect()
    }

    fn build_clean_screen_lines(raw_text: &str) -> Vec<String> {
        let normalized = Self::strip_ansi_preserve_markdown(raw_text);
        let mut out = Vec::with_capacity(64);
        let mut in_code_block = false;
        for raw_line in normalized.lines() {
            let cleaned = Self::clean_display_line(raw_line, in_code_block);
            if Self::is_fence_line(&cleaned) {
                in_code_block = !in_code_block;
            }
            out.push(cleaned);
        }
        out
    }

    fn extract_freebuff_turn(
        screen_text: &str,
        prompt: &str,
        baseline_text: &str,
    ) -> FreebuffTurnView {
        let screen_lines = Self::build_clean_screen_lines(screen_text);
        let baseline_lines = if baseline_text.trim().is_empty() {
            Vec::new()
        } else {
            Self::build_clean_screen_lines(baseline_text)
        };

        let joined_screen = screen_lines.join("\n");
        let is_directory_picker = Self::is_directory_picker(&joined_screen);

        let has_idle_composer = screen_lines.iter().any(|l| Self::is_idle_composer_line(l));
        let has_add_to_task = screen_lines.iter().any(|l| Self::is_add_to_task_line(l));
        let has_starting_session = screen_lines
            .iter()
            .any(|l| Self::is_starting_session_line(l));

        let fragments = Self::prompt_fragments(prompt);
        let non_prompt_screen = screen_lines
            .iter()
            .filter(|l| !Self::is_prompt_continuation_line(l, &fragments))
            .map(String::as_str)
            .collect::<Vec<_>>()
            .join("\n");
        let is_auth_required = Self::is_auth_required_screen(&non_prompt_screen);
        let head_frag = fragments.first().map(String::as_str).unwrap_or("");
        let tail_frag = fragments.last().map(String::as_str).unwrap_or("");

        // Locate all prompt-line matches in current screen and baseline so multi-turn chats
        // (including repeated identical prompts) anchor strictly to the newest turn.
        let find_prompt_matches = |lines: &[String]| -> Vec<usize> {
            if fragments.is_empty() {
                return Vec::new();
            }
            let head_hits: Vec<usize> = lines
                .iter()
                .enumerate()
                .filter(|(_, l)| {
                    !Self::is_freebuff_chrome_line(l)
                        && Self::line_matches_prompt_fragment(l, head_frag, head_frag.len() >= 6)
                })
                .map(|(i, _)| i)
                .collect();
            if !head_hits.is_empty() {
                return head_hits;
            }
            if tail_frag != head_frag && tail_frag.len() >= 6 {
                return lines
                    .iter()
                    .enumerate()
                    .filter(|(_, l)| {
                        !Self::is_freebuff_chrome_line(l)
                            && Self::line_matches_prompt_fragment(l, tail_frag, true)
                    })
                    .map(|(i, _)| i)
                    .collect();
            }
            Vec::new()
        };

        let screen_prompt_hits = find_prompt_matches(&screen_lines);
        let baseline_prompt_hits = find_prompt_matches(&baseline_lines);

        let baseline_non_chrome = Self::non_chrome_lines(&baseline_lines);
        let screen_non_chrome = Self::non_chrome_lines(&screen_lines);

        let turn_start: Option<usize> = if let Some(&last_prompt_idx) = screen_prompt_hits.last() {
            // Advance past any wrapped/multi-line prompt continuation rows.
            let mut after_prompt = last_prompt_idx + 1;
            while after_prompt < screen_lines.len()
                && Self::is_prompt_continuation_line(&screen_lines[after_prompt], &fragments)
            {
                after_prompt += 1;
            }

            if !baseline_lines.is_empty()
                && screen_prompt_hits.len() <= baseline_prompt_hits.len()
                && !baseline_prompt_hits.is_empty()
            {
                // Same or fewer prompt occurrences as baseline — check whether content after
                // the prompt actually changed (e.g. old turn scrolled off on identical prompt).
                let base_after_start = baseline_prompt_hits
                    .last()
                    .map(|i| {
                        let mut j = i + 1;
                        while j < baseline_lines.len()
                            && Self::is_prompt_continuation_line(&baseline_lines[j], &fragments)
                        {
                            j += 1;
                        }
                        j
                    })
                    .unwrap_or(0);
                let cur_slice = Self::non_chrome_lines(&screen_lines[after_prompt..]);
                let base_slice = Self::non_chrome_lines(&baseline_lines[base_after_start..]);
                if cur_slice == base_slice {
                    None
                } else {
                    Some(after_prompt)
                }
            } else {
                Some(after_prompt)
            }
        } else if baseline_non_chrome.is_empty() {
            Some(0)
        } else if screen_non_chrome == baseline_non_chrome {
            // Screen still shows only the previous turn — wait for new output.
            None
        } else {
            // Prompt wasn't matched (e.g. scrolled or reformatted); anchor after the last line
            // shared with the end of the previous turn's non-chrome content.
            let base_last = baseline_non_chrome.last().map(String::as_str);
            let anchor = base_last.and_then(|target| {
                screen_lines
                    .iter()
                    .rposition(|l| {
                        !l.trim().is_empty()
                            && !Self::is_freebuff_chrome_line(l)
                            && Self::extract_trace_text(l).is_none()
                            && Self::normalize_for_match(l) == target
                    })
                    .map(|idx| idx + 1)
            });
            Some(anchor.unwrap_or(0))
        };

        let mut trace_lines: Vec<String> = Vec::new();
        let mut reply_lines: Vec<String> = Vec::new();
        let mut feedback_pos_in_screen: Option<usize> = None;
        let mut in_code_block = false;

        if let Some(start) = turn_start {
            for (offset, line) in screen_lines[start..].iter().enumerate() {
                let abs_idx = start + offset;
                if Self::is_fence_line(line) {
                    in_code_block = !in_code_block;
                    reply_lines.push(line.clone());
                    continue;
                }
                if in_code_block {
                    reply_lines.push(line.clone());
                    continue;
                }
                if line.trim().is_empty() {
                    if !reply_lines.is_empty() && reply_lines.last().is_some_and(|l| !l.is_empty()) {
                        reply_lines.push(String::new());
                    }
                    continue;
                }
                if Self::is_feedback_footer_line(line) {
                    if reply_lines.iter().any(|l| !l.trim().is_empty()) {
                        feedback_pos_in_screen = Some(abs_idx);
                    }
                    continue;
                }
                if let Some(trace) = Self::extract_trace_text(line) {
                    if trace_lines.last().map(String::as_str) != Some(trace.as_str()) {
                        trace_lines.push(trace);
                    }
                    continue;
                }
                if Self::is_freebuff_chrome_line(line) {
                    continue;
                }
                // Skip exact duplicate consecutive prose lines from TUI redraw glitches
                if reply_lines.last().map(|l| l.as_str()) != Some(line.as_str()) {
                    reply_lines.push(line.clone());
                }
            }
        }

        while reply_lines.first().is_some_and(|l| l.trim().is_empty()) {
            reply_lines.remove(0);
        }
        while reply_lines.last().is_some_and(|l| l.trim().is_empty()) {
            reply_lines.pop();
        }
        let dedented_reply = Self::dedent_lines(reply_lines);
        let reply = truncate_tail_utf8(&dedented_reply.join("\n"), 16_000);

        let turn_slice: &[String] = match turn_start {
            Some(start) => &screen_lines[start..],
            None => &[],
        };
        let bottom_start = screen_lines.len().saturating_sub(4);
        let bottom_slice = &screen_lines[bottom_start..];

        let has_spinner_active = if let Some(fb_idx) = feedback_pos_in_screen {
            screen_lines[fb_idx + 1..]
                .iter()
                .any(|l| Self::is_active_spinner_line(l))
        } else {
            turn_slice.iter().any(|l| Self::is_active_spinner_line(l))
                || bottom_slice.iter().any(|l| Self::is_active_spinner_line(l))
        };

        let turn_settled = has_idle_composer && feedback_pos_in_screen.is_some();
        let starting_active = if let Some(fb_idx) = feedback_pos_in_screen {
            screen_lines[fb_idx + 1..]
                .iter()
                .any(|l| Self::is_starting_session_line(l))
                || (!has_idle_composer && has_starting_session)
        } else {
            has_starting_session && !turn_settled
        };

        let has_active_indicator = has_add_to_task || has_spinner_active || starting_active;
        let has_trace_activity = !trace_lines.is_empty();
        let turn_complete = !has_active_indicator
            && !reply.is_empty()
            && (has_idle_composer || feedback_pos_in_screen.is_some());

        // Build clean Activity drawer contents: extracted trace lines + latest clean screen snapshot.
        let mut activity_parts: Vec<String> = Vec::new();
        if !trace_lines.is_empty() {
            let trace_block = trace_lines
                .iter()
                .map(|t| format!("• {t}"))
                .collect::<Vec<_>>()
                .join("\n");
            activity_parts.push(format!("Trace:\n{trace_block}"));
        }
        let compact_screen: Vec<&str> = screen_lines
            .iter()
            .map(|l| l.trim_end())
            .filter(|l| !l.trim().is_empty() && !Self::is_decorative_border_line(l))
            .collect();
        if !compact_screen.is_empty() {
            let screen_block = compact_screen.join("\n");
            if !activity_parts.is_empty() {
                activity_parts.push(format!("--- Screen ---\n{screen_block}"));
            } else {
                activity_parts.push(screen_block);
            }
        }
        let activity = truncate_tail_utf8(&activity_parts.join("\n\n"), 3_200);

        FreebuffTurnView {
            reply,
            activity,
            turn_complete,
            is_auth_required,
            is_directory_picker,
            has_active_indicator,
            has_trace_activity,
        }
    }

    fn build_peer_brief(
        agent_id: &str,
        role: &str,
        user_prompt: &str,
        a2a_url: &str,
        att_block: &str,
    ) -> String {
        format!(
            "Stroke A2A team task — you are peer `{agent_id}` ({role}).\nShared A2A Hub HTTP API: {a2a_url} (GET {a2a_url}/api/snapshot, POST {a2a_url}/api/messages, POST {a2a_url}/api/tasks).\nCoordinate cleanly with the other active peers and focus on your specialty without duplicating edits.\n\nGoal:\n{user_prompt}{att_block}"
        )
    }

    async fn run_headless_fallback(
        prompt: &str,
        cwd: &str,
        app_data_dir: &Path,
        cancel_flag: &AtomicBool,
    ) -> Option<(String, String)> {
        let extra_env = to_env_map(&load_api_keys(app_data_dir));
        let path_env = best_runtime_path();

        for (agent_id, bin_name, args) in [
            ("opencode", "opencode", vec!["run", "--auto", "--", prompt]),
            ("kilo", "kilo", vec!["run", "--auto", "--", prompt]),
        ] {
            if cancel_flag.load(Ordering::SeqCst) {
                return None;
            }
            let Some(bin) = find_binary(bin_name) else {
                continue;
            };
            let mut cmd = tokio::process::Command::new(bin);
            cmd.args(&args)
                .env("PATH", &path_env)
                .env("NO_COLOR", "1")
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::piped())
                .kill_on_drop(true);
            if Path::new(cwd).is_dir() {
                cmd.current_dir(cwd);
            }
            for (k, v) in &extra_env {
                cmd.env(k, v);
            }
            let child = match cmd.spawn() {
                Ok(c) => c,
                Err(_) => continue,
            };
            let deadline = tokio::time::Instant::now() + Duration::from_secs(90);
            let out_opt = {
                let wait_fut = child.wait_with_output();
                tokio::pin!(wait_fut);
                loop {
                    if cancel_flag.load(Ordering::SeqCst) {
                        return None;
                    }
                    if tokio::time::Instant::now() >= deadline {
                        break None;
                    }
                    tokio::select! {
                        res = &mut wait_fut => break res.ok(),
                        _ = tokio::time::sleep(Duration::from_millis(250)) => {}
                    }
                }
            };
            let Some(out) = out_opt else {
                continue;
            };
            let raw = String::from_utf8_lossy(&out.stdout).to_string();
            let cleaned = Self::strip_ansi_preserve_markdown(&raw);
            if out.status.success() && !cleaned.trim().is_empty() {
                return Some((agent_id.to_string(), cleaned));
            }
        }
        None
    }

    #[allow(clippy::too_many_arguments)]
    pub async fn submit_request(
        &self,
        app: AppHandle,
        pty: Arc<PtyManager>,
        a2a: Arc<A2AManager>,
        app_data_dir: &Path,
        resource_dir: &Path,
        cwd: String,
        a2a_port: u16,
        message_id: String,
        prompt: String,
        routing_mode: String,
        attachments: Vec<SavedAttachment>,
    ) -> Result<ChatRouteResult, String> {
        {
            let mut b = self.busy.lock();
            if *b {
                return Err(
                    "An agent turn is already running. Click Stop first to send a new request."
                        .into(),
                );
            }
            *b = true;
        }
        self.cancel_flag.store(false, Ordering::SeqCst);

        let busy_guard = Arc::clone(&self.busy);
        let cancel_flag = Arc::clone(&self.cancel_flag);
        let active_pty_ref = Arc::clone(&self.active_primary_pty);
        let a2a_url = format!("http://127.0.0.1:{a2a_port}");
        let att_block = Self::format_attachments(&attachments);

        // Deterministic routing owned by Stroke (never relies on scraping special markers!)
        let escalated = match routing_mode.as_str() {
            "team" => true,
            "solo" => false,
            _ => Self::is_likely_complex(&prompt, &attachments),
        };

        // Ensure Freebuff PTY runs in a real project directory (never bare ~) so it skips the folder picker
        let effective_cwd = {
            let home = dirs::home_dir().map(|p| p.to_string_lossy().to_string());
            if cwd.trim().is_empty() || home.as_deref() == Some(cwd.trim_end_matches('/')) {
                let fallback = crate::state::default_workspace_dir();
                fallback.to_string_lossy().to_string()
            } else {
                cwd
            }
        };

        let fb_pty = match pty.find_running_agent("freebuff") {
            Some(existing) => existing,
            None => match pty.spawn_agent_pty(
                &app,
                "freebuff",
                &effective_cwd,
                vec![],
                Some("Freebuff".into()),
            ) {
                Ok(spawned) => {
                    // Wait for OpenTUI startup queries to finish before writing the prompt
                    tokio::time::sleep(Duration::from_millis(2400)).await;
                    spawned
                }
                Err(e) => {
                    *busy_guard.lock() = false;
                    return Err(e);
                }
            },
        };
        *active_pty_ref.lock() = Some(fb_pty.id.clone());

        let mut active_agents = vec!["freebuff".to_string()];
        let mut a2a_active = false;

        if escalated {
            if a2a
                .ensure_started(&app, app_data_dir, resource_dir, a2a_port)
                .await
                .is_ok()
            {
                a2a_active = true;
                let _ = a2a
                    .patch_json(
                        a2a_port,
                        "/api/charter",
                        serde_json::json!({
                            "goal": prompt,
                            "targetWorkspace": effective_cwd,
                            "updatedBy": "stroke"
                        }),
                    )
                    .await;
                let _ = a2a
                    .post_json(
                        a2a_port,
                        "/api/tasks",
                        serde_json::json!({
                            "title": prompt.chars().take(72).collect::<String>(),
                            "description": format!("{prompt}{att_block}"),
                            "priority": "high",
                            "createdBy": "stroke"
                        }),
                    )
                    .await;
            }
            for (aid, role) in [
                ("opencode", "Multi-File Engineer & Reviewer"),
                ("freepi", "Systems & Game-Logic Peer"),
                ("kilo", "Architect & QA Verifier"),
            ] {
                let info = match pty.find_running_agent(aid) {
                    Some(i) => Ok(i),
                    None => pty.spawn_agent_pty(&app, aid, &effective_cwd, vec![], None),
                };
                if let Ok(i) = info {
                    tokio::time::sleep(Duration::from_millis(350)).await;
                    let brief = Self::build_peer_brief(aid, role, &prompt, &a2a_url, &att_block);
                    let wrapped_brief = format!("\x1b[200~{brief}\x1b[201~\r");
                    if pty.write(&i.id, &wrapped_brief).is_ok() {
                        active_agents.push(aid.to_string());
                    }
                }
            }
        }

        // Subscribe BEFORE reading history & writing to Freebuff so we never miss early output.
        let mut rx = pty.subscribe();
        let fb_prompt = if escalated {
            format!(
                "You are collaborating with {} via A2A Hub at {a2a_url}. Lead the plan, inspect files, and answer directly.\n\n{prompt}{att_block}",
                active_agents.join(", ")
            )
        } else {
            format!("{prompt}{att_block}")
        };

        let mut parser = new_vt100_parser();
        if let Ok(history) = pty.read_history_bytes(&fb_pty.id) {
            parser.process(&history);
        }
        let baseline_text = parser.screen().contents();

        // Send using bracketed paste so OpenTUI accepts multi-line prompts cleanly
        let wrapped = format!("\x1b[200~{fb_prompt}\x1b[201~\r");
        if let Err(e) = pty.write(&fb_pty.id, &wrapped) {
            *active_pty_ref.lock() = None;
            *busy_guard.lock() = false;
            return Err(e);
        }

        let _ = app.emit(
            "chat:stream",
            ChatStreamEvent {
                message_id: message_id.clone(),
                agent_id: "freebuff".into(),
                active_agents: active_agents.clone(),
                a2a_active,
                text: String::new(),
                raw_activity: if escalated {
                    format!("Dispatched to {} with A2A Hub.", active_agents.join(", "))
                } else {
                    "Sent to Freebuff.".into()
                },
                mode: if escalated {
                    "team".into()
                } else {
                    "simple".into()
                },
                escalated,
                auth_required: false,
                cancelled: false,
                done: false,
            },
        );

        let fb_id = fb_pty.id.clone();
        let msg_id = message_id.clone();
        let app_clone = app.clone();
        let pty_clone = Arc::clone(&pty);
        let fb_prompt_owned = fb_prompt.clone();
        let cwd_for_fallback = effective_cwd.clone();
        let app_data_for_fallback = app_data_dir.to_path_buf();
        let agents_owned = active_agents.clone();

        tauri::async_runtime::spawn(async move {
            let mut auth_required = false;
            let mut folder_picker_blocked = false;
            let mut cancelled = false;
            let mut saw_substantive_output = false;
            let mut saw_freebuff_activity = false;
            let mut last_emitted_text = String::new();
            let mut last_emitted_activity = String::new();
            let turn_started_at = tokio::time::Instant::now();
            let mut last_chunk_at = tokio::time::Instant::now();
            let mut last_spinner_at = tokio::time::Instant::now();
            let hard_deadline = turn_started_at + MAX_TURN_DURATION;

            loop {
                if cancel_flag.load(Ordering::SeqCst) {
                    cancelled = true;
                    break;
                }
                if tokio::time::Instant::now() >= hard_deadline {
                    break;
                }
                if !saw_substantive_output {
                    let elapsed = turn_started_at.elapsed();
                    let timeout_secs = if saw_freebuff_activity {
                        FREEBUFF_FIRST_RESPONSE_TIMEOUT_SECS
                    } else {
                        FREEBUFF_DEAD_TIMEOUT_SECS
                    };
                    if elapsed >= Duration::from_secs(timeout_secs) {
                        break;
                    }
                }
                if pty_clone.find_running_agent("freebuff").map(|s| s.id) != Some(fb_id.clone())
                    && saw_substantive_output
                {
                    break;
                }

                let received_chunk = match tokio::time::timeout(Duration::from_secs(1), rx.recv()).await
                {
                    Ok(Ok((id, _agent, chunk))) if id == fb_id => {
                        last_chunk_at = tokio::time::Instant::now();
                        parser.process(chunk.as_bytes());
                        true
                    }
                    Ok(Ok(_)) => continue,
                    Ok(Err(RecvError::Lagged(_))) => continue,
                    Ok(Err(RecvError::Closed)) => break,
                    Err(_) => false,
                };

                let screen_text = parser.screen().contents();
                let view = Self::extract_freebuff_turn(&screen_text, &fb_prompt_owned, &baseline_text);

                if view.has_active_indicator {
                    saw_freebuff_activity = true;
                    last_spinner_at = tokio::time::Instant::now();
                } else if view.has_trace_activity {
                    saw_freebuff_activity = true;
                }

                if !saw_substantive_output && view.is_auth_required && view.reply.is_empty() {
                    auth_required = true;
                    let _ = app_clone.emit(
                        "chat:stream",
                        ChatStreamEvent {
                            message_id: msg_id.clone(),
                            agent_id: "freebuff".into(),
                            active_agents: agents_owned.clone(),
                            a2a_active,
                            text: "Freebuff needs a brand-new OAuth sign-in before it can reply. Click **Complete Freebuff Sign-In** below, finish login in your browser/terminal, and resend your prompt.".into(),
                            raw_activity: view.activity,
                            mode: if escalated { "team".into() } else { "simple".into() },
                            escalated,
                            auth_required: true,
                            cancelled: false,
                            done: true,
                        },
                    );
                    break;
                }

                if !saw_substantive_output && view.is_directory_picker {
                    folder_picker_blocked = true;
                    break;
                }

                if !view.reply.is_empty() && (view.reply.len() > 12 || view.turn_complete) {
                    saw_substantive_output = true;
                }

                // Emit clean assistant prose only once real reply text exists; while still thinking,
                // keep `text` empty so the UI shows the calm pulsing indicator instead of TUI chrome.
                // Never wipe already-streamed prose/activity on a transient empty redraw frame.
                let next_text = if saw_substantive_output && view.reply.is_empty() {
                    last_emitted_text.clone()
                } else {
                    view.reply.clone()
                };
                let next_activity = if view.activity.is_empty() && !last_emitted_activity.is_empty()
                {
                    last_emitted_activity.clone()
                } else {
                    view.activity.clone()
                };
                if next_text != last_emitted_text || next_activity != last_emitted_activity {
                    last_emitted_text = next_text.clone();
                    last_emitted_activity = next_activity.clone();
                    let _ = app_clone.emit(
                        "chat:stream",
                        ChatStreamEvent {
                            message_id: msg_id.clone(),
                            agent_id: "freebuff".into(),
                            active_agents: agents_owned.clone(),
                            a2a_active,
                            text: next_text,
                            raw_activity: next_activity,
                            mode: if escalated {
                                "team".into()
                            } else {
                                "simple".into()
                            },
                            escalated,
                            auth_required: false,
                            cancelled: false,
                            done: false,
                        },
                    );
                }

                if saw_substantive_output && view.turn_complete {
                    break;
                }

                if !received_chunk
                    && saw_substantive_output
                    && !view.has_active_indicator
                    && last_chunk_at.elapsed() >= Duration::from_secs(POST_RESPONSE_IDLE_SECS)
                    && last_spinner_at.elapsed() >= Duration::from_secs(POST_RESPONSE_IDLE_SECS)
                {
                    break;
                }
            }

            if !auth_required {
                let final_screen = parser.screen().contents();
                let final_view =
                    Self::extract_freebuff_turn(&final_screen, &fb_prompt_owned, &baseline_text);
                let readable = final_view.reply;

                // If Freebuff TUI stalled or opened a folder picker, automatically run clean headless `opencode run` or `kilo run`!
                let mut final_agent = "freebuff".to_string();
                let mut final_agents = agents_owned.clone();
                let final_text: String;
                let mut final_activity = final_view.activity;

                if cancelled {
                    final_text = if readable.is_empty() {
                        "Stopped.".into()
                    } else {
                        format!("{readable}\n\n*(Stopped)*")
                    };
                } else if !readable.is_empty() && !folder_picker_blocked {
                    final_text = readable;
                } else {
                    let _ = app_clone.emit(
                        "chat:stream",
                        ChatStreamEvent {
                            message_id: msg_id.clone(),
                            agent_id: "opencode".into(),
                            active_agents: agents_owned.clone(),
                            a2a_active,
                            text: String::new(),
                            raw_activity: "Freebuff TUI returned no readable reply — switching to headless OpenCode/Kilo...".into(),
                            mode: if escalated { "team".into() } else { "simple".into() },
                            escalated,
                            auth_required: false,
                            cancelled: false,
                            done: false,
                        },
                    );
                    if let Some((agent_used, reply)) = Self::run_headless_fallback(
                        &fb_prompt_owned,
                        &cwd_for_fallback,
                        &app_data_for_fallback,
                        &cancel_flag,
                    )
                    .await
                    {
                        final_agent = agent_used.clone();
                        if escalated {
                            if !final_agents.contains(&agent_used) {
                                final_agents.push(agent_used.clone());
                            }
                        } else {
                            final_agents = vec![agent_used.clone()];
                        }
                        final_text = reply;
                        final_activity = format!(
                            "Freebuff TUI produced no readable reply (folder_picker={folder_picker_blocked}). Answered via headless `{agent_used} run`.\n{final_activity}"
                        );
                    } else if escalated {
                        final_text = format!(
                            "Team collaboration started across {}. Check live progress in Swarm Board or expand Activity.",
                            agents_owned.join(", ")
                        );
                    } else {
                        final_text = "No agent returned a readable response. Check OAuth status in Settings → Agents & OAuth or open Settings → Terminals.".into();
                    }
                }

                let _ = app_clone.emit(
                    "chat:stream",
                    ChatStreamEvent {
                        message_id: msg_id,
                        agent_id: final_agent,
                        active_agents: final_agents,
                        a2a_active,
                        text: final_text,
                        raw_activity: final_activity,
                        mode: if escalated {
                            "team".into()
                        } else {
                            "simple".into()
                        },
                        escalated,
                        auth_required: false,
                        cancelled,
                        done: true,
                    },
                );
            }

            *active_pty_ref.lock() = None;
            *busy_guard.lock() = false;
        });

        Ok(ChatRouteResult {
            message_id,
            mode: if escalated {
                "team".into()
            } else {
                "simple".into()
            },
            escalated,
            primary_agent: "freebuff".into(),
            active_agents,
            a2a_active,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn complexity_classifier_routes_simple_vs_complex_deterministically() {
        assert!(!Orchestrator::is_likely_complex(
            "What is a closure in Lua?",
            &[]
        ));
        assert!(Orchestrator::is_likely_complex(
            "Build a Roblox combat system with VFX",
            &[]
        ));
        assert!(Orchestrator::is_likely_complex(
            "Look at this",
            &[SavedAttachment {
                id: "1".into(),
                kind: "screen".into(),
                name: "screen.png".into(),
                path: "/tmp/screen.png".into(),
                preview_data_url: None,
            }]
        ));
    }

    #[test]
    fn strips_opentui_escapes_and_detects_folder_picker() {
        let noisy = "10;?11;?99;i=opentui-notifications:p=?;1337;Capabilities66;w=1; 66;s=2;\n\x1b[38;2;241;245;249m████\nNavigate to your project folder and press Open.\n[48;2;32;35;39m Select project directory...\n";
        let cleaned = Orchestrator::strip_ansi_preserve_markdown(noisy);
        assert!(!cleaned.contains("opentui-notifications"));
        assert!(!cleaned.contains("241;245;249m"));
        assert!(!cleaned.contains("48;2;32;35;39m"));
        assert!(Orchestrator::is_directory_picker(&cleaned));
    }

    #[test]
    fn vt100_replay_eliminates_duplicate_spinner_frames_and_mashed_words() {
        let mut parser = new_vt100_parser();
        assert_eq!(DEFAULT_PTY_ROWS, 34);
        assert_eq!(DEFAULT_PTY_COLS, 120);

        // Alternate screen + rapid spinner overwrites + cursor-forward spacing
        parser.process(b"\x1b[?1049h\x1b[2J\x1b[1;1Hhi stroke");
        for i in 1..=8 {
            let frame = format!("\x1b[3;1H\x1b[2Kthinking...{i}");
            parser.process(frame.as_bytes());
        }
        for i in 1..=10 {
            let frame = format!("\x1b[3;1H\x1b[2Kworking...{i}");
            parser.process(frame.as_bytes());
        }
        // Partial overwrite on line 3 (no full-screen clear yet)
        parser.process(b"\x1b[3;1H\x1b[K\xe2\x80\xa2 Thinking ...");
        assert!(!parser.screen().contents().contains("working..."));
        // Full clear + final frame using explicit cursor positioning to avoid mashed words
        parser.process(
            b"\x1b[2J\x1b[1;1Hhi stroke\
              \x1b[3;1H\xe2\x80\xa2 Thinking ...\
              \x1b[4;1H\xe2\x80\xa2 Read .stroke/workspace.json\
              \x1b[6;1HHi! I'm Buffy, your coding\x1b[1Cagent. Checked the\x1b[1Cuser project workspace.json.\
              \x1b[8;1H\xe2\x8e\x98 \xe2\x80\xa2 18s \xe2\x80\xa2 \xe2\x96\xb3\xe2\x96\xbd\
              \x1b[10;1HEnter a coding task or / for commands",
        );

        let screen_text = parser.screen().contents();
        assert!(!screen_text.contains("thinking...1"));
        assert!(!screen_text.contains("working...1"));
        assert!(screen_text.contains("the user"));
        assert!(screen_text.contains("coding agent"));
        assert!(screen_text.contains("workspace.json"));

        let view = Orchestrator::extract_freebuff_turn(&screen_text, "hi stroke", "");
        assert_eq!(
            view.reply,
            "Hi! I'm Buffy, your coding agent. Checked the user project workspace.json."
        );
        assert!(view.activity.contains("Thinking ..."));
        assert!(view.activity.contains("Read .stroke/workspace.json"));
        assert!(view.turn_complete);
    }

    #[test]
    fn extracts_clean_reply_from_full_freebuff_screen_without_chrome() {
        let screen = "\
Starting your model session… Your message is saved. Esc: back to draft
5:00/5:00 hours remaining
1 day streak
Every streak day earns XP toward rewards
Refer friends → earn hours:
Copy invite link Learn More
Efficient · ~/StrokeProjects · /model to change · Chat:New chat
Session active
Have an API key? Use it in Freebuff Ad... freebuff.com

hi stroke
• Thinking ...
• Read .stroke/workspace.json

Hi! I'm Buffy, your coding agent. No project is open yet, so there is nothing to work on. Tell me what you want to build or fix. You can also point me to a folder.

⎘ • 18s • △▽
32m left · 50.9K (39%)                                                ✕ End session
Enter a coding task or / for commands
";
        let view = Orchestrator::extract_freebuff_turn(screen, "hi stroke", "");
        assert!(view.reply.contains("Hi! I'm Buffy, your coding agent."));
        assert!(view
            .reply
            .contains("No project is open yet, so there is nothing to work on."));
        for forbidden in [
            "Starting your model session",
            "5:00/5:00",
            "1 day streak",
            "Every streak day",
            "Refer friends",
            "Copy invite link",
            "Have an API key?",
            "freebuff.com",
            "Session active",
            "Efficient ·",
            "• Thinking",
            "workspace.json",
            "⎘",
            "△▽",
            "32m left",
            "End session",
            "Enter a coding task",
        ] {
            assert!(
                !view.reply.contains(forbidden),
                "reply leaked chrome line `{forbidden}`: {}",
                view.reply
            );
        }
        assert!(view.activity.contains("Thinking ..."));
        assert!(view.activity.contains("Read .stroke/workspace.json"));
        assert!(view.turn_complete);
    }

    #[test]
    fn in_progress_screen_returns_empty_reply_and_incomplete() {
        let screen = "\
Efficient · ~/StrokeProjects · /model to change · Chat:New chat
Session active
hi stroke
• Thinking ...
working...4
Add to the current task (/ for commands)
";
        let view = Orchestrator::extract_freebuff_turn(screen, "hi stroke", "");
        assert!(view.reply.is_empty(), "expected empty reply, got: {}", view.reply);
        assert!(!view.turn_complete);
        assert!(view.has_active_indicator);
        assert!(view.has_trace_activity);
        assert!(view.activity.contains("Thinking ..."));
    }

    #[test]
    fn strip_ansi_preserve_markdown_keeps_code_blocks_and_indentation() {
        let raw = "\x1b[1;36mHere is the fix:\x1b[0m\r\n\r\n```rust\r\nfn main() {\r\n    let x = 42;\r\n    println!(\"{x}\");\r\n}\r\n```\r\n\r\n\x1b]10;?\x07Done.\r\n";
        let cleaned = Orchestrator::strip_ansi_preserve_markdown(raw);
        let expected = "Here is the fix:\n\n```rust\nfn main() {\n    let x = 42;\n    println!(\"{x}\");\n}\n```\n\nDone.";
        assert_eq!(cleaned, expected);
    }

    #[test]
    fn multi_turn_extraction_isolates_latest_turn_only() {
        let turn1_screen = "\
Efficient · ~/StrokeProjects · /model to change · Chat:New chat
hi stroke
• Thinking ...
Hi! I'm Buffy, your coding agent.
⎘ • 18s • △▽
32m left · 50.9K (39%)
Enter a coding task or / for commands
";
        // Turn 2 before Freebuff updates the screen must NOT replay Turn 1's reply.
        let waiting = Orchestrator::extract_freebuff_turn(turn1_screen, "list my files", turn1_screen);
        assert!(waiting.reply.is_empty());
        assert!(!waiting.turn_complete);

        let turn2_screen = "\
Efficient · ~/StrokeProjects · /model to change · Chat:New chat
hi stroke
• Thinking ...
Hi! I'm Buffy, your coding agent.
⎘ • 18s • △▽
list my files
• List .
Found src/main.rs and Cargo.toml.
⎘ • 6s • △▽
31m left · 52.0K (40%)
Enter a coding task or / for commands
";
        let view = Orchestrator::extract_freebuff_turn(turn2_screen, "list my files", turn1_screen);
        assert_eq!(view.reply, "Found src/main.rs and Cargo.toml.");
        assert!(!view.reply.contains("I'm Buffy"));
        assert!(view.activity.contains("List ."));
        assert!(view.turn_complete);

        // Repeating the exact same prompt as Turn 1 still isolates Turn 2 cleanly.
        let repeated_unchanged =
            Orchestrator::extract_freebuff_turn(turn1_screen, "hi stroke", turn1_screen);
        assert!(repeated_unchanged.reply.is_empty());
        assert!(!repeated_unchanged.turn_complete);

        let repeated_turn2 = "\
Efficient · ~/StrokeProjects · /model to change · Chat:New chat
hi stroke
• Thinking ...
Hi! I'm Buffy, your coding agent.
⎘ • 18s • △▽
hi stroke
• Thinking ...
Welcome back! Ready to build.
⎘ • 4s • △▽
30m left · 53.0K (41%)
Enter a coding task or / for commands
";
        let view_repeat =
            Orchestrator::extract_freebuff_turn(repeated_turn2, "hi stroke", turn1_screen);
        assert_eq!(view_repeat.reply, "Welcome back! Ready to build.");
        assert!(!view_repeat.reply.contains("I'm Buffy"));
        assert!(view_repeat.turn_complete);
    }
}
