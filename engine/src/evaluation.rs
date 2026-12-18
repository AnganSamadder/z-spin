use crate::board::{Board, BOARD_HEIGHT, BOARD_WIDTH, VISIBLE_HEIGHT};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
#[derive(Clone, Debug, Copy, PartialEq, Eq)]
pub enum Strategy {
    Balanced,
    Aggressive,
    Defensive,
    NineZero,
    NineZeroRecovery,
    Cheese,
}

#[derive(Clone, Debug, Default)]
pub struct Evaluation {
    pub score: f64,
}

#[derive(Clone, Debug)]
pub struct EvaluationWeights {
    pub aggregate_height: f64,
    pub max_height: f64,
    pub bumpiness: f64,
    pub holes: f64,
    pub completed_lines: f64,
    // Additional knobs (default to 0 for legacy strategies)
    pub right_well_height_penalty: f64, // penalize blocks occupying column 9 (right well)
    pub right_well_fill_penalty: f64,   // penalty per filled visible cell in column 9
    pub tetris_ready_bonus: f64, // bonus per contiguous row that is filled in cols 0..8 and empty in col 9
    pub bumpiness_well_relief: f64, // compensates bumpiness penalty for the (8,9) edge to allow a deep right well
    pub well_depth_without_i_penalty: f64, // penalty per level of well depth if I is not imminently available
    pub tetris_clear_bonus: f64,           // extra bonus applied when exactly 4 lines are cleared
    pub non_tetris_clear_penalty_per_line: f64, // penalty per line for non-tetris clears (1-3)
    pub bumpiness_left9: f64, // bumpiness across columns 0..8 only (ignore right well step)
    pub left9_height_range: f64, // range (max-min) of heights across columns 0..8
    pub new_holes_penalty: f64, // heavy penalty per new hole created by the placement
    // Downstack/cheese-focused knobs
    pub weighted_holes: f64, // penalize holes by amount of blocks above them (sum over blocks-above for each hole)
    pub blocks_above_holes_penalty: f64, // penalize blocks that sit above any hole in same column
    pub holes_cleared_bonus: f64, // reward for reducing holes count with a placement
    // Advanced downstacking and board shaping features
    pub cavity_cells: f64,      // holes without a clear two-column approach
    pub cavity_cells_sq: f64,   // quadratic penalty for cavities
    pub overhang_cells: f64,    // holes with a clear two-column approach
    pub overhang_cells_sq: f64, // quadratic penalty for overhangs
    pub covered_cells: f64,     // capped depth of buried holes
    pub covered_cells_sq: f64,  // sum of squared depths
    // Preserved preset data. Board::evaluate only sees occupancy, so it
    // cannot score garbage-relative height or attribute blocks to a piece.
    pub cheese_height_penalty: f64,
    pub non_i_building_penalty: f64,

    // === NEW: Advanced board evaluation features ===
    // Row transitions (horizontal gaps penalty)
    pub row_transitions: f64, // penalizes horizontal gaps within rows

    // Jeopardy and height zone penalties
    pub jeopardy: f64,            // penalty for each row above 10 (danger zone)
    pub top_half_penalty: f64,    // extra penalty for height > 10
    pub top_quarter_penalty: f64, // extra penalty for height > 15

    // Differentiated clear rewards (per clear type)
    pub clear1: f64,      // single line clear (typically negative - punish)
    pub clear2: f64,      // double line clear
    pub clear3: f64,      // triple line clear
    pub clear4: f64,      // Tetris (reward heavily)
    pub tspin1: f64,      // T-spin single
    pub tspin2: f64,      // T-spin double
    pub tspin3: f64,      // T-spin triple
    pub mini_tspin1: f64, // Mini T-spin single
    pub mini_tspin2: f64, // Mini T-spin double

    // Per-column well preferences
    pub well_column: usize,    // preferred well column (0-9, default 9)
    pub well_depth_bonus: f64, // bonus per level of well depth
    pub max_well_depth: usize, // max well depth to reward (default 4)

    // === NEW: Dependency-aware well penalties ===
    // Penalizes wells based on which pieces can fill them
    pub well_depth_2_penalty: f64, // 2-deep wells (L/J/I can fill) - mild penalty
    pub well_depth_3_penalty: f64, // 3-deep wells (I-only) - strong penalty
    pub well_depth_4plus_penalty: f64, // 4+ deep wells - very strong penalty
    pub wall_well_modifier: f64, // Extra penalty multiplier for wells against walls (1.0 = no extra)
    pub use_dependency_exemption: bool, // If true, well_column is exempt from these penalties
}

impl EvaluationWeights {
    pub fn new(strategy: Strategy) -> Self {
        match strategy {
            Strategy::Balanced => Self {
                aggregate_height: -0.51,
                max_height: -0.18,
                bumpiness: -0.18,
                holes: -0.36,
                completed_lines: 0.76,
                right_well_height_penalty: 0.0,
                right_well_fill_penalty: 0.0,
                tetris_ready_bonus: 0.0,
                bumpiness_well_relief: 0.0,
                well_depth_without_i_penalty: 0.0,
                tetris_clear_bonus: 0.0,
                non_tetris_clear_penalty_per_line: 0.0,
                bumpiness_left9: 0.0,
                left9_height_range: 0.0,
                new_holes_penalty: 0.0,
                weighted_holes: 0.0,
                blocks_above_holes_penalty: 0.0,
                holes_cleared_bonus: 0.0,
                cavity_cells: -0.5, // Mild cavity penalty
                cavity_cells_sq: 0.0,
                overhang_cells: -0.2, // Mild overhang penalty
                overhang_cells_sq: 0.0,
                covered_cells: 0.0,
                covered_cells_sq: 0.0,
                cheese_height_penalty: 0.0,
                non_i_building_penalty: 0.0,
                // Advanced weight features
                row_transitions: -0.5, // Mild penalty for fragmented rows
                jeopardy: 0.0,
                top_half_penalty: 0.0,
                top_quarter_penalty: 0.0,
                clear1: -1.0, // Slight punishment for singles
                clear2: 0.0,
                clear3: 0.0,
                clear4: 2.0, // Slight reward for Tetrises
                tspin1: 0.5,
                tspin2: 2.0,
                tspin3: 3.0,
                mini_tspin1: 0.0,
                mini_tspin2: 0.0,
                well_column: 9, // Right well default
                well_depth_bonus: 0.0,
                max_well_depth: 4,
                // Dependency-aware well penalties (disabled for Balanced)
                well_depth_2_penalty: 0.0,
                well_depth_3_penalty: 0.0,
                well_depth_4plus_penalty: 0.0,
                wall_well_modifier: 1.0,
                use_dependency_exemption: false,
            },
            Strategy::Aggressive => Self {
                aggregate_height: -0.3,
                max_height: -0.12,
                bumpiness: -0.12,
                holes: -0.28,
                completed_lines: 0.5,
                right_well_height_penalty: 0.0,
                right_well_fill_penalty: 0.0,
                tetris_ready_bonus: 0.0,
                bumpiness_well_relief: 0.0,
                well_depth_without_i_penalty: 0.0,
                tetris_clear_bonus: 0.0,
                non_tetris_clear_penalty_per_line: 0.0,
                bumpiness_left9: 0.0,
                left9_height_range: 0.0,
                new_holes_penalty: 0.0,
                weighted_holes: 0.0,
                blocks_above_holes_penalty: 0.0,
                holes_cleared_bonus: 0.0,
                cavity_cells: -0.3, // Light cavity penalty for aggression
                cavity_cells_sq: 0.0,
                overhang_cells: -0.1,
                overhang_cells_sq: 0.0,
                covered_cells: 0.0,
                covered_cells_sq: 0.0,
                cheese_height_penalty: 0.0,
                non_i_building_penalty: 0.0,
                // Advanced weight features - aggressive favors attack over safety
                row_transitions: -0.3,
                jeopardy: 0.0, // No jeopardy - aggressive takes risks
                top_half_penalty: 0.0,
                top_quarter_penalty: 0.0,
                clear1: 0.0, // Don't punish singles when attacking
                clear2: 1.0,
                clear3: 2.0,
                clear4: 4.0, // Reward Tetrises for attack
                tspin1: 1.5, // Reward T-spins for attack
                tspin2: 4.0,
                tspin3: 6.0,
                mini_tspin1: 0.5,
                mini_tspin2: 1.0,
                well_column: 9,
                well_depth_bonus: 0.0,
                max_well_depth: 4,
                // Dependency-aware well penalties (disabled for Aggressive)
                well_depth_2_penalty: 0.0,
                well_depth_3_penalty: 0.0,
                well_depth_4plus_penalty: 0.0,
                wall_well_modifier: 1.0,
                use_dependency_exemption: false,
            },
            Strategy::Defensive => Self {
                aggregate_height: -0.8,
                max_height: -0.9,
                bumpiness: -0.5,
                holes: -0.6,
                completed_lines: 1.2,
                right_well_height_penalty: 0.0,
                right_well_fill_penalty: 0.0,
                tetris_ready_bonus: 0.0,
                bumpiness_well_relief: 0.0,
                well_depth_without_i_penalty: 0.0,
                tetris_clear_bonus: 0.0,
                non_tetris_clear_penalty_per_line: 0.0,
                bumpiness_left9: 0.0,
                left9_height_range: 0.0,
                new_holes_penalty: 5.0,
                weighted_holes: 0.0,
                blocks_above_holes_penalty: 0.0,
                holes_cleared_bonus: 0.0,
                cavity_cells: -2.0, // Strong cavity penalty
                cavity_cells_sq: -0.1,
                overhang_cells: -1.0,
                overhang_cells_sq: -0.05,
                covered_cells: -0.5,
                covered_cells_sq: -0.02,
                cheese_height_penalty: 0.0,
                non_i_building_penalty: 0.0,
                // Advanced weight features - defensive prioritizes survival
                row_transitions: -0.8,  // Strong penalty for fragmented rows
                jeopardy: -0.5,         // Penalize each row above 10
                top_half_penalty: -5.0, // Strong penalty for height > 10
                top_quarter_penalty: -15.0, // Very strong penalty for height > 15
                clear1: -2.0,           // Punish singles (inefficient)
                clear2: 0.0,
                clear3: 1.0,
                clear4: 5.0, // Reward Tetrises
                tspin1: 1.0,
                tspin2: 3.0,
                tspin3: 5.0,
                mini_tspin1: 0.0,
                mini_tspin2: 0.0,
                well_column: 9,
                well_depth_bonus: 0.5, // Slight well depth bonus
                max_well_depth: 4,
                // Dependency-aware well penalties (mild for Defensive)
                well_depth_2_penalty: -0.5,
                well_depth_3_penalty: -1.0,
                well_depth_4plus_penalty: -2.0,
                wall_well_modifier: 1.2,
                use_dependency_exemption: false,
            },
            Strategy::NineZero => Self {
                // ORIGINAL WORKING WEIGHTS from fd8378d
                // Core weights: play clean, reward clears, very anti-holes
                aggregate_height: -0.62,
                max_height: -0.35,
                bumpiness: -0.05, // rely primarily on left9 bumpiness
                holes: -1.20,
                completed_lines: 0.5,
                // 9-0 specific knobs
                right_well_height_penalty: 1.20,
                right_well_fill_penalty: 2.00,
                tetris_ready_bonus: 1.00,
                // Offset bumpiness penalty at the 8↔9 step so a deep well isn't punished
                bumpiness_well_relief: 0.60,
                // Discourage aggressive well-deepening if an I is not soon available
                well_depth_without_i_penalty: 0.50,
                // Strongly prefer Tetrises; discourage non-Tetris clears
                tetris_clear_bonus: 40.0,
                non_tetris_clear_penalty_per_line: 10.0,
                // Flatter left 9 columns
                bumpiness_left9: -0.60,
                left9_height_range: -0.20,
                // New holes are extremely undesirable in 9-0
                new_holes_penalty: 50.0,
                // The following weights were added later - set to 0 (disabled)
                weighted_holes: 0.0,
                blocks_above_holes_penalty: 0.0,
                holes_cleared_bonus: 0.0,
                cavity_cells: 0.0, // DISABLED - was breaking stacking
                cavity_cells_sq: 0.0,
                overhang_cells: 0.0, // DISABLED - was breaking stacking
                overhang_cells_sq: 0.0,
                covered_cells: 0.0,
                covered_cells_sq: 0.0,
                cheese_height_penalty: 0.0,
                non_i_building_penalty: 0.0,
                row_transitions: 0.0, // DISABLED - was breaking stacking
                jeopardy: 0.0,
                top_half_penalty: 0.0,
                top_quarter_penalty: 0.0, // DISABLED - was breaking stacking
                clear1: 0.0,              // DISABLED - let tetris_clear_bonus handle it
                clear2: 0.0,
                clear3: 0.0,
                clear4: 0.0, // DISABLED - already have tetris_clear_bonus: 40.0
                tspin1: 0.0,
                tspin2: 0.0,
                tspin3: 0.0,
                mini_tspin1: 0.0,
                mini_tspin2: 0.0,
                well_column: 9,        // Right well for 9-0
                well_depth_bonus: 0.0, // DISABLED - original didn't have this
                max_well_depth: 4,
                // Dependency-aware well penalties - KEY FOR FLAT STACKING
                // These replace simple bumpiness by penalizing based on piece dependency
                well_depth_2_penalty: -1.0, // 2-deep wells (L/J can fill) - mild
                well_depth_3_penalty: -3.0, // 3-deep wells (I-only) - strong!
                well_depth_4plus_penalty: -5.0, // 4+ deep - very bad, requires multiple I
                wall_well_modifier: 1.3,    // Extra penalty for wall-adjacent wells
                use_dependency_exemption: true, // NineZero REQUIRES well exemption
            },
            Strategy::Cheese => Self {
                // Balanced downstacking: clear cheese while maintaining cleaner board
                aggregate_height: -0.40, // Much stronger penalty on height to prevent building up
                max_height: -0.60,       // Very strong penalty on max height
                bumpiness: -1.00,        // Strong penalty on bumpiness to force flat stacking
                holes: -0.80,            // Much higher penalty on holes for cleaner board
                completed_lines: 2.00,   // Very strongly reward any line clears
                right_well_height_penalty: 0.0,
                right_well_fill_penalty: 0.0,
                tetris_ready_bonus: 0.0,
                bumpiness_well_relief: 0.0,
                well_depth_without_i_penalty: 0.0,
                tetris_clear_bonus: 0.0,
                // Aggressively reward any line clears while downstacking
                non_tetris_clear_penalty_per_line: -1.00, // Strongly reward non-tetris clears
                bumpiness_left9: 0.0,
                // Low penalty for new holes (prioritize clearing over avoiding)
                new_holes_penalty: 15.0, // Higher penalty for new holes to keep cleaner
                // Moderate downstack shaping
                weighted_holes: -0.05, // Higher penalty on weighted holes for cleanliness
                blocks_above_holes_penalty: -0.25, // Reduced penalty on covering holes (height-weighted)
                holes_cleared_bonus: 15.00,        // Very strong bonus for clearing holes
                // Strong downstack penalties for cheese clearing
                cavity_cells: -0.5, // Drastically reduced to encourage layering/flattening
                cavity_cells_sq: -0.01, // Minimal quadratic
                overhang_cells: -0.2, // Low penalty
                overhang_cells_sq: -0.01, // Minimal quadratic
                covered_cells: -0.1, // Very low penalty
                covered_cells_sq: -0.00, // Negligible
                cheese_height_penalty: -10.0,
                non_i_building_penalty: -2.0,
                // Additional flatness incentives
                left9_height_range: -0.30, // Penalize height range in left 9 columns for flatter building
                // Advanced weight features - Cheese needs strong downstack pressure
                row_transitions: -0.4, // Reduced from -0.8 to reduce edge-stacking bias
                jeopardy: -1.0,        // Strong penalty per row above 10
                top_half_penalty: -8.0, // Heavy penalty for height > 10
                top_quarter_penalty: -20.0, // Very heavy penalty for height > 15 (danger zone)
                clear1: 4.0,           // Reward singles
                clear2: 6.0,           // Reward doubles
                clear3: 8.0,           // Reward triples
                clear4: 12.0,          // Reward Tetrises
                tspin1: 2.0,           // Reward T-spin singles
                tspin2: 4.0,           // Reward T-spin doubles
                tspin3: 6.0,           // Reward T-spin triples
                mini_tspin1: 0.5,
                mini_tspin2: 1.0,
                well_column: 9,
                well_depth_bonus: 0.0, // No well bonus for cheese clearing
                max_well_depth: 2,     // Shallow well max
                // Dependency-aware well penalties (mild for Cheese - focus on clearing)
                well_depth_2_penalty: -0.3,
                well_depth_3_penalty: -0.8,
                well_depth_4plus_penalty: -1.5,
                wall_well_modifier: 1.1,
                use_dependency_exemption: false,
            },
            Strategy::NineZeroRecovery => Self {
                // COPY OF CHEESE STRATEGY
                // Balanced downstacking: clear cheese while maintaining cleaner board
                aggregate_height: -0.40, // Much stronger penalty on height to prevent building up
                max_height: -0.60,       // Very strong penalty on max height
                bumpiness: -1.00,        // Strong penalty on bumpiness to force flat stacking
                holes: -0.80,            // Much higher penalty on holes for cleaner board
                completed_lines: 2.00,   // Very strongly reward any line clears
                right_well_height_penalty: 0.0,
                right_well_fill_penalty: 0.0,
                tetris_ready_bonus: 0.0,
                bumpiness_well_relief: 0.0,
                well_depth_without_i_penalty: 0.0,
                tetris_clear_bonus: 0.0,
                // Aggressively reward any line clears while downstacking
                non_tetris_clear_penalty_per_line: -1.00, // Strongly reward non-tetris clears
                bumpiness_left9: 0.0,
                // Low penalty for new holes (prioritize clearing over avoiding)
                new_holes_penalty: 15.0, // Higher penalty for new holes to keep cleaner
                // Moderate downstack shaping
                weighted_holes: -0.05, // Higher penalty on weighted holes for cleanliness
                blocks_above_holes_penalty: -0.25, // Reduced penalty on covering holes (height-weighted)
                holes_cleared_bonus: 15.00,        // Very strong bonus for clearing holes
                // Strong downstack penalties for cheese clearing
                cavity_cells: -0.5, // Drastically reduced to encourage layering/flattening
                cavity_cells_sq: -0.01, // Minimal quadratic
                overhang_cells: -0.2, // Low penalty
                overhang_cells_sq: -0.01, // Minimal quadratic
                covered_cells: -0.1, // Very low penalty
                covered_cells_sq: -0.00, // Negligible
                cheese_height_penalty: -10.0,
                non_i_building_penalty: -2.0,
                // Additional flatness incentives
                left9_height_range: -0.30, // Penalize height range in left 9 columns for flatter building
                // Advanced weight features - Cheese needs strong downstack pressure
                row_transitions: -0.4, // Reduced from -0.8 to reduce edge-stacking bias
                jeopardy: -1.0,        // Strong penalty per row above 10
                top_half_penalty: -8.0, // Heavy penalty for height > 10
                top_quarter_penalty: -20.0, // Very heavy penalty for height > 15 (danger zone)
                clear1: 4.0,           // Reward singles
                clear2: 6.0,           // Reward doubles
                clear3: 8.0,           // Reward triples
                clear4: 12.0,          // Reward Tetrises
                tspin1: 2.0,           // Reward T-spin singles
                tspin2: 4.0,           // Reward T-spin doubles
                tspin3: 6.0,           // Reward T-spin triples
                mini_tspin1: 0.5,
                mini_tspin2: 1.0,
                well_column: 9,
                well_depth_bonus: 0.0, // No well bonus for cheese clearing
                max_well_depth: 2,     // Shallow well max
                // Dependency-aware well penalties (mild for Cheese - focus on clearing)
                well_depth_2_penalty: -0.3,
                well_depth_3_penalty: -0.8,
                well_depth_4plus_penalty: -1.5,
                wall_well_modifier: 1.1,
                use_dependency_exemption: false,
            },
        }
    }
}

impl Board {
    /// Partition holes by approximate lateral access. A two-column approach
    /// needs one extra level of clearance in the nearer column above the floor.
    fn get_cavities_and_overhangs(&self) -> (f64, f64) {
        let mut cavities = 0.0;
        let mut overhangs = 0.0;
        let heights = self.get_heights();
        let max_height = *heights.iter().max().unwrap_or(&0);

        for level in 0..max_height {
            for x in 0..BOARD_WIDTH {
                if level >= heights[x] || self.cell_at_level(x, level) {
                    continue;
                }

                let open = |near: usize, far: usize| {
                    heights[near] <= level.saturating_sub(1) && heights[far] <= level
                };
                if (x >= 2 && open(x - 1, x - 2)) || (x + 2 < BOARD_WIDTH && open(x + 1, x + 2)) {
                    overhangs += 1.0;
                } else {
                    cavities += 1.0;
                }
            }
        }

        (cavities, overhangs)
    }

    /// Legacy cover counts the depth of holes at least two levels below the
    /// column top, capped at six per hole. Weighted holes count actual blocks.
    fn get_covered_cells(&self) -> (f64, f64) {
        let mut covered = 0.0;
        let mut covered_sq = 0.0;
        let heights = self.get_heights();

        for (x, &height) in heights.iter().enumerate() {
            for level in 0..height.saturating_sub(2) {
                if !self.cell_at_level(x, level) {
                    let cells = 6.min(height - level - 1);
                    covered += cells as f64;
                    covered_sq += (cells * cells) as f64;
                }
            }
        }

        (covered, covered_sq)
    }
}

impl Default for EvaluationWeights {
    fn default() -> Self {
        Self {
            aggregate_height: -0.51,
            max_height: -0.18,
            bumpiness: -0.18,
            holes: -0.36,
            completed_lines: 0.76,
            right_well_height_penalty: 0.0,
            right_well_fill_penalty: 0.0,
            tetris_ready_bonus: 0.0,
            bumpiness_well_relief: 0.0,
            well_depth_without_i_penalty: 0.0,
            tetris_clear_bonus: 0.0,
            non_tetris_clear_penalty_per_line: 0.0,
            bumpiness_left9: 0.0,
            left9_height_range: 0.0,
            new_holes_penalty: 0.0,
            weighted_holes: 0.0,
            blocks_above_holes_penalty: 0.0,
            holes_cleared_bonus: 0.0,
            cavity_cells: 0.0,
            cavity_cells_sq: 0.0,
            overhang_cells: 0.0,
            overhang_cells_sq: 0.0,
            covered_cells: 0.0,
            covered_cells_sq: 0.0,
            cheese_height_penalty: 0.0,
            non_i_building_penalty: 0.0,
            // Advanced weight features - all disabled by default
            row_transitions: 0.0,
            jeopardy: 0.0,
            top_half_penalty: 0.0,
            top_quarter_penalty: 0.0,
            clear1: 0.0,
            clear2: 0.0,
            clear3: 0.0,
            clear4: 0.0,
            tspin1: 0.0,
            tspin2: 0.0,
            tspin3: 0.0,
            mini_tspin1: 0.0,
            mini_tspin2: 0.0,
            well_column: 9,
            well_depth_bonus: 0.0,
            max_well_depth: 4,
            // Dependency-aware well penalties - disabled by default
            well_depth_2_penalty: 0.0,
            well_depth_3_penalty: 0.0,
            well_depth_4plus_penalty: 0.0,
            wall_well_modifier: 1.0,
            use_dependency_exemption: false,
        }
    }
}

impl Board {
    pub fn evaluate(&self, weights: &EvaluationWeights) -> Evaluation {
        let (total_height, max_height, holes, bumpiness) = self.get_evaluation_metrics();

        // Base score from classic features
        let mut score = total_height * weights.aggregate_height
            + max_height * weights.max_height
            + holes * weights.holes
            + bumpiness * weights.bumpiness;

        // Cheese/downstack specific metrics if enabled
        if weights.weighted_holes != 0.0 || weights.blocks_above_holes_penalty != 0.0 {
            let mut weighted_holes_sum = 0.0;
            let mut hole_coverage_penalty = 0.0;

            for x in 0..BOARD_WIDTH {
                let mut blocks_above = 0;
                for row in 0..BOARD_HEIGHT {
                    if self.get_cell(x, row) {
                        blocks_above += 1;
                    } else if blocks_above > 0 {
                        weighted_holes_sum += blocks_above as f64;
                        let height = (BOARD_HEIGHT - row) as f64;
                        hole_coverage_penalty += height.powf(1.5) * blocks_above as f64;
                    }
                }
            }

            score += weighted_holes_sum * weights.weighted_holes;
            score += hole_coverage_penalty * weights.blocks_above_holes_penalty;
        }

        if weights.cavity_cells != 0.0
            || weights.cavity_cells_sq != 0.0
            || weights.overhang_cells != 0.0
            || weights.overhang_cells_sq != 0.0
        {
            let (cavities, overhangs) = self.get_cavities_and_overhangs();
            score += cavities * weights.cavity_cells;
            score += cavities * cavities * weights.cavity_cells_sq;
            score += overhangs * weights.overhang_cells;
            score += overhangs * overhangs * weights.overhang_cells_sq;
        }

        if weights.covered_cells != 0.0 || weights.covered_cells_sq != 0.0 {
            let (covered, squared) = self.get_covered_cells();
            score += covered * weights.covered_cells;
            score += squared * weights.covered_cells_sq;
        }

        if weights.right_well_height_penalty != 0.0
            || weights.right_well_fill_penalty != 0.0
            || weights.tetris_ready_bonus != 0.0
            || weights.bumpiness_well_relief != 0.0
            || weights.well_depth_without_i_penalty != 0.0
        {
            let heights = self.get_heights();
            let right = BOARD_WIDTH - 1;
            let floor = heights[right];
            let depth = heights[right - 1].saturating_sub(floor) as f64;
            let visible = &self.rows[BOARD_HEIGHT - VISIBLE_HEIGHT..];
            let fill = visible
                .iter()
                .filter(|&&row| row & (1 << right) != 0)
                .count();
            // A vertical I stops at the highest obstruction in the well.
            let ready = visible
                .iter()
                .rev()
                .skip(floor)
                .take_while(|&&row| row == (1 << right) - 1)
                .count();

            score -= weights.right_well_height_penalty * floor as f64;
            score -= weights.right_well_fill_penalty * fill as f64;
            score += weights.tetris_ready_bonus * ready as f64;
            score += weights.bumpiness_well_relief * depth;
            score -= weights.well_depth_without_i_penalty * depth;
        }

        if weights.bumpiness_left9 != 0.0 || weights.left9_height_range != 0.0 {
            let heights = self.get_heights();
            let left = &heights[..BOARD_WIDTH - 1];
            let bump: usize = left.windows(2).map(|pair| pair[0].abs_diff(pair[1])).sum();
            let range = left.iter().max().unwrap() - left.iter().min().unwrap();
            score += weights.bumpiness_left9 * bump as f64;
            score += weights.left9_height_range * range as f64;
        }

        // Row transitions: count horizontal gaps in each row
        if weights.row_transitions != 0.0 {
            let mut transitions = 0.0;
            for level in 0..max_height as usize {
                let mut prev_filled = true; // Left wall is solid
                for x in 0..BOARD_WIDTH {
                    let filled = self.cell_at_level(x, level);
                    if filled != prev_filled {
                        transitions += 1.0;
                    }
                    prev_filled = filled;
                }
                // Right wall is solid
                if !prev_filled {
                    transitions += 1.0;
                }
            }
            score += transitions * weights.row_transitions;
        }

        // Jeopardy and height zone penalties
        if weights.jeopardy != 0.0
            || weights.top_half_penalty != 0.0
            || weights.top_quarter_penalty != 0.0
        {
            // Jeopardy: penalty per row above 10
            let rows_above_10 = (max_height - 10.0).max(0.0);
            score += rows_above_10 * weights.jeopardy;

            // Top half penalty: extra penalty for height > 10
            score += rows_above_10 * weights.top_half_penalty;

            // Top quarter penalty: extra penalty for height > 15
            let rows_above_15 = (max_height - 15.0).max(0.0);
            score += rows_above_15 * weights.top_quarter_penalty;
        }

        // Configurable well depth bonus
        if weights.well_depth_bonus != 0.0 {
            let heights = self.get_heights();
            let well_col = weights.well_column.min(BOARD_WIDTH - 1);
            let well_height = heights[well_col];

            // Find well depth by checking adjacent columns
            let mut well_depth = 0usize;
            // Use 100 (or BOARD_HEIGHT) for wall height
            let left_height = if well_col > 0 {
                heights[well_col - 1]
            } else {
                100
            };
            let right_height = if well_col < BOARD_WIDTH - 1 {
                heights[well_col + 1]
            } else {
                100
            };
            let adjacent_min = left_height.min(right_height);

            if well_height < adjacent_min {
                well_depth = (adjacent_min - well_height).min(weights.max_well_depth);
            }

            score += well_depth as f64 * weights.well_depth_bonus;
        }

        // Dependency-aware well penalties
        // Penalizes wells based on which pieces can fill them:
        // 2-deep = L/J can fill (mild), 3+ deep = I-only (strong)
        if weights.well_depth_2_penalty != 0.0
            || weights.well_depth_3_penalty != 0.0
            || weights.well_depth_4plus_penalty != 0.0
        {
            let exempt_col = if weights.use_dependency_exemption {
                Some(weights.well_column)
            } else {
                None
            };

            let dependency_penalty = self.calculate_dependency_penalty(
                exempt_col,
                weights.well_depth_2_penalty,
                weights.well_depth_3_penalty,
                weights.well_depth_4plus_penalty,
                weights.wall_well_modifier,
            );
            score += dependency_penalty;
        }

        Evaluation { score }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stack(rows: &[u32]) -> Board {
        let mut board = Board::new();
        board.rows[BOARD_HEIGHT - rows.len()..].copy_from_slice(rows);
        board
    }

    fn isolated() -> EvaluationWeights {
        EvaluationWeights {
            aggregate_height: 0.0,
            max_height: 0.0,
            bumpiness: 0.0,
            holes: 0.0,
            ..EvaluationWeights::default()
        }
    }

    #[test]
    fn clean_nine_zero_and_one_buried_cell() {
        let mut board = stack(&[511; 4]);
        assert_eq!(board.get_heights(), [4, 4, 4, 4, 4, 4, 4, 4, 4, 0]);
        assert_eq!(board.get_evaluation_metrics(), (36.0, 4.0, 0.0, 4.0));
        assert_eq!(board.get_cavities_and_overhangs(), (0.0, 0.0));
        assert_eq!(board.get_covered_cells(), (0.0, 0.0));
        let defensive = board.evaluate(&EvaluationWeights::new(Strategy::Defensive));
        assert!((defensive.score + 41.2).abs() < 1e-9);

        board.set_cell(1, 38, false);
        assert_eq!(board.get_evaluation_metrics().2, 1.0);
        assert_eq!(board.get_cavities_and_overhangs(), (1.0, 0.0));
        assert_eq!(board.get_covered_cells(), (2.0, 4.0));
    }

    #[test]
    fn clearing_a_supporting_row_returns_a_raised_stack_to_the_floor() {
        let mut board = stack(&[511, 511, 511, 511, 0]);
        assert_eq!(board.get_evaluation_metrics().2, 9.0);
        assert_eq!(board.get_cavities_and_overhangs(), (9.0, 0.0));
        assert_eq!(board.get_covered_cells(), (36.0, 144.0));
        board.rows[39] = 1023;
        assert_eq!(board.clear_lines().cleared_lines, 1);
        assert_eq!(board, stack(&[511; 4]));
        assert_eq!(board.get_evaluation_metrics().2, 0.0);
        assert_eq!(board.get_cavities_and_overhangs(), (0.0, 0.0));
        assert_eq!(board.get_covered_cells(), (0.0, 0.0));
    }

    #[test]
    fn shallow_floor_gaps_and_mirrored_overhangs() {
        let enclosed = stack(&[7, 5]);
        assert_eq!(enclosed.get_cavities_and_overhangs(), (1.0, 0.0));
        // The legacy cover term starts two rows below the column top.
        assert_eq!(enclosed.get_covered_cells(), (0.0, 0.0));
        for roof in [1, 512] {
            let board = stack(&[roof, 0]);
            assert_eq!(board.get_cavities_and_overhangs(), (0.0, 1.0));
        }
    }

    #[test]
    fn squared_terms_also_work_without_the_linear_weight() {
        let board = stack(&[511, 511, 509, 509]);
        let cavities = EvaluationWeights {
            cavity_cells_sq: 1.0,
            ..isolated()
        };
        let overhangs = EvaluationWeights {
            overhang_cells_sq: 1.0,
            ..isolated()
        };
        let cover = EvaluationWeights {
            covered_cells_sq: 1.0,
            ..isolated()
        };
        assert_eq!(board.evaluate(&cavities).score, 4.0);
        assert_eq!(stack(&[1, 0, 0]).evaluate(&overhangs).score, 4.0);
        assert_eq!(board.evaluate(&cover).score, 13.0);
    }

    #[test]
    fn weighted_holes_count_blocks_and_follow_line_clears() {
        let mut board = stack(&[511, 509, 509, 1023]);
        let blocks = EvaluationWeights {
            weighted_holes: 1.0,
            ..isolated()
        };
        let weighted = EvaluationWeights {
            blocks_above_holes_penalty: 1.0,
            ..isolated()
        };
        assert_eq!(board.evaluate(&blocks).score, 2.0);
        // In optimized wasm32, runtime powf and a folded constant can
        // differ by one representable value. Keep counts and masks exact.
        let check_weight = |actual: f64, expected: f64| {
            assert!(
                actual.to_bits().abs_diff(expected.to_bits()) <= 1,
                "{actual} differs from {expected} by more than one ULP"
            );
        };
        check_weight(
            board.evaluate(&weighted).score,
            3.0_f64.powf(1.5) + 2.0_f64.powf(1.5),
        );
        assert_eq!(board.clear_lines().cleared_lines, 1);
        assert_eq!(board, stack(&[511, 509, 509]));
        assert_eq!(board.evaluate(&blocks).score, 2.0);
        check_weight(board.evaluate(&weighted).score, 2.0_f64.powf(1.5) + 1.0);
    }

    #[test]
    fn occupancy_alone_cannot_identify_garbage_or_the_last_piece() {
        let board = stack(&[511; 16]);
        for strategy in [Strategy::Cheese, Strategy::NineZeroRecovery] {
            let mut weights = EvaluationWeights::new(strategy);
            let score = board.evaluate(&weights).score;
            weights.cheese_height_penalty = 0.0;
            weights.non_i_building_penalty = 0.0;
            assert_eq!(score, board.evaluate(&weights).score);
        }
    }

    #[test]
    fn nine_zero_counts_only_consecutive_rows_above_the_well_floor() {
        let weights = EvaluationWeights {
            tetris_ready_bonus: 1.0,
            ..isolated()
        };
        assert_eq!(stack(&[511; 4]).evaluate(&weights).score, 4.0);
        assert_eq!(stack(&[511, 509, 511]).evaluate(&weights).score, 1.0);
        assert_eq!(stack(&[511, 511, 512, 511]).evaluate(&weights).score, 2.0);
        assert_eq!(stack(&[512, 511, 511]).evaluate(&weights).score, 0.0);
    }

    #[test]
    fn nine_zero_well_depth_uses_the_drop_from_column_eight() {
        let penalty = EvaluationWeights {
            well_depth_without_i_penalty: 1.0,
            ..isolated()
        };
        let relief = EvaluationWeights {
            bumpiness_well_relief: 1.0,
            ..isolated()
        };
        for (board, depth) in [
            (Board::new(), 0.0),
            (stack(&[511; 10]), 10.0),
            (stack(&[256, 256, 512]), 2.0),
            (stack(&[512, 512]), 0.0),
        ] {
            assert_eq!(board.evaluate(&penalty).score, -depth);
            assert_eq!(board.evaluate(&relief).score, depth);
        }
    }

    #[test]
    fn left_height_range_is_charged_once_and_ignores_the_right_well() {
        let weights = EvaluationWeights {
            left9_height_range: -1.0,
            ..isolated()
        };
        assert_eq!(stack(&[511; 4]).evaluate(&weights).score, 0.0);
        assert_eq!(stack(&[1, 1, 1, 511]).evaluate(&weights).score, -3.0);
    }

    #[test]
    fn transitions_include_both_walls_and_only_rows_in_the_stack() {
        let weights = EvaluationWeights {
            row_transitions: 1.0,
            ..isolated()
        };
        assert_eq!(Board::new().evaluate(&weights).score, 0.0);
        assert_eq!(stack(&[341]).evaluate(&weights).score, 10.0);
        assert_eq!(stack(&[31]).evaluate(&weights).score, 2.0);
        assert_eq!(stack(&[511, 511, 509, 511]).evaluate(&weights).score, 10.0);
    }

    #[test]
    fn features_match_an_independent_top_down_grid() {
        let transitions = EvaluationWeights {
            row_transitions: 1.0,
            ..isolated()
        };
        let mut seed = 0x51a7u32;
        for sample in 0..410 {
            let mut board = Board::new();
            let mut grid = [[false; BOARD_WIDTH]; BOARD_HEIGHT];
            let depth = sample % (BOARD_HEIGHT + 1);
            for (row, cells) in grid.iter_mut().enumerate().skip(BOARD_HEIGHT - depth) {
                for (x, cell) in cells.iter_mut().enumerate() {
                    seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
                    *cell = seed >> 31 != 0;
                    board.set_cell(x, row, *cell);
                }
            }

            // Use literal cells and distances from the first filled row in a column.
            let (mut holes, mut overhangs, mut cover, mut squared) = (0, 0, 0, 0);
            let mut heights = [0; BOARD_WIDTH];
            for x in 0..BOARD_WIDTH {
                let Some(top) = grid.iter().position(|r| r[x]) else {
                    continue;
                };
                heights[x] = BOARD_HEIGHT - top;
                for row in top + 1..BOARD_HEIGHT {
                    if grid[row][x] {
                        continue;
                    }
                    holes += 1;
                    let open = |near: usize, far: usize| {
                        grid[..=row].iter().all(|r| !r[near] && !r[far])
                            && (row + 1 == BOARD_HEIGHT || !grid[row + 1][near])
                    };
                    if (x >= 2 && open(x - 1, x - 2)) || (x + 2 < BOARD_WIDTH && open(x + 1, x + 2))
                    {
                        overhangs += 1;
                    }
                    let distance = (row - top).min(6);
                    if distance >= 2 {
                        cover += distance;
                        squared += distance * distance;
                    }
                }
            }
            let mut edges = 0;
            for cells in grid.iter().skip_while(|r| !r.contains(&true)) {
                // Every empty run has two edges, including runs touching a wall.
                edges += 2 * cells
                    .split(|&cell| cell)
                    .filter(|run| !run.is_empty())
                    .count();
            }

            assert_eq!(board.get_heights(), heights);
            assert_eq!(board.get_evaluation_metrics().2, holes as f64);
            assert_eq!(board.get_covered_cells(), (cover as f64, squared as f64));
            assert_eq!(
                board.get_cavities_and_overhangs(),
                ((holes - overhangs) as f64, overhangs as f64)
            );
            assert_eq!(board.evaluate(&transitions).score, edges as f64);
        }
    }
}
