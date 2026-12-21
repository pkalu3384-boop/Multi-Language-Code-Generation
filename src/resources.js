// The desktop build embeds all assets. Flask and hosted builds use the regular files.
const assets = typeof PARSEFORM_ASSETS === "undefined" ? null : PARSEFORM_ASSETS;

export function asset(path) {
  return assets ? assets[path] : path;
}

export function simulatorWorker() {
  if (!assets) return new Worker("/work.js");
  const url = URL.createObjectURL(new Blob([assets["/work.js"]], { type: "text/javascript" }));
  try {
    return new Worker(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}
