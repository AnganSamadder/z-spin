//! A Wasm instance owns one visitor, including its search scratch and
//! fixed-size input buffers. No host imports by default. The optional
//! clock build accepts a single monotonic clock from the caller.
use crate::{Options, Search, View};
use std::cell::RefCell;
struct Port {
    row: [i32; 57],
    setting: [u8; 2048],
    result: Vec<i32>,
    search: Search,
    options: Options,
}
thread_local! {
    static PLAYER:RefCell<Port>=RefCell::new(Port{
        row:[0;57], setting:[0;2048],result:Vec::new(),
        search:Search::default(),options:Options::default(),
    });
}

#[no_mangle]
pub extern "C" fn settings() -> *mut u8 {
    PLAYER.with(|p| p.borrow_mut().setting.as_mut_ptr())
}
#[no_mangle]
pub extern "C" fn configure(len: usize) -> u32 {
    PLAYER.with(|p| {
        let mut p = p.borrow_mut();
        let Some(options) = p
            .setting
            .get(..len)
            .and_then(|s| std::str::from_utf8(s).ok())
            .and_then(Options::parse)
        else {
            return 0;
        };
        p.options = options;
        p.search = Search::default();
        p.result.clear();
        1
    })
}
#[no_mangle]
pub extern "C" fn position() -> *mut i32 {
    PLAYER.with(|p| p.borrow_mut().row.as_mut_ptr())
}
#[cfg(feature = "clock")]
#[link(wasm_import_module = "timing")]
extern "C" {
    fn now_ms() -> f64;
}

#[cfg(feature = "clock")]
#[no_mangle]
pub extern "C" fn visit_for(micros: u32) -> usize {
    // SAFETY: now_ms has no arguments and returns one f64. The JS module
    // supplies the clock. Its callback never enters the player.
    let end = unsafe { now_ms() } + f64::from(micros) / 1000.;
    query(|| {
        // SAFETY: same import and no callback reentry as above.
        unsafe { now_ms() >= end }
    })
}
#[no_mangle]
pub extern "C" fn visit() -> usize {
    query(|| false)
}

fn query(expired: impl FnMut() -> bool) -> usize {
    PLAYER.with(|p| {
        let mut p = p.borrow_mut();
        p.result.clear();
        let options = p.options;
        let Some(view) = View::parse(&p.row) else {
            return 0;
        };
        let Some(d) = p.search.choose_until(&view, &options, expired) else {
            return 0;
        };
        let Some(path) = view.prove(&d) else {
            return 0;
        };
        p.result = d.pack();
        p.result.extend(path.into_iter().map(|k| k as i32));
        p.result.len()
    })
}
#[no_mangle]
pub extern "C" fn answer() -> *const i32 {
    PLAYER.with(|p| p.borrow().result.as_ptr())
}

#[no_mangle]
pub extern "C" fn inspect() -> usize {
    PLAYER.with(|p| {
        let mut p = p.borrow_mut();
        let Some(answer) = View::parse(&p.row).and_then(|v| crate::review(&v, &p.options)) else {
            return 0;
        };
        p.result = answer;
        p.result.len()
    })
}
