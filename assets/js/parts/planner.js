// Lattice's own route planner: its Rust, compiled for the web (tools/lattice/build.mjs). A question goes in as JSON and
// the answer comes out, a plan under Ok or the reason there is none under Err.

/** `file` is a response or the bytes themselves. */
export async function openPlanner(file) {
  const { instance: { exports } } = await WebAssembly.instantiate(file instanceof Response ? await file.arrayBuffer() : file);
  const { memory, room, plan, done } = exports;
  return (question) => {
    const text = new TextEncoder().encode(JSON.stringify(question));
    const at = room(text.length);
    new Uint8Array(memory.buffer, at, text.length).set(text);
    const answer = plan(at, text.length);
    // The answer begins with its length, in four bytes.
    const size = new DataView(memory.buffer).getUint32(answer, true);
    const said = JSON.parse(new TextDecoder().decode(new Uint8Array(memory.buffer, answer + 4, size)));
    done(answer, size + 4);
    return said;
  };
}
