//! Lattice's route planner for a web page: a question in JSON goes in, and its answer comes out.
//!
//! Everything under `lattice/` is Lattice's own source, put there unchanged by build.mjs. This file only opens the door.

#![allow(dead_code)]

#[path = "lattice/error.rs"]
pub mod error;
#[path = "lattice/id.rs"]
pub mod id;
#[path = "lattice/navigation.rs"]
pub mod navigation;
#[path = "lattice/skill.rs"]
pub mod skill;
#[path = "lattice/traversal.rs"]
pub mod traversal;

pub use error::DomainError;
pub use id::{BodyId, CommandId, MissionId};
pub use skill::{Capability, SkillCommand};
pub use traversal::{RouteEndpoint, RouteTraversal};

use std::collections::BTreeSet;

use navigation::{RouteCandidate, RouteRequest, SemanticMap, plan_route_with_blocked_segments};

#[derive(serde::Deserialize)]
struct Question {
    map: SemanticMap,
    request: RouteRequest,
    candidates: Vec<RouteCandidate>,
    #[serde(default)]
    blocked_segments: BTreeSet<String>,
}

/// The plan, or why there is none, in the planner's own words. The names are those of Lattice's recorded evaluation.
fn answer(question: &[u8]) -> Vec<u8> {
    let said = match serde_json::from_slice::<Question>(question) {
        Err(error) => serde_json::json!({ "unread": error.to_string() }),
        Ok(Question { map, request, candidates, blocked_segments }) => {
            match plan_route_with_blocked_segments(&map, &request, &candidates, &blocked_segments) {
                Ok(plan) => serde_json::json!({ "Ok": plan }),
                Err(refusal) => serde_json::json!({ "Err": refusal }),
            }
        }
    };
    said.to_string().into_bytes()
}

/// Room for `size` bytes, which `plan` or `done` gives back.
#[unsafe(no_mangle)]
pub extern "C" fn room(size: usize) -> *mut u8 {
    Box::into_raw(vec![0_u8; size].into_boxed_slice()).cast()
}

/// Answers the question at `at`. What comes back starts with the answer's length, in four bytes, and goes back to `done`.
///
/// # Safety
/// `at` and `size` are what `room` gave and what it was asked for.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn plan(at: *mut u8, size: usize) -> *mut u8 {
    // SAFETY: the page gives back what `room` handed out, once.
    let question = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, size)) };
    let said = answer(&question);
    let mut out = u32::try_from(said.len()).unwrap_or(0).to_le_bytes().to_vec();
    out.extend(said);
    Box::into_raw(out.into_boxed_slice()).cast()
}

/// Takes back what `plan` handed out.
///
/// # Safety
/// `at` and `size` are where the answer stood and how long it was, with the four bytes before it.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn done(at: *mut u8, size: usize) {
    // SAFETY: the page gives back what `plan` handed out, once.
    drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, size)) });
}
