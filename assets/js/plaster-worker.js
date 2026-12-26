// Shapes words in plaster away from the page's own thread, so that the page scrolls while it is done.

import { shapeWord } from "./plaster.js";

addEventListener("message", ({ data: { id, drawn } }) => {
  const word = shapeWord(drawn);
  postMessage({ id, word }, [word.data.buffer, word.mask.cells.buffer]);
});
