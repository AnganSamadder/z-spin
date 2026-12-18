// Included only in the lab's rapid variant of pieces.rs. Derive the lookups
// from Z-Spin's own masks and kick lists once. Preserve the original BFS order,
// including the first successful rotation offset even for an already seen pose.
type MaskTable = [[[Option<[u16; 4]>; 16]; 4]; 7];
static LOOKUP: Lazy<MaskTable> = Lazy::new(|| {
    let mut out = [[[None; 16]; 4]; 7];
    for (&(kind, r, x), &mask) in PIECE_MASKS.iter() {
        assert!((-3..=12).contains(&x));
        assert_eq!(mask.iter().map(|m| m.count_ones()).sum::<u32>(), 4);
        out[kind as usize][r][(x + 3) as usize] = Some(mask);
    }
    out
});

fn lookup(p: &Piece) -> Option<[u16; 4]> {
    let x = (p.x + 3) as usize;
    if x >= 16 || p.rotation >= 4 {
        return None;
    }
    LOOKUP[p.piece_type as usize][p.rotation][x]
}

type Offsets = [[[&'static [(i32, i32)]; 4]; 4]; 2];
static OFFSETS: Lazy<Offsets> = Lazy::new(|| {
    std::array::from_fn(|class| {
        let table = if class == 1 {
            &*KICK_DATA_I
        } else {
            &*KICK_DATA_JLSTZ
        };
        std::array::from_fn(|from| {
            std::array::from_fn(|to| {
                if from == to {
                    &[][..]
                } else {
                    table[&format!("{from}->{to}")].as_slice()
                }
            })
        })
    })
});

pub(crate) fn compact(b: &crate::board::Board, start: Piece) -> Vec<Placement> {
    if !b.can_place_piece(&start) {
        return Vec::new();
    }
    let mut todo = Vec::with_capacity(128);
    let mut out = Vec::with_capacity(40);
    // One 64-bit word per anchor row. x in [-3,12], four orientations.
    let mut visited = [0u64; 44];
    let mut mark = |p: Piece, q: &mut Vec<Piece>| {
        let mask = 1u64 << (((p.x + 3) as usize) * 4 + p.rotation);
        let word = &mut visited[(p.y + 2) as usize];
        if (*word & mask) == 0 {
            *word |= mask;
            q.push(p);
        }
    };
    mark(start, &mut todo);
    let mut head = 0;
    let kicks = &OFFSETS[usize::from(start.piece_type == PieceType::I)];
    while head < todo.len() {
        let p = todo[head];
        head += 1;
        let down = p.moved(0, 1);
        if b.can_place_piece(&down) {
            mark(down, &mut todo);
        } else {
            out.push(Placement {
                x: p.x,
                y: p.y,
                rotation: p.rotation,
            });
        }
        for dx in [1, -1] {
            let q = p.moved(dx, 0);
            if b.can_place_piece(&q) {
                mark(q, &mut todo);
            }
        }
        if p.piece_type == PieceType::O {
            continue;
        }
        for direction in [1, 3, 2] {
            let to = (p.rotation + direction) % 4;
            for &(dx, dy) in kicks[p.rotation][to] {
                let q = p.moved(dx, -dy).with_rotation(to);
                if b.can_place_piece(&q) {
                    mark(q, &mut todo);
                    break;
                }
            }
        }
    }
    out
}
