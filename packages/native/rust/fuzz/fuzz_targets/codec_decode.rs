#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    let _ = native::decode_header_core(data);
    let _ = native::decode_packet_core(data);
});
