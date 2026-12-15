//! Middle-click recognition for new-window requests.
//!
//! Wry decides `NewWindowFeatures::foreground` from `GetKeyState(VK_MBUTTON)`
//! when WebView2 raises `NewWindowRequested`. A link opened with the middle
//! button raises that request after the button is released, so the state is
//! already up: the request looks like a plain click, and the new native tab
//! would come forward and take the person off the page they were reading.
//!
//! A low-level mouse hook keeps the presses that actually happened. It runs
//! on a dedicated thread with its own message loop: the hook is served by the
//! installing thread, and sharing the engine thread let WebView construction
//! for the opened tab starve mouse input (and made Windows drop the slow hook,
//! letting the next middle click steal focus again). Each press is queued so
//! rapid middle clicks still pair one-to-one with their delayed requests.
//! `new_tab_foreground` returns such a request to the background and leaves
//! every other gesture to wry, including Shift, which asks for the foreground.

use std::collections::VecDeque;
use std::sync::{mpsc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_SHIFT};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetMessageW, SetWindowsHookExW, HC_ACTION, MSG, WH_MOUSE_LL, WM_MBUTTONDOWN,
};

/// How long after a press a new-window request still belongs to that click.
/// WebView2 raises the request in the same input dispatch; the margin only
/// covers a busy main thread, and keeps an unrelated request from matching.
const GESTURE_WINDOW: Duration = Duration::from_millis(750);
/// Upper bound on presses waiting for their request; a person cannot issue
/// more than a couple of middle clicks before the message loop catches up.
const MAX_PENDING_PRESSES: usize = 16;

static TRACKING: OnceLock<()> = OnceLock::new();
static PRESSES: OnceLock<Mutex<VecDeque<Instant>>> = OnceLock::new();

fn presses() -> &'static Mutex<VecDeque<Instant>> {
    PRESSES.get_or_init(|| Mutex::new(VecDeque::new()))
}

/// Start observing mouse presses on a dedicated thread. The low-level hook is
/// served by the installing thread's message loop, so it is registered while
/// the view is built and before its page can be clicked. It stays installed
/// for the process.
pub(crate) fn ensure_tracking() {
    TRACKING.get_or_init(|| {
        let (ready, installed) = mpsc::sync_channel(1);
        let spawned = std::thread::Builder::new()
            .name("zephium-middle-click".into())
            .spawn(move || {
                let mut message = MSG::default();
                match unsafe { SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_hook), None, 0) } {
                    Ok(_) => {}
                    Err(error) => {
                        let _ = ready.send(Err(format!("{error}")));
                        return;
                    }
                }
                let _ = ready.send(Ok(()));
                while unsafe { GetMessageW(&mut message, None, 0, 0) }.as_bool() {}
            });
        match spawned {
            Ok(_) => match installed.recv() {
                Ok(Ok(())) => {}
                Ok(Err(error)) => eprintln!("engine: middle-click tracking unavailable: {error}"),
                Err(_) => eprintln!("engine: middle-click tracking thread stopped early"),
            },
            Err(error) => eprintln!("engine: middle-click tracking unavailable: {error}"),
        }
    });
}

unsafe extern "system" fn mouse_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 && wparam.0 as u32 == WM_MBUTTONDOWN {
        record_press(Instant::now());
    }
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

fn record_press(now: Instant) {
    let mut queue = presses()
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if queue.len() >= MAX_PENDING_PRESSES {
        queue.pop_front();
    }
    queue.push_back(now);
}

/// The `foreground` a new native tab keeps. Wry read the mouse state when the
/// request arrived; the queued middle press corrects a middle-click it read as
/// a plain click.
pub(crate) fn new_tab_foreground(foreground: bool) -> bool {
    let now = Instant::now();
    let middle_clicked = {
        let mut queue = presses()
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        take_middle_press(&mut queue, now)
    };
    effective_foreground(foreground, middle_clicked, shift_down())
}

fn take_middle_press(queue: &mut VecDeque<Instant>, now: Instant) -> bool {
    while queue
        .front()
        .is_some_and(|at| now.saturating_duration_since(*at) > GESTURE_WINDOW)
    {
        queue.pop_front();
    }
    queue.pop_front().is_some()
}

fn shift_down() -> bool {
    unsafe { (GetKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0 }
}

/// `middle_clicked` is this request's paired middle press. Shift keeps its
/// explicit request for the foreground.
fn effective_foreground(foreground: bool, middle_clicked: bool, shift: bool) -> bool {
    (shift || !middle_clicked) && foreground
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_middle_clicked_link_opens_in_the_background() {
        assert!(!effective_foreground(true, true, false));
    }

    #[test]
    fn a_shift_middle_click_keeps_the_requested_foreground() {
        assert!(effective_foreground(true, true, true));
    }

    #[test]
    fn a_plain_press_keeps_the_requested_foreground() {
        assert!(effective_foreground(true, false, false));
    }

    #[test]
    fn a_request_already_in_the_background_stays_there() {
        assert!(!effective_foreground(false, true, false));
    }

    #[test]
    fn rapid_middle_clicks_pair_with_their_requests_in_order() {
        let start = Instant::now();
        let mut queue = VecDeque::from([start, start + Duration::from_millis(10)]);
        assert!(take_middle_press(
            &mut queue,
            start + Duration::from_millis(500)
        ));
        assert!(take_middle_press(
            &mut queue,
            start + Duration::from_millis(520)
        ));
        assert!(!take_middle_press(
            &mut queue,
            start + Duration::from_millis(540)
        ));
    }

    #[test]
    fn a_stale_press_does_not_match_the_request() {
        let start = Instant::now();
        let mut queue = VecDeque::from([start]);
        assert!(!take_middle_press(
            &mut queue,
            start + GESTURE_WINDOW + Duration::from_millis(1)
        ));
    }

    #[test]
    fn a_request_without_a_mouse_press_keeps_wry_answer() {
        let start = Instant::now();
        let mut queue = VecDeque::new();
        assert!(!take_middle_press(&mut queue, start));
        assert!(effective_foreground(true, false, false));
    }
}
