//! Middle-click recognition for new-window requests.
//!
//! Wry decides `NewWindowFeatures::foreground` from `GetKeyState(VK_MBUTTON)`
//! when WebView2 raises `NewWindowRequested`. A link opened with the middle
//! button raises that request after the button is released, so the state is
//! already up: the request looks like a plain click, and the new native tab
//! would come forward and take the person off the page they were reading.
//!
//! A low-level mouse hook keeps the press that actually happened. It runs in
//! this process before the input reaches any window, so it needs no DLL and
//! still sees a click WebView2 takes in another process. `new_tab_foreground`
//! returns such a request to the background and leaves every other gesture to
//! wry, including Shift, which asks for the foreground.

use std::cell::Cell;
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_SHIFT};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, SetWindowsHookExW, HC_ACTION, WH_MOUSE_LL, WM_LBUTTONDOWN, WM_MBUTTONDOWN,
    WM_RBUTTONDOWN, WM_XBUTTONDOWN,
};

/// How long after a press a new-window request still belongs to that click.
/// WebView2 raises the request in the same input dispatch; the margin only
/// covers a busy main thread, and keeps an unrelated request from matching.
const GESTURE_WINDOW: Duration = Duration::from_millis(750);

thread_local! {
    /// The last mouse button press the person made.
    static LAST_PRESS: Cell<Option<(Instant, bool)>> = const { Cell::new(None) };
    static TRACKING: Cell<bool> = const { Cell::new(false) };
}

/// Start observing mouse presses. The low-level hook is served by this
/// thread's message loop, so it is registered while the view is built and
/// before its page can be clicked. It stays installed for the process.
pub(crate) fn ensure_tracking() {
    TRACKING.with(|tracking| {
        if tracking.get() {
            return;
        }
        match unsafe { SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_hook), None, 0) } {
            Ok(_) => tracking.set(true),
            Err(error) => eprintln!("engine: middle-click tracking unavailable: {error}"),
        }
    });
}

unsafe extern "system" fn mouse_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        let middle = match wparam.0 as u32 {
            WM_MBUTTONDOWN => Some(true),
            WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_XBUTTONDOWN => Some(false),
            _ => None,
        };
        if let Some(middle) = middle {
            LAST_PRESS.with(|press| press.set(Some((Instant::now(), middle))));
        }
    }
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

/// The `foreground` a new native tab keeps. Wry read the mouse state when the
/// request arrived; the tracked press corrects a middle-click it read as a
/// plain click.
pub(crate) fn new_tab_foreground(foreground: bool) -> bool {
    let now = Instant::now();
    let press = LAST_PRESS.with(Cell::take);
    effective_foreground(
        foreground,
        press.map(|(at, middle)| (middle, now.saturating_duration_since(at))),
        shift_down(),
    )
}

fn shift_down() -> bool {
    unsafe { (GetKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0 }
}

/// `press` is the last mouse press on this thread: the middle button, and how
/// long ago it happened. Shift keeps its explicit request for the foreground.
fn effective_foreground(foreground: bool, press: Option<(bool, Duration)>, shift: bool) -> bool {
    if !foreground || shift {
        return foreground;
    }
    let middle_clicked = press.is_some_and(|(middle, age)| middle && age <= GESTURE_WINDOW);
    foreground && !middle_clicked
}

#[cfg(test)]
mod tests {
    use super::*;

    const RECENT: Duration = Duration::from_millis(10);

    #[test]
    fn a_middle_clicked_link_opens_in_the_background() {
        assert!(!effective_foreground(true, Some((true, RECENT)), false));
    }

    #[test]
    fn a_shift_middle_click_keeps_the_requested_foreground() {
        assert!(effective_foreground(true, Some((true, RECENT)), true));
    }

    #[test]
    fn a_plain_press_keeps_the_requested_foreground() {
        assert!(effective_foreground(true, Some((false, RECENT)), false));
    }

    #[test]
    fn a_stale_press_does_not_match_the_request() {
        assert!(effective_foreground(
            true,
            Some((true, GESTURE_WINDOW + Duration::from_millis(1))),
            false
        ));
    }

    #[test]
    fn a_request_without_a_mouse_press_keeps_wry_answer() {
        assert!(effective_foreground(true, None, false));
    }

    #[test]
    fn a_request_already_in_the_background_stays_there() {
        assert!(!effective_foreground(false, Some((true, RECENT)), false));
    }
}
