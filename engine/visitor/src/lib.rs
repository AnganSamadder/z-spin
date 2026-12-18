//! An offline Z-Spin player for the alternate scoring and movement rules.
//! The game and the opponent remain in an independent referee process.
mod kicks;
mod moves;
#[path = "../../src/shapes.rs"]
mod shapes;
pub use moves::{Field, Landing, Spin};
pub const TYPES: &[u8; 7] = b"IOTSZJL";
pub const I: u8 = 0;
pub const O: u8 = 1;
pub const T: u8 = 2;
pub const NONE: u8 = 7;
mod rules;
pub use rules::{Exchange, Pressure};
mod score;
mod search;
pub use score::Weights;
pub use search::{review, Decision, Options, Search, View};
mod path;
mod wire;
pub use path::Input;
#[cfg(target_arch = "wasm32")]
mod port;

mod features;
mod predict;

mod reuse;
