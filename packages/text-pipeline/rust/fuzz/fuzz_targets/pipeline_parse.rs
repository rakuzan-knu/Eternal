#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    if let Ok(s) = std::str::from_utf8(data) {
        let _ = text_pipeline::sanitize_text(s);
        let _ = text_pipeline::find_links(s);
        let _ = text_pipeline::extract_mention_spans(s, 30);
        let _ = text_pipeline::extract_hashtag_spans(s, 50);
    }
});
