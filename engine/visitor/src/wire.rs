//! Compact, public input shared by native and browser benchmarks.
//! Match seeds, hidden pieces, future garbage columns and RNGs are absent.
use super::{Decision, Field, Options, Pressure, View, Weights, NONE};

impl View {
    pub fn parse(a: &[i32]) -> Option<Self> {
        if a.len() != 57
            || a[..40].iter().any(|&x| !(0..1023).contains(&x))
            || !(0..=40).contains(&a[40])
            || !(0..=7).contains(&a[41])
            || !(0..=1).contains(&a[42])
            || a[45..49].iter().any(|&x| !(0..=4096).contains(&x))
            || a[43] < 0
            || a[44] < 0
            || a[43] > a[56]
            || a[44] > a[56]
            || a[49..55].iter().any(|&x| !(0..7).contains(&x))
            || !(1..128).contains(&a[55])
            || !(0..crate::rules::MAX_LOCKS as i32).contains(&a[56])
        {
            return None;
        }
        let rows: [u16; 40] = std::array::from_fn(|i| a[i] as u16);
        if rows[..a[40] as usize].iter().any(|r| r.count_ones() != 9) {
            return None;
        }
        let field = Field::from_rows(&rows);
        let pressure = Pressure {
            charge: a[43] as u16,
            combo: a[44] as u16,
            due: [a[45] as u16, a[46] as u16, a[47] as u16],
            opener_sent: a[48] as u16,
        };
        let queue: [u8; 6] = std::array::from_fn(|i| a[49 + i] as u8);
        let pos = Self {
            field,
            gray: a[40] as u8,
            hold: a[41] as u8,
            can_hold: a[42] != 0,
            pressure,
            queue,
            unseen: a[55] as u8,
            locked: a[56] as u16,
        };
        if pos.hold == NONE && !pos.can_hold {
            return None;
        }
        Some(pos)
    }
}
impl Decision {
    pub fn pack(self) -> Vec<i32> {
        let mut result = vec![
            self.landing.piece as i32,
            self.swap as i32,
            self.landing.spin as i32,
            self.lines as i32,
            self.exchange.attack as i32,
            self.exchange.sent as i32,
            self.exchange.canceled as i32,
            self.exchange.rise as i32,
            self.exchange.surge as i32,
            self.chain.opener_sent as i32,
            self.chain.charge as i32,
            self.chain.combo as i32,
            self.depth as i32,
            self.score,
            self.nodes as i32,
        ];
        for (x, y) in self.landing.cells() {
            result.push(x as i32);
            result.push(y as i32);
        }
        result
    }
}
impl Options {
    pub fn parse(args: &str) -> Option<Self> {
        if args.starts_with('@') {
            let (width, continuation) = match args {
                "@quick" => (96, 21),
                "@lean" => (352, 76),
                "@strong" => (384, 83),
                "@max" => (512, 111),
                _ => return None,
            };
            let mut profile=Self::parse("width=384,branches=3,continuation=83,model=3,scale=110,span=2,prior=20,cancel=54,active=36,link=45,long=78,extra=68,ceiling=11,break_cost=-1,punch=9,waste=50,spin=17,combo=54,early=18,hole=44,bury=32,cover=10,rough=16,sharp=3,risk=9,debt=5,over=15,rise=5,gray=15,mass=1,foundation=10,well=17,quad=89,slot=188,hold=79,gap=24,decay=2,ordinary=-2,mini=29,pocket=97,channel=24,roof=-15,extend=0,cheap=9,center=19,partial=53,odd=-4,discount=5,threshold=3")?;
            profile.width = width;
            profile.continuation = continuation;
            return Some(profile);
        }
        let mut o = Self::default();
        for pair in args.split(',').filter(|s| !s.is_empty()) {
            let (k, s) = pair.split_once('=')?;
            let v = s.parse::<i32>().ok()?;
            if !(-512..=2048).contains(&v) {
                return None;
            }
            match k {
                "memo" if v == 0 || (8..=15).contains(&v) => o.memo = v as usize,
                "tail" if (0..=160).contains(&v) => o.tail = v,
                "enrich" if (0..=3).contains(&v) => o.enrich = v,
                "model" if (0..=3).contains(&v) => o.model = v as usize,
                "scale" if (0..=160).contains(&v) => o.scale = v,
                "width" if (1..=2048).contains(&v) => o.width = v as usize,
                "branches" if (0..=16).contains(&v) => o.branches = v as usize,
                "continuation" if (1..=512).contains(&v) => o.continuation = v as usize,
                "span" if (1..=7).contains(&v) => o.span = v as usize,
                "cap" if (1..=512).contains(&v) => o.cap = v,
                "prior" if (0..=100).contains(&v) => o.prior = v,
                "carry" if (0..=128).contains(&v) => o.carry = v,
                "threshold" if !(-8..=8).contains(&v) => return None,
                "discount" if !(0..=20).contains(&v) => return None,
                "risk" | "debt" | "sharp" if !(0..=64).contains(&v) => return None,
                _ if (-256..=512).contains(&v) => o.weights.set(k, v)?,
                _ => return None,
            }
        }
        if !(4..=256).contains(&o.weights.ceiling) || !(0..=16).contains(&o.weights.decay) {
            return None;
        }
        Some(o)
    }
}
impl Weights {
    pub fn set(&mut self, k: &str, v: i32) -> Option<()> {
        match k {
            "cancel" => self.cancel = v,
            "active" => self.active = v,
            "link" => self.link = v,
            "long" => self.long = v,
            "extra" => self.extra = v,
            "ceiling" => self.ceiling = v,
            "break_cost" => self.break_cost = v,
            "punch" => self.punch = v,
            "waste" => self.waste = v,
            "spin" => self.spin = v,
            "combo" => self.combo = v,
            "early" => self.early = v,
            "hole" => self.hole = v,
            "bury" => self.bury = v,
            "cover" => self.cover = v,
            "rough" => self.rough = v,
            "sharp" => self.sharp = v,
            "risk" => self.risk = v,
            "debt" => self.debt = v,
            "over" => self.over = v,
            "rise" => self.rise = v,
            "gray" => self.gray = v,
            "mass" => self.mass = v,
            "foundation" => self.foundation = v,
            "well" => self.well = v,
            "quad" => self.quad = v,
            "slot" => self.slot = v,
            "hold" => self.hold = v,
            "gap" => self.gap = v,
            "decay" => self.decay = v,
            "ordinary" => self.ordinary = v,
            "mini" => self.mini = v,
            "pocket" => self.pocket = v,
            "channel" => self.channel = v,
            "roof" => self.roof = v,
            "extend" => self.extend = v,
            "cheap" => self.cheap = v,
            "center" => self.center = v,
            "partial" => self.partial = v,
            "odd" => self.odd = v,
            "discount" => self.discount = v,
            "threshold" => self.threshold = v,
            _ => return None,
        }
        Some(())
    }
}
