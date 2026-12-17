//! Performance benchmarks for the shell's hot paths. Run with
//! `cargo test -p zephium-app --lib perf -- --ignored --nocapture --test-threads=1`
//! or through `scripts/perf.mjs`.

use super::*;
use std::time::Instant;

fn session(count: usize) -> SessionState {
    let profile = ProfileId::from(950_000u128);
    let space = SpaceId::from(950_001u128);
    let items = (0..count)
        .map(|index| PersistedItem {
            id: ItemId::from(1_000_000u128 + index as u128),
            parent: None,
            placement: Placement::Space {
                space,
                section: SpaceSection::Today,
            },
            kind: PersistedKind::Tab {
                url: format!("https://site-{}.example/{}", index % 24, index),
                title: format!("Page {index}"),
                zoom: 1.0,
                last_active_ms: if index == 0 { Some(1) } else { None },
            },
        })
        .collect();
    SessionState {
        profiles: vec![PersistedProfile {
            id: profile,
            name: "Personal".into(),
            kind: ProfileKind::Default,
        }],
        spaces: vec![PersistedSpace {
            id: space,
            profile,
            name: "Today".into(),
            look: Default::default(),
        }],
        items,
        active_space: Some(space),
        active_item: Some(ItemId::from(1_000_000u128)),
        splits: None,
        recently_closed: Vec::new(),
    }
}

fn round(value: f64) -> f64 {
    (value * 1000.0).round() / 1000.0
}

fn timed(iterations: usize, mut run: impl FnMut(usize)) -> Vec<f64> {
    let mut times = Vec::with_capacity(iterations);
    for step in 0..iterations {
        let started = Instant::now();
        run(step);
        times.push(started.elapsed().as_secs_f64() * 1000.0);
    }
    times
}

fn report(scenario: &str, count: usize, times: &[f64], bytes: Option<usize>) {
    let mut sorted = times.to_vec();
    sorted.sort_by(|a, b| a.total_cmp(b));
    let at = |q: f64| {
        sorted[((sorted.len() as f64 * q).floor() as usize).min(sorted.len().saturating_sub(1))]
    };
    let mean = sorted.iter().sum::<f64>() / sorted.len() as f64;
    let mut record = serde_json::json!({
        "suite": "rust-shell",
        "scenario": scenario,
        "n": count,
        "metric": "ms",
        "samples": sorted.len(),
        "mean": round(mean),
        "p50": round(at(0.5)),
        "p90": round(at(0.9)),
        "p95": round(at(0.95)),
        "max": round(sorted[sorted.len() - 1]),
    });
    if let Some(bytes) = bytes {
        record["bytes"] = serde_json::json!(bytes);
    }
    println!("zephium-perf-rust {record}");
}

#[test]
#[ignore = "performance benchmark; run with scripts/perf.mjs"]
fn shell_operations_scale() {
    for count in [100usize, 1700] {
        let store = Arc::new(FakeStore {
            saved: Mutex::new(Some(session(count))),
            ..Default::default()
        });
        let (mut shell, _engine, screen) = setup_with(store);

        let started = Instant::now();
        shell.handle(Command::Bootstrap);
        let bootstrap_ms = started.elapsed().as_secs_f64() * 1000.0;
        let snapshot = last(&screen);
        let bytes = serde_json::to_vec(&snapshot).expect("snapshot JSON").len();
        println!(
            "zephium-perf-rust {}",
            serde_json::json!({
                "suite": "rust-shell",
                "scenario": "bootstrap_restore",
                "n": count,
                "metric": "ms",
                "samples": 1,
                "mean": round(bootstrap_ms),
                "p50": round(bootstrap_ms),
                "p90": round(bootstrap_ms),
                "p95": round(bootstrap_ms),
                "max": round(bootstrap_ms),
                "tabs": snapshot.tabs.len(),
                "bytes": bytes,
            })
        );

        // `project_items` is the full snapshot build, even when the emit is skipped.
        shell.project_items();
        let times = timed(20, |_| shell.project_items());
        report("project_items", count, &times, Some(bytes));

        let ids: Vec<ItemId> = snapshot
            .tabs
            .iter()
            .skip(1)
            .take(20)
            .map(|tab| ItemId::parse(&tab.id).expect("tab id"))
            .collect();
        let cold = timed(20, |step| {
            shell.handle(Command::Activate(ids[step]));
        });
        report("activate_cold_view", count, &cold, None);

        let warm = timed(20, |step| {
            shell.handle(Command::Activate(ids[19 - step]));
        });
        report("activate_warm_view", count, &warm, None);

        let active = ItemId::parse(&last(&screen).active.expect("active tab")).expect("active id");
        let titles = timed(20, |step| {
            shell.handle(Command::Engine(EngineEvent::TitleChanged {
                id: active,
                title: format!("Page updated {step}"),
            }));
        });
        report("title_event", count, &titles, None);

        let layout = timed(20, |step| {
            shell.handle(Command::SetSidebarWidth(300.0 + step as f64, false));
        });
        report("commit_sidebar_width", count, &layout, None);
    }
}

#[test]
#[ignore = "performance benchmark; run with scripts/perf.mjs"]
fn session_json_scales() {
    for count in [100usize, 1700] {
        let snapshot = session(count);
        let json = serde_json::to_vec(&snapshot).expect("session JSON");
        let serialized = timed(20, |_| {
            let _ = std::hint::black_box(serde_json::to_vec(&snapshot).expect("session JSON"));
        });
        report("session_serialize", count, &serialized, Some(json.len()));
        let parsed = timed(20, |_| {
            let parsed: SessionState = serde_json::from_slice(&json).expect("session parse");
            let _ = std::hint::black_box(parsed);
        });
        report("session_deserialize", count, &parsed, Some(json.len()));
    }
}
