// Run the Time Machine gate sequence on a contiguous range of 16-bit inputs.
#[no_mangle]
pub extern "C" fn sweep(seed: u32, start: u32, len: u32, steps: u32) -> *const u16 {
    assert!(len <= 1024 && steps <= 10000);
    let mut data = vec![0u16; len as usize];
    for (i, v) in data.iter_mut().enumerate() {
        *v = start.wrapping_add(i as u32) as u16;
    }
    for i in 0..steps {
        let mut x = (i + seed).wrapping_mul(0x9e3779b1);
        x ^= x >> 16;
        let t = x % 16;
        let a = (t + 1 + (x >> 8) % 15) % 16;
        let mut b = (t + 1 + (x >> 16) % 15) % 16;
        if b == a {
            b = (b + if (b + 1) % 16 == t { 2 } else { 1 }) % 16;
        }
        let mask: u16 = match (x >> 24) % 3 {
            0 => 0,
            1 => 1 << a,
            _ => (1 << a) | (1 << b),
        };
        for v in &mut data {
            if *v & mask == mask {
                *v ^= 1 << t;
            }
        }
    }
    Box::leak(data.into_boxed_slice()).as_ptr()
}
