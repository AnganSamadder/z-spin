use crate::engine::TetrisEngine;
use crate::evaluation::Strategy;
use wasm_bindgen::prelude::*;

pub mod board;
mod engine;
pub mod evaluation;
pub mod pieces;
pub mod planner;
pub mod search;

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console)]
    fn log(s: &str);
}

pub(crate) fn console_log_fn(msg: &str) {
    #[cfg(target_arch = "wasm32")]
    log(msg);
    #[cfg(not(target_arch = "wasm32"))]
    println!("{msg}");
}

#[macro_export]
macro_rules! console_log {
    ($($t:tt)*) => ($crate::console_log_fn(&format!($($t)*)))
}

/// Compatibility API for one-piece engines. Positioned calls use logical
/// anchors on the 40-row field. The flat array starts with visible row 20.
#[wasm_bindgen]
pub struct WasmTetrisEngine {
    engine: TetrisEngine,
}

impl Default for WasmTetrisEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
impl WasmTetrisEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            engine: TetrisEngine::new(),
        }
    }

    #[wasm_bindgen(js_name = configureMovement)]
    pub fn configure_movement(&mut self, arr: u32, das: u32, sdf: u32, dcd: u32) {
        self.engine.configure_movement(arr, das, sdf, dcd);
    }

    #[wasm_bindgen(js_name = configureLogging)]
    pub fn configure_logging(&mut self, debug: bool) {
        self.engine.configure_logging(debug);
    }

    pub fn get_best_move(
        &mut self,
        board: Vec<i32>,
        current: i32,
        next: i32,
        strategy: Strategy,
    ) -> String {
        self.engine.get_best_move(&board, current, next, strategy)
    }

    pub fn get_full_move_sequence(
        &mut self,
        board: Vec<i32>,
        current: i32,
        next: i32,
        strategy: Strategy,
    ) -> String {
        self.engine
            .get_full_move_sequence(&board, current, next, strategy)
    }

    #[wasm_bindgen(js_name = getBestMoveWithPosition)]
    pub fn get_best_move_with_position(
        &mut self,
        board: Vec<i32>,
        current: i32,
        x: i32,
        y: i32,
        rotation: i32,
        next: i32,
        strategy: Strategy,
    ) -> String {
        self.engine.get_best_move_with_position(
            &board,
            current,
            x,
            y,
            rotation as usize,
            next,
            strategy,
        )
    }

    #[wasm_bindgen(js_name = getFullMoveSequenceWithPosition)]
    pub fn get_full_move_sequence_with_position(
        &mut self,
        board: Vec<i32>,
        current: i32,
        x: i32,
        y: i32,
        rotation: i32,
        next: i32,
        strategy: Strategy,
    ) -> String {
        self.engine.get_full_move_sequence_with_position(
            &board,
            current,
            x,
            y,
            rotation as usize,
            next,
            strategy,
        )
    }

    #[wasm_bindgen(js_name = getBestMoveWithPositionAndHold)]
    pub fn get_best_move_with_position_and_hold(
        &mut self,
        board: Vec<i32>,
        current: i32,
        x: i32,
        y: i32,
        rotation: i32,
        next: i32,
        held: i32,
        can_hold: bool,
        strategy: Strategy,
    ) -> String {
        self.engine.get_best_move_with_position_and_hold(
            &board,
            current,
            x,
            y,
            rotation as usize,
            next,
            held,
            can_hold,
            strategy,
        )
    }

    #[wasm_bindgen(js_name = getFullMoveSequenceWithPositionAndHold)]
    pub fn get_full_move_sequence_with_position_and_hold(
        &mut self,
        board: Vec<i32>,
        current: i32,
        x: i32,
        y: i32,
        rotation: i32,
        next: i32,
        held: i32,
        can_hold: bool,
        strategy: Strategy,
    ) -> String {
        self.engine.get_full_move_sequence_with_position_and_hold(
            &board,
            current,
            x,
            y,
            rotation as usize,
            next,
            held,
            can_hold,
            strategy,
        )
    }
}

#[wasm_bindgen(start)]
pub fn start() {
    console_error_panic_hook::set_once();
}
