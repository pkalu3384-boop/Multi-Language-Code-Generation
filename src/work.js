import { simulate } from "../compiler/simulate.js";
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ output: simulate(data.ir, data.input) });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
